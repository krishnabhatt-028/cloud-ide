import { bumpExecutions } from './stats';

const MAX_OUT = 100_000; // characters
const GRAY = '\x1b[90m';
const RESET = '\x1b[0m';

// ---------- helpers for JS imports between your files ----------
const dirname = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

function resolveRel(from, spec) {
  const parts = dirname(from) ? dirname(from).split('/') : [];
  for (const seg of spec.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

// Turns each file into a blob URL and rewrites  import './x.js'  to point at it
function buildModules(files, entry, urls, names) {
  const built = {};
  const stack = [];
  function build(path) {
    if (built[path]) return built[path];
    if (stack.includes(path)) throw new Error('Circular import: ' + [...stack, path].join(' -> '));
    stack.push(path);
    const code = files[path].replace(
      /(\bfrom\s+|\bimport\s+)(['"])(\.{1,2}\/[^'"]+)\2/g,
      (m, kw, q, spec) => {
        const target = resolveRel(path, spec);
        if (files[target] === undefined)
          throw new Error(`Cannot find module '${spec}' imported from ${path} (did you add the .js extension?)`);
        return kw + q + build(target) + q;
      }
    );
    stack.pop();
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    urls.push(url);
    names[url] = path;
    built[path] = url;
    return url;
  }
  return build(entry);
}

// ---------- JavaScript ----------
export function runJS(files, entry, io, setAbort, timeoutMs = 5000) {
  return new Promise((resolve) => {
    const urls = [];
    const names = {};
    let entryUrl;
    try {
      entryUrl = buildModules(files, entry, urls, names);
    } catch (e) {
      io.err(e.message + '\n');
      urls.forEach((u) => URL.revokeObjectURL(u));
      return resolve();
    }

    bumpExecutions();
    const t0 = performance.now();
    const worker = new Worker(new URL('../workers/jsWorker.js', import.meta.url), { type: 'module' });
    let size = 0;
    let last = '\n';
    let ended = false;

    const end = (reason) => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      worker.terminate(); // kills the program, even an infinite loop
      urls.forEach((u) => URL.revokeObjectURL(u));
      if (last !== '\n') io.out('\n');
      if (reason) io.err(reason + '\n');
      io.out(`${GRAY}[finished in ${Math.round(performance.now() - t0)} ms]${RESET}\n`);
      resolve();
    };

    const timer = setTimeout(
      () => end(`Time limit exceeded (${timeoutMs / 1000}s) - process killed`),
      timeoutMs
    );
    setAbort(() => end());

    worker.onmessage = (e) => {
      const { type, data } = e.data;
      if (type === 'done') return end();
      size += data.length;
      if (size > MAX_OUT) return end(`Output limit exceeded (${MAX_OUT / 1000} KB) - process killed`);
      if (data) last = data[data.length - 1];
      if (type === 'err') io.err(data);
      else io.out(data);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      end(e.message || 'Worker error');
    };
    worker.postMessage({ entryUrl, names });
  });
}

// ---------- Python (one worker is kept warm between runs) ----------
let pyWorker = null;
let pyReady = null;

function killPy() {
  pyWorker?.terminate();
  pyWorker = null;
  pyReady = null;
}

function startPy(io) {
  if (pyReady) return pyReady;
  io.out(`${GRAY}Loading Python runtime (first run takes a few seconds)...${RESET}\n`);
  pyWorker = new Worker(new URL('../workers/pyWorker.js', import.meta.url));
  pyReady = new Promise((resolve, reject) => {
    pyWorker.onmessage = (e) => {
      if (e.data.type === 'ready') resolve();
      if (e.data.type === 'initError') reject(new Error(e.data.data));
    };
    pyWorker.onerror = (e) => reject(new Error(e.message || 'Could not start Python worker'));
  });
  pyReady.catch(() => killPy());
  return pyReady;
}

export async function runPython(files, entry, io, setAbort, timeoutMs = 5000) {
  let finish;
  const finished = new Promise((r) => (finish = r));
  let ended = false;
  let timer = null;
  let t0 = 0;
  let size = 0;
  let last = '\n';

  const end = (reason, kill = false) => {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    if (kill) killPy(); // a killed worker restarts on the next run
    if (last !== '\n') io.out('\n');
    if (reason) io.err(reason + '\n');
    if (t0) io.out(`${GRAY}[finished in ${Math.round(performance.now() - t0)} ms]${RESET}\n`);
    finish();
  };
  setAbort(() => end(null, true)); // Ctrl+C

  try {
    await Promise.race([startPy(io), finished]);
  } catch (e) {
    return end(`Could not load Python runtime: ${e.message}\n(Pyodide loads from a CDN, so check your internet.)`);
  }
  if (ended) return;

  bumpExecutions();
  t0 = performance.now();
  timer = setTimeout(() => end('Python took too long to start', true), 30000);

  pyWorker.onmessage = (e) => {
    const { type, data } = e.data;
    if (type === 'started') {            // now the real time limit begins
      clearTimeout(timer);
      timer = setTimeout(
        () => end(`Time limit exceeded (${timeoutMs / 1000}s) - process killed`, true),
        timeoutMs
      );
      return;
    }
    if (type === 'done') return end();
    if (type !== 'out' && type !== 'err') return;
    size += data.length;
    if (size > MAX_OUT) return end(`Output limit exceeded (${MAX_OUT / 1000} KB) - process killed`, true);
    if (data) last = data[data.length - 1];
    if (type === 'err') io.err(data);
    else io.out(data);
  };
  pyWorker.postMessage({ type: 'run', files, entry });
  await finished;
}