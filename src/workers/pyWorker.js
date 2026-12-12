/* Classic worker: Pyodide is loaded with importScripts */
importScripts('https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js');

const ROOT = '/workspace';
const send = (type, data) => postMessage({ type, data });
let pyodide;

(async () => {
  try {
    pyodide = await loadPyodide({
      indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/',
    });
    pyodide.setStdout({ batched: (s) => send('out', s + '\n') });
    pyodide.setStderr({ batched: (s) => send('err', s + '\n') });
        // Python can reach these through the "js" module, so remove them
    for (const name of ['indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker']) {
      for (let o = Object.getPrototypeOf(self); o; o = Object.getPrototypeOf(o)) {
        try { delete o[name]; } catch { /* ignore */ }
      }
      try { delete self[name]; } catch { /* ignore */ }
      Object.defineProperty(self, name, { value: undefined, writable: false, configurable: false });
    }
    postMessage({ type: 'ready' });
  } catch (e) {
    send('initError', String(e));
  }
})();

self.onmessage = async (e) => {
  if (e.data.type !== 'run') return;
  const { files, entry } = e.data;
  try {
    // 1. fresh folder with the workspace files
    pyodide.runPython(`
import os, shutil
os.chdir('/')
shutil.rmtree('${ROOT}', ignore_errors=True)
os.makedirs('${ROOT}')
`);
    for (const [path, content] of Object.entries(files)) {
      const full = `${ROOT}/${path}`;
      pyodide.FS.mkdirTree(full.slice(0, full.lastIndexOf('/')));
      pyodide.FS.writeFile(full, content);
    }
    // 2. make "import helper" work and forget old versions of your modules
    pyodide.runPython(`
import os, sys
os.chdir('${ROOT}')
if '${ROOT}' not in sys.path:
    sys.path.insert(0, '${ROOT}')
for _name, _mod in list(sys.modules.items()):
    _file = getattr(_mod, '__file__', None)
    if _file and _file.startswith('${ROOT}/'):
        del sys.modules[_name]
`);
    // 3. auto-load packages like numpy / pandas if the code imports them
    const source = Object.entries(files)
      .filter(([p]) => p.endsWith('.py'))
      .map(([, c]) => c)
      .join('\n');
    await pyodide.loadPackagesFromImports(source);

    postMessage({ type: 'started' });
    await pyodide.runPythonAsync(
      `import runpy\nrunpy.run_path(${JSON.stringify(entry)}, run_name="__main__")`
    );
  } catch (err) {
    let msg = String(err.message || err);
    const i = msg.indexOf(`File "${entry}"`);
    if (i > 0) msg = 'Traceback (most recent call last):\n  ' + msg.slice(i); // hide Pyodide internals
    send('err', msg.trimEnd() + '\n');
  } finally {
    try { pyodide.runPython('import sys; sys.stdout.flush(); sys.stderr.flush()'); } catch {}
    postMessage({ type: 'done' });
  }
};