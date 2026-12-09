import { useEffect, useRef, useState } from 'react';
import FileTree from '../components/FileTree';
import Tabs from '../components/Tabs';
import CodeEditor from '../components/CodeEditor';
import Terminal from '../components/Terminal';
import { loadWorkspace, saveWorkspace } from '../lib/fs';
import { addCodingTime } from '../lib/stats';
import { createSession, newRoomId } from '../lib/collab';
import { USER } from '../config';
import '../App.css';

const firstFileOf = (files) => Object.keys(files).find((f) => !f.endsWith('.keep')) ?? null;

export default function IDE({ workspaceId, joinRoom }) {
  const ephemeral = !!joinRoom; // a guest's workspace is temporary
  const [ws, setWs] = useState(null);
  const [missing, setMissing] = useState(false);
  const [openFiles, setOpenFiles] = useState([]);
  const [activePath, setActivePath] = useState(null);
  const [session, setSession] = useState(null);
  const [peers, setPeers] = useState([]);
  const [shareLink, setShareLink] = useState('');
  const [slow, setSlow] = useState(false);
  const saveTimer = useRef(null);
  const dirty = useRef(false);
  const wsRef = useRef(null);
  const termApi = useRef(null);
  const sessionRef = useRef(null);
  const opened = useRef(false);

  // ----- saving -----
  function scheduleSave() {
    if (ephemeral) return;
    dirty.current = true;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveWorkspace(wsRef.current);
      dirty.current = false;
    }, 500);
  }

  // push = also send the new files to the other people
  function commit(next, { push = true } = {}) {
    wsRef.current = next;
    setWs(next);
    scheduleSave();
    if (push && sessionRef.current) sessionRef.current.pushFiles(next.files);
  }

  // called when somebody else changed files
  function handleRemoteFiles(files) {
    const next = { ...wsRef.current, files };
    wsRef.current = next;
    setWs(next);
    scheduleSave();
    if (!opened.current) {
      const first = firstFileOf(files);
      if (first) {
        opened.current = true;
        setOpenFiles([first]);
        setActivePath(first);
      }
    }
  }

  // ----- host: load my workspace -----
  useEffect(() => {
    if (joinRoom) return;
    let cancelled = false;
    loadWorkspace(workspaceId).then((w) => {
      if (cancelled) return;
      if (!w) return setMissing(true);
      wsRef.current = w;
      setWs(w);
      const first = firstFileOf(w.files);
      opened.current = true;
      setOpenFiles(first ? [first] : []);
      setActivePath(first);
    });
    return () => { cancelled = true; };
  }, [workspaceId, joinRoom]);

  // ----- guest: join the room from the link -----
  useEffect(() => {
    if (!joinRoom) return;
    const base = { id: 'room-' + joinRoom, name: 'Shared session', template: 'blank', createdAt: Date.now(), files: {} };
    wsRef.current = base;
    setWs(base);
    const s = createSession({
      room: joinRoom,
      name: 'Guest ' + Math.floor(100 + Math.random() * 900),
      initialFiles: null,
      onRemoteFiles: handleRemoteFiles,
      onPeers: setPeers,
    });
    sessionRef.current = s;
    setSession(s);
    const t = setTimeout(() => setSlow(true), 15000);
    return () => {
      clearTimeout(t);
      s.destroy();
      sessionRef.current = null;
      setSession(null);
    };
  }, [joinRoom]);

  // ----- leaving the page: save pending changes and stop sharing -----
  useEffect(() => () => {
    clearTimeout(saveTimer.current);
    if (dirty.current && wsRef.current && !ephemeral) saveWorkspace(wsRef.current);
    sessionRef.current?.destroy();
  }, []);

  // ----- coding time for the dashboard -----
  useEffect(() => {
    const t0 = Date.now();
    let sent = false;
    const flush = () => { if (!sent) { sent = true; addCodingTime(Date.now() - t0); } };
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, []);

  // ----- close tabs of files that were deleted (terminal or other person) -----
  useEffect(() => {
    if (!ws) return;
    const exists = (p) => ws.files[p] !== undefined;
    setOpenFiles((f) => (f.some((p) => !exists(p)) ? f.filter(exists) : f));
    setActivePath((a) => (a && !exists(a) ? null : a));
  }, [ws]);

  // ----- sharing -----
  function startShare() {
    if (sessionRef.current) return;
    const room = newRoomId();
    const s = createSession({
      room,
      name: USER.first,
      initialFiles: wsRef.current.files,
      onRemoteFiles: handleRemoteFiles,
      onPeers: setPeers,
    });
    sessionRef.current = s;
    setSession(s);
    const link = window.location.href.split('#')[0] + '#/join/' + room;
    setShareLink(link);
    navigator.clipboard?.writeText(link).catch(() => {});
  }

  function stopShare() {
    sessionRef.current?.destroy();
    sessionRef.current = null;
    setSession(null);
    setPeers([]);
    setShareLink('');
  }

  async function saveCopy() {
    const w = {
      id: crypto.randomUUID(), name: 'Shared session copy', template: 'blank',
      createdAt: Date.now(), starred: false, deleted: false, files: wsRef.current.files,
    };
    await saveWorkspace(w);
    window.location.hash = '#/ide/' + w.id;
  }

  // functions the terminal uses
  const getFiles = () => wsRef.current?.files ?? {};
  const setFilesFromShell = (files) => commit({ ...wsRef.current, files });

  // ----- file actions -----
  function openFile(path) {
    setOpenFiles((f) => (f.includes(path) ? f : [...f, path]));
    setActivePath(path);
  }

  function closeFile(path) {
    const next = openFiles.filter((p) => p !== path);
    setOpenFiles(next);
    if (activePath === path) setActivePath(next[next.length - 1] ?? null);
  }

  // typing: the live binding already sends it to the others, so no push here
  function changeContent(path, value) {
    const cur = wsRef.current;
    commit({ ...cur, files: { ...cur.files, [path]: value } }, { push: false });
  }

  function newFile() {
    const path = prompt('File path (example: src/app.js)');
    if (!path) return;
    const cur = wsRef.current;
    if (cur.files[path] !== undefined) return alert('That file already exists');
    commit({ ...cur, files: { ...cur.files, [path]: '' } });
    openFile(path);
  }

  function deleteActiveFile() {
    if (!activePath) return;
    if (!confirm(`Delete ${activePath}?`)) return;
    const cur = wsRef.current;
    const { [activePath]: removed, ...rest } = cur.files;
    commit({ ...cur, files: rest });
    closeFile(activePath);
  }

  function runActive() {
    if (!activePath) return;
    const ext = activePath.split('.').pop().toLowerCase();
    const cmd = ext === 'js' || ext === 'mjs' ? 'node' : ext === 'py' ? 'python' : null;
    if (!cmd) return alert('Run works for .js and .py files');
    termApi.current?.runLine(`${cmd} "${activePath}"`);
  }

  // ----- screens -----
  if (missing) {
    return (
      <div className="empty">
        Workspace not found. <a className="back" href="#/" style={{ marginLeft: 8 }}>Back to dashboard</a>
      </div>
    );
  }
  if (!ws) return <div className="empty">Loading…</div>;

  if (ephemeral && Object.keys(ws.files).length === 0) {
    return (
      <div className="empty" style={{ flexDirection: 'column', gap: 10, textAlign: 'center', padding: 20 }}>
        <div>Connecting to the shared session…</div>
        <small>
          {slow
            ? 'Taking long. The host must keep their tab open, and the signaling server must be reachable.'
            : 'Waiting for the host'}
        </small>
        <a className="back" href="#/">← Back to dashboard</a>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <a className="back" href="#/">← Dashboard</a>
        <strong>{ws.name}</strong>
        <button className="run" onClick={runActive}>▶ Run</button>
        <button onClick={newFile}>+ File</button>
        <button onClick={deleteActiveFile}>Delete file</button>

        <span className="grow" />
        <div className="peers">
          {peers.map((p) => (
            <span key={p.id} className="peer" style={{ background: p.color }}
              title={p.name + (p.self ? ' (you)' : '')}>
              {p.name.slice(0, 1).toUpperCase()}
            </span>
          ))}
        </div>
        {ephemeral ? (
          <>
            <span className="live">● Live session</span>
            <button onClick={saveCopy}>Save a copy</button>
          </>
        ) : session ? (
          <button onClick={stopShare}>Stop sharing</button>
        ) : (
          <button onClick={startShare}>👥 Share</button>
        )}
      </header>

      <aside className="sidebar">
        <FileTree files={ws.files} activePath={activePath} onOpen={openFile} />
      </aside>

      <main className="ide-main">
        {session && !ephemeral && shareLink && (
          <div className="share-bar">
            <span>Share this link:</span>
            <input readOnly value={shareLink} onFocus={(e) => e.target.select()} />
            <button onClick={() => navigator.clipboard?.writeText(shareLink).catch(() => {})}>Copy</button>
            <small>Link already copied. Keep this tab open while others are connected.</small>
          </div>
        )}
        <Tabs openFiles={openFiles} activePath={activePath} onSelect={setActivePath} onClose={closeFile} />
        <div className="editor-box">
          <CodeEditor
            path={activePath}
            value={activePath ? ws.files[activePath] : ''}
            files={ws.files}
            session={session}
            onChange={changeContent}
          />
        </div>
        <Terminal
          getFiles={getFiles}
          setFiles={setFilesFromShell}
          registerApi={(api) => { termApi.current = api; }}
        />
      </main>
    </div>
  );
}