// ANSI colour codes (the terminal understands these)
const C = {
  red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m',
  blue: '\x1b[34m', gray: '\x1b[90m', reset: '\x1b[0m',
};

// Splits: echo "hello world" a.txt  ->  ['echo', 'hello world', 'a.txt']
function tokenize(line) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(line))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

export function createShell({ getFiles, setFiles, print, runners = {} }) {
  let cwd = '';        // '' means root, 'src' means /src
  let abort = null;    // used by Ctrl+C to stop a running program (Part 3)
  const history = [];

  // ----- output helpers -----
  // The terminal needs \r\n for a new line, so we convert.
  const fix = (s) => String(s).replace(/\r?\n/g, '\r\n');
  const out = (text = '') => print(fix(text) + '\r\n');          // stdout
  const err = (text) => print(C.red + fix(text) + C.reset + '\r\n'); // stderr (red)

  // ----- path helpers -----
  function resolve(arg = '') {
    const parts = arg.startsWith('/') || !cwd ? [] : cwd.split('/');
    for (const seg of arg.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') parts.pop();
      else parts.push(seg);
    }
    return parts.join('/');
  }
  const isFile = (p) => getFiles()[p] !== undefined;
  const isDir = (p) =>
    p === '' || Object.keys(getFiles()).some((f) => f.startsWith(p + '/'));

  async function runScript(name, args) {
    if (!args[0]) return err(`usage: ${name} <file>`);
    const p = resolve(args[0]);
    if (!isFile(p)) return err(`${name}: cannot open '${args[0]}'`);
    const runner = runners[name];
    if (!runner) return out(C.yellow + `(${name} runner is added in Part 3)` + C.reset);
    const io = {
      out: (s) => print(fix(s)),
      err: (s) => print(C.red + fix(s) + C.reset),
    };
        await runner({ files: getFiles(), entry: p }, io, (fn) => { abort = fn; });
    abort = null;
  }

  // ----- the commands -----
  const commands = {
    help() {
      out('Available commands:');
      out('  ls [dir]        list files');
      out('  cd <dir>        change directory');
      out('  pwd             show current directory');
      out('  cat <file>      show file content');
      out('  echo text [> file]   print text or write to a file (>> to append)');
      out('  touch <file>    create an empty file');
      out('  mkdir <dir>     create a folder');
      out('  rm [-r] <path>  delete file or folder');
      out('  node <file>     run JavaScript');
      out('  python <file>   run Python');
      out('  history, clear, date, whoami');
      out('  bench           measure run speed');
    },

    pwd() { out('/' + cwd); },
    whoami() { out('student'); },
    date() { out(new Date().toString()); },
    clear() { print('\x1b[2J\x1b[3J\x1b[H'); },
    history() {
      history.forEach((h, i) => out(String(i + 1).padStart(4) + '  ' + h));
    },

    cd([dir]) {
      if (!dir) { cwd = ''; return; }
      const p = resolve(dir);
      if (!isDir(p)) return err(`cd: ${dir}: No such directory`);
      cwd = p;
    },

    ls([arg]) {
      const target = resolve(arg || '');
      if (isFile(target)) return out(arg);
      if (!isDir(target)) return err(`ls: ${arg}: No such file or directory`);
      const prefix = target ? target + '/' : '';
      const names = new Map(); // name -> isFolder
      for (const f of Object.keys(getFiles())) {
        if (!f.startsWith(prefix)) continue;
        const [first, ...more] = f.slice(prefix.length).split('/');
        if (first === '.keep' && more.length === 0) continue; // hide marker file
        names.set(first, more.length > 0);
      }
      const list = [...names.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([n, folder]) => (folder ? C.blue + n + '/' + C.reset : n));
      out(list.join('  '));
    },

    cat(args) {
      if (!args.length) return err('cat: missing file name');
      for (const a of args) {
        const p = resolve(a);
        if (!isFile(p)) err(`cat: ${a}: No such file`);
        else out(getFiles()[p].replace(/\n$/, ''));
      }
    },

    echo(args) {
      const i = args.findIndex((a) => a === '>' || a === '>>');
      if (i === -1) return out(args.join(' '));
      const target = args[i + 1];
      if (!target) return err('echo: missing file name after >');
      const p = resolve(target);
      const files = getFiles();
      const old = args[i] === '>>' ? files[p] ?? '' : '';
      setFiles({ ...files, [p]: old + args.slice(0, i).join(' ') + '\n' });
    },

    touch(args) {
      if (!args.length) return err('touch: missing file name');
      const files = { ...getFiles() };
      for (const a of args) {
        const p = resolve(a);
        if (files[p] === undefined) files[p] = '';
      }
      setFiles(files);
    },

    mkdir(args) {
      if (!args.length) return err('mkdir: missing folder name');
      const files = { ...getFiles() };
      for (const a of args) {
        const p = resolve(a);
        if (isFile(p) || isDir(p)) err(`mkdir: ${a}: already exists`);
        else files[p + '/.keep'] = ''; // a folder needs at least one file inside
      }
      setFiles(files);
    },

    rm(args) {
      const recursive = args.includes('-r') || args.includes('-rf');
      const targets = args.filter((a) => !a.startsWith('-'));
      if (!targets.length) return err('rm: missing file name');
      const files = { ...getFiles() };
      for (const t of targets) {
        const p = resolve(t);
        if (files[p] !== undefined) {
          delete files[p];
        } else if (p && Object.keys(files).some((f) => f.startsWith(p + '/'))) {
          if (!recursive) { err(`rm: ${t}: is a folder (use rm -r)`); continue; }
          for (const f of Object.keys(files)) if (f.startsWith(p + '/')) delete files[f];
        } else {
          err(`rm: ${t}: No such file or folder`);
        }
      }
      setFiles(files);
    },
      async bench() {
      if (!runners.node || !runners.python) return err('bench: runners are not available');
      const tiny = { 'bench.js': "console.log('hi')\n", 'bench.py': "print('hi')\n" };
      const silent = { out() {}, err() {} };
      const noAbort = () => {};
      const time = async (fn) => { const t = performance.now(); await fn(); return performance.now() - t; };
      const stats = (a) => {
        const s = [...a].sort((x, y) => x - y);
        const at = (p) => s[Math.min(s.length - 1, Math.floor(s.length * p))];
        return `p50 ${at(0.5).toFixed(0)} ms | p95 ${at(0.95).toFixed(0)} ms | max ${s[s.length - 1].toFixed(0)} ms`;
      };

      out('JavaScript, 20 runs (worker start + run + cleanup)...');
      const js = [];
      for (let i = 0; i < 20; i++) {
        js.push(await time(() => runners.node({ files: tiny, entry: 'bench.js' }, silent, noAbort)));
      }
      out('  ' + stats(js));

      out('Python: first run (includes loading the runtime if it is cold)...');
      const first = await time(() => runners.python({ files: tiny, entry: 'bench.py' }, silent, noAbort));
      out(`  first run: ${first.toFixed(0)} ms`);

      out('Python, 10 warm runs...');
      const py = [];
      for (let i = 0; i < 10; i++) {
        py.push(await time(() => runners.python({ files: tiny, entry: 'bench.py' }, silent, noAbort)));
      }
      out('  ' + stats(py));
      out(C.gray + 'Copy these numbers into docs/benchmarks.md' + C.reset);
    },
    node(args) { return runScript('node', args); },
    python(args) { return runScript('python', args); },
  };
  commands.python3 = commands.python;

  // ----- public API used by the Terminal component -----
  async function execute(line) {
    const trimmed = line.trim();
    if (!trimmed) return;
    history.push(trimmed);
    const [name, ...args] = tokenize(trimmed);
    if (!Object.hasOwn(commands, name)) {
      err(`${name}: command not found (type "help")`);
      return;
    }
    try {
      await commands[name](args);
    } catch (e) {
      err(String(e));
    }
    if (!isDir(cwd)) cwd = ''; // if the current folder was deleted
  }

  function interrupt() {
    if (abort) { abort(); print('^C\r\n'); }
  }

  const getPrompt = () =>
    `${C.green}student@ide${C.reset}:${C.blue}/${cwd}${C.reset}$ `;

  return { execute, interrupt, getPrompt, history };
}