import * as Y from 'yjs';
import { WebrtcProvider } from 'y-webrtc';
import { SIGNALING } from '../config';

const COLORS = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#22d3ee', '#818cf8', '#e879f9'];

// Peers are untrusted: never put what they send straight into CSS or paths.
const safeColor = (c) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : '#9ca3af');
const safeName = (n) => String(n ?? 'Guest').replace(/[^\w \-]/g, '').slice(0, 20) || 'Guest';
const validPath = (p) =>
  typeof p === 'string' && p && p.length < 200 &&
  !p.startsWith('/') && !p.includes('..') && !p.includes('\0');

export const newRoomId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 10);

// Changes `ytext` into `next` by replacing only the part that differs
function applyDiff(ytext, next) {
  const prev = ytext.toString();
  const min = Math.min(prev.length, next.length);
  let s = 0;
  while (s < min && prev[s] === next[s]) s++;
  let e = 0;
  while (e < min - s && prev[prev.length - 1 - e] === next[next.length - 1 - e]) e++;
  const del = prev.length - s - e;
  if (del) ytext.delete(s, del);
  const ins = next.slice(s, next.length - e);
  if (ins) ytext.insert(s, ins);
}

// One <style> tag holds a colour + name label for every connected person
function updateCursorStyles(awareness) {
  let el = document.getElementById('collab-styles');
  if (!el) {
    el = document.createElement('style');
    el.id = 'collab-styles';
    document.head.appendChild(el);
  }
  let css = '';
  awareness.getStates().forEach((s, id) => {
    if (!s.user) return;
    const color = safeColor(s.user.color);
    const name = safeName(s.user.name);
    css +=
      `.rs-${id}{background:${color}40}` +
      `.rc-${id}{position:relative;border-left:2px solid ${color};margin-left:-1px}` +
      `.rc-${id}::before{content:'${name}';position:absolute;top:-1.3em;left:-2px;background:${color};` +
      `color:#111;font-size:10px;line-height:1.3;padding:0 4px;border-radius:3px;white-space:nowrap;` +
      `pointer-events:none;z-index:10}`;
  });
  el.textContent = css;
}

// ======================= the shared room =======================
export function createSession({ room, name, initialFiles, onRemoteFiles, onPeers }) {
  const ydoc = new Y.Doc();
  const provider = new WebrtcProvider('cloud-ide-' + room, ydoc, { signaling: SIGNALING });
  const awareness = provider.awareness;
  const yfiles = ydoc.getMap('files'); // path -> Y.Text

  awareness.setLocalStateField('user', { name: safeName(name), color: COLORS[ydoc.clientID % COLORS.length] });

  // The host fills the room with its files. A guest starts empty and receives them.
  if (initialFiles) {
    ydoc.transact(() => {
      for (const [p, c] of Object.entries(initialFiles)) yfiles.set(p, new Y.Text(c));
    }, 'init');
  }

  const toPlain = () => {
    const out = {};
    for (const [p, t] of yfiles.entries()) {
      if (validPath(p) && t instanceof Y.Text) out[p] = t.toString();
    }
    return out;
  };

  // changes made by OTHER people (tr.local is false for those)
  yfiles.observeDeep((events, tr) => {
    if (!tr.local) onRemoteFiles(toPlain());
  });

  const emitPeers = () => {
    updateCursorStyles(awareness);
    onPeers?.(
      [...awareness.getStates().entries()]
        .filter(([, s]) => s.user)
        .map(([id, s]) => ({
          id,
          name: safeName(s.user.name),
          color: safeColor(s.user.color),
          self: id === ydoc.clientID,
        }))
    );
  };
  awareness.on('change', emitPeers);
  emitPeers();

  // used when files change from outside the editor (terminal, + File, delete)
  function pushFiles(files) {
    ydoc.transact(() => {
      for (const k of [...yfiles.keys()]) if (files[k] === undefined) yfiles.delete(k);
      for (const [p, c] of Object.entries(files)) {
        const t = yfiles.get(p);
        if (!t) yfiles.set(p, new Y.Text(c));
        else if (t.toString() !== c) applyDiff(t, c);
      }
    }, 'push');
  }

  let destroyed = false;
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    awareness.setLocalState(null); // tells the others you left
    awareness.off('change', emitPeers);
    provider.destroy();
    ydoc.destroy();
  }

  return {
    ydoc, awareness, pushFiles, destroy,
    getText: (path) => {
      const t = yfiles.get(path);
      return t instanceof Y.Text ? t : null;
    },
  };
}

// ======== connects ONE open file in Monaco to its shared text ========
export function bindEditor({ monaco, editor, ytext, awareness, path }) {
  const model = editor.getModel();
  const ydoc = ytext.doc;
  const ORIGIN = {};      // marks changes that came from this editor
  let applying = false;   // true while WE are changing the editor (so we don't echo it back)

  model.setEOL(monaco.editor.EndOfLineSequence.LF);
  if (model.getValue() !== ytext.toString()) {
    applying = true;
    model.setValue(ytext.toString());
    applying = false;
  }

  // 1) typing in the editor -> shared text
  const subModel = model.onDidChangeContent((e) => {
    if (applying) return;
    ydoc.transact(() => {
      // go from the end of the file to the start so the positions stay correct
      const changes = [...e.changes].sort((a, b) => b.rangeOffset - a.rangeOffset);
      for (const c of changes) {
        if (c.rangeLength) ytext.delete(c.rangeOffset, c.rangeLength);
        if (c.text) ytext.insert(c.rangeOffset, c.text);
      }
    }, ORIGIN);
  });

  // 2) shared text -> editor (somebody else typed, or the terminal changed the file)
  const onYText = (event, tr) => {
    if (tr.origin === ORIGIN) return; // our own typing
    const edits = [];
    let index = 0;
    for (const d of event.delta) {
      if (d.retain) {
        index += d.retain;
      } else if (typeof d.insert === 'string') {
        const p = model.getPositionAt(index);
        edits.push({ range: new monaco.Range(p.lineNumber, p.column, p.lineNumber, p.column), text: d.insert });
      } else if (d.delete) {
        const a = model.getPositionAt(index);
        const b = model.getPositionAt(index + d.delete);
        edits.push({ range: new monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column), text: '' });
        index += d.delete;
      }
    }
    applying = true;
    model.applyEdits(edits);
    applying = false;
    paintRemote();
  };
  ytext.observe(onYText);

  // 3) my cursor -> everyone else
  const sendCursor = () => {
    const sel = editor.getSelection();
    if (!sel) return;
    const rel = (line, col) =>
      Y.relativePositionToJSON(
        Y.createRelativePositionFromTypeIndex(ytext, model.getOffsetAt({ lineNumber: line, column: col }))
      );
    awareness.setLocalStateField('cursor', {
      file: path,
      anchor: rel(sel.selectionStartLineNumber, sel.selectionStartColumn),
      head: rel(sel.positionLineNumber, sel.positionColumn),
    });
  };
  const subCursor = editor.onDidChangeCursorSelection(sendCursor);

  // 4) everyone else's cursor -> drawn in my editor
  const decorations = editor.createDecorationsCollection();
  function paintRemote() {
    const list = [];
    awareness.getStates().forEach((state, id) => {
      if (id === ydoc.clientID || !state.cursor || !state.user || state.cursor.file !== path) return;
      try {
        const a = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(state.cursor.anchor), ydoc);
        const h = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(state.cursor.head), ydoc);
        if (!a || !h || a.type !== ytext || h.type !== ytext) return;
        const ap = model.getPositionAt(a.index);
        const hp = model.getPositionAt(h.index);
        if (a.index !== h.index) {
          list.push({ range: monaco.Range.fromPositions(ap, hp), options: { className: 'rs-' + id } });
        }
        list.push({
          range: new monaco.Range(hp.lineNumber, hp.column, hp.lineNumber, hp.column),
          options: {
            afterContentClassName: 'rc-' + id,
            stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
          },
        });
      } catch { /* ignore a broken cursor message */ }
    });
    decorations.set(list);
  }
  awareness.on('change', paintRemote);

  sendCursor();
  paintRemote();

  return function unbind() {
    subModel.dispose();
    subCursor.dispose();
    ytext.unobserve(onYText);
    awareness.off('change', paintRemote);
    decorations.clear();
    awareness.setLocalStateField('cursor', null);
  };
}