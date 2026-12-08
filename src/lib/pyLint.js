let worker = null;
let ready = null;
let seq = 0;
const pending = new Map(); // request id -> resolve function

function start() {
  if (ready) return ready;
  worker = new Worker(new URL('../workers/pyLintWorker.js', import.meta.url));
  ready = new Promise((resolve, reject) => {
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'ready') return resolve();
      if (m.type === 'initError') return reject(new Error(m.data));
      if (m.type === 'result') {
        pending.get(m.id)?.(m.issues);
        pending.delete(m.id);
      }
    };
    worker.onerror = (e) => reject(new Error(e.message || 'lint worker failed'));
  });
  ready.catch(() => { worker?.terminate(); worker = null; ready = null; });
  return ready;
}

// Returns a list of issues, or null if the checker could not start (e.g. offline)
export async function lintPython(code) {
  try { await start(); } catch { return null; }
  return new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    worker.postMessage({ type: 'lint', id, code });
  });
}