let names = {};                       // blob url -> file name (for readable errors)
const clean = (s) => {
  for (const [url, path] of Object.entries(names)) s = s.split(url).join(path);
  return s;
};
const send = (type, data) => postMessage({ type, data: clean(data) });

const show = (v) => {
  if (typeof v === 'string') return v;
  if (v instanceof Error) return v.stack || String(v);
  try { return typeof v === 'object' && v !== null ? JSON.stringify(v, null, 2) : String(v); }
  catch { return String(v); }
};

// console.* becomes stdout / stderr
const logger = (type) => (...args) => send(type, args.map(show).join(' ') + '\n');
console.log = console.info = console.debug = logger('out');
console.warn = console.error = logger('err');

// basic network block (a guard, not a real security wall, see Part 6)
const NO_NET = 'Network access is disabled in the sandbox';
self.fetch = () => Promise.reject(new Error(NO_NET));
self.XMLHttpRequest = function () { throw new Error(NO_NET); };
self.WebSocket = function () { throw new Error(NO_NET); };

// ---- know when the program is really finished (no timers left) ----
const _setTimeout = self.setTimeout.bind(self);
const _clearTimeout = self.clearTimeout.bind(self);
const _setInterval = self.setInterval.bind(self);
const _clearInterval = self.clearInterval.bind(self);
const timers = new Set();
let loaded = false;
let finished = false;

function check() {
  if (!loaded || finished) return;
  _setTimeout(() => {
    if (!finished && timers.size === 0) { finished = true; send('done', ''); }
  }, 0);
}

self.setTimeout = (fn, ms, ...args) => {
  const id = _setTimeout(() => {
    timers.delete(id);
    try { if (typeof fn === 'function') fn(...args); }
    catch (err) { send('err', 'Uncaught ' + show(err) + '\n'); }
    check();
  }, ms);
  timers.add(id);
  return id;
};
self.clearTimeout = (id) => { timers.delete(id); _clearTimeout(id); check(); };
self.setInterval = (fn, ms, ...args) => {
  const id = _setInterval(() => {
    try { if (typeof fn === 'function') fn(...args); }
    catch (err) { send('err', 'Uncaught ' + show(err) + '\n'); }
  }, ms);
  timers.add(id);
  return id;
};
self.clearInterval = (id) => { timers.delete(id); _clearInterval(id); check(); };

self.addEventListener('unhandledrejection', (e) => {
  e.preventDefault();
  send('err', 'Uncaught (in promise) ' + show(e.reason) + '\n');
});
self.addEventListener('error', (e) => {
  e.preventDefault();
  send('err', (e.error?.stack || e.message) + '\n');
});

// ---- start ----
self.onmessage = async (e) => {
  names = e.data.names;
  try { await import(e.data.entryUrl); }
  catch (err) { send('err', show(err) + '\n'); }
  loaded = true;
  check();
};