import { useEffect, useRef, useState } from 'react';
import FileTree from '../components/FileTree';
import Tabs from '../components/Tabs';
import CodeEditor from '../components/CodeEditor';
import Terminal from '../components/Terminal';
import { loadWorkspace, saveWorkspace } from '../lib/fs';
import { addCodingTime } from '../lib/stats';
import '../App.css';

export default function IDE({ workspaceId }) {
  const [ws, setWs] = useState(null);
  const [missing, setMissing] = useState(false);
  const [openFiles, setOpenFiles] = useState([]);
  const [activePath, setActivePath] = useState(null);
  const saveTimer = useRef(null);
  const dirty = useRef(false);
  const wsRef = useRef(null);
  const termApi = useRef(null);

  // ----- load the workspace from the URL -----
  useEffect(() => {
    let cancelled = false;
    loadWorkspace(workspaceId).then((w) => {
      if (cancelled) return;
      if (!w) return setMissing(true);
      wsRef.current = w;
      setWs(w);
      const first = Object.keys(w.files).find((f) => !f.endsWith('.keep')) ?? null;
      setOpenFiles(first ? [first] : []);
      setActivePath(first);
    });
    return () => { cancelled = true; };
  }, [workspaceId]);

  // ----- save pending changes when leaving the page -----
  useEffect(() => () => {
    clearTimeout(saveTimer.current);
    if (dirty.current && wsRef.current) saveWorkspace(wsRef.current);
  }, []);

  // ----- count coding time for the dashboard -----
  useEffect(() => {
    const t0 = Date.now();
    let sent = false;
    const flush = () => { if (!sent) { sent = true; addCodingTime(Date.now() - t0); } };
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, []);

  // ----- close tabs of files that the terminal deleted -----
  useEffect(() => {
    if (!ws) return;
    const exists = (p) => ws.files[p] !== undefined;
    setOpenFiles((f) => (f.some((p) => !exists(p)) ? f.filter(exists) : f));
    setActivePath((a) => (a && !exists(a) ? null : a));
  }, [ws]);

  function update(next) {
    wsRef.current = next;
    dirty.current = true;
    setWs(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { saveWorkspace(next); dirty.current = false; }, 500);
  }

  // functions the terminal uses to read and change files
  const getFiles = () => wsRef.current?.files ?? {};
  const setFilesFromShell = (files) => update({ ...wsRef.current, files });

  function openFile(path) {
    setOpenFiles((f) => (f.includes(path) ? f : [...f, path]));
    setActivePath(path);
  }

  function closeFile(path) {
    const next = openFiles.filter((p) => p !== path);
    setOpenFiles(next);
    if (activePath === path) setActivePath(next[next.length - 1] ?? null);
  }

  function changeContent(path, value) {
    update({ ...ws, files: { ...ws.files, [path]: value } });
  }

  function newFile() {
    const path = prompt('File path (example: src/app.js)');
    if (!path) return;
    if (ws.files[path] !== undefined) return alert('That file already exists');
    update({ ...ws, files: { ...ws.files, [path]: '' } });
    openFile(path);
  }

  function deleteActiveFile() {
    if (!activePath) return;
    if (!confirm(`Delete ${activePath}?`)) return;
    const { [activePath]: removed, ...rest } = ws.files;
    update({ ...ws, files: rest });
    closeFile(activePath);
  }

  // ▶ Run: types "node file.js" or "python file.py" in the terminal for you
  function runActive() {
    if (!activePath) return;
    const ext = activePath.split('.').pop().toLowerCase();
    const cmd = ext === 'js' || ext === 'mjs' ? 'node' : ext === 'py' ? 'python' : null;
    if (!cmd) return alert('Run works for .js and .py files');
    termApi.current?.runLine(`${cmd} "${activePath}"`);
  }

  if (missing) {
    return (
      <div className="empty">
        Workspace not found. <a className="back" href="#/" style={{ marginLeft: 8 }}>Back to dashboard</a>
      </div>
    );
  }
  if (!ws) return <div className="empty">Loading…</div>;

  return (
    <div className="app">
      <header className="topbar">
        <a className="back" href="#/">← Dashboard</a>
        <strong>{ws.name}</strong>
        <button className="run" onClick={runActive}>▶ Run</button>
        <button onClick={newFile}>+ File</button>
        <button onClick={deleteActiveFile}>Delete file</button>
      </header>

      <aside className="sidebar">
        <FileTree files={ws.files} activePath={activePath} onOpen={openFile} />
      </aside>

      <main className="ide-main">
        <Tabs openFiles={openFiles} activePath={activePath} onSelect={setActivePath} onClose={closeFile} />
        <div className="editor-box">
          <CodeEditor
            path={activePath}
            value={activePath ? ws.files[activePath] : ''}
            files={ws.files}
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