import { useEffect, useRef, useState } from 'react';
import FileTree from './components/FileTree';
import Tabs from './components/Tabs';
import CodeEditor from './components/CodeEditor';
import Terminal from './components/Terminal';
import {
  listWorkspaces, createWorkspace, loadWorkspace, saveWorkspace,
} from './lib/fs';
import { templates } from './templates';
import './App.css';

export default function App() {
  const [workspaces, setWorkspaces] = useState([]);
  const [ws, setWs] = useState(null);
  const [openFiles, setOpenFiles] = useState([]);
  const [activePath, setActivePath] = useState(null);
  const saveTimer = useRef(null);
  const started = useRef(false);
  const wsRef = useRef(null);            // NEW: always holds the latest workspace

  useEffect(() => { wsRef.current = ws; }, [ws]);

  // ----- load on start -----
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      let list = await listWorkspaces();
      if (list.length === 0) {
        list = [await createWorkspace('My first project', 'javascript')];
      }
      setWorkspaces(list);
      showWorkspace(list[0]);
    })();
  }, []);

  // NEW: if the terminal deletes a file, close its tab
  useEffect(() => {
    if (!ws) return;
    const exists = (p) => ws.files[p] !== undefined;
    setOpenFiles((f) => (f.some((p) => !exists(p)) ? f.filter(exists) : f));
    setActivePath((a) => (a && !exists(a) ? null : a));
  }, [ws]);

  function showWorkspace(w) {
    wsRef.current = w;
    setWs(w);
    const first = Object.keys(w.files)[0] ?? null;
    setOpenFiles(first ? [first] : []);
    setActivePath(first);
  }

  // ----- save (debounced: waits 500ms after the last change) -----
  function update(next) {
    wsRef.current = next;
    setWs(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveWorkspace(next), 500);
  }

  // NEW: functions the terminal uses to read and change files
  const getFiles = () => wsRef.current?.files ?? {};
  const setFilesFromShell = (files) => update({ ...wsRef.current, files });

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

  // ----- workspace actions -----
  async function switchWorkspace(id) {
    clearTimeout(saveTimer.current);
    await saveWorkspace(ws);
    showWorkspace(await loadWorkspace(id));
  }

  async function newWorkspace() {
    const name = prompt('Workspace name');
    if (!name) return;
    const key = prompt('Template: javascript, python or web', 'javascript');
    if (!templates[key]) return alert('Unknown template');
    clearTimeout(saveTimer.current);
    await saveWorkspace(ws);
    const w = await createWorkspace(name, key);
    setWorkspaces(await listWorkspaces());
    showWorkspace(w);
  }

  if (!ws) return <div className="empty">Loading…</div>;

  return (
    <div className="app">
      <header className="topbar">
        <strong>☁ Cloud IDE</strong>
        <select value={ws.id} onChange={(e) => switchWorkspace(e.target.value)}>
          {workspaces.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
        <button onClick={newWorkspace}>+ Workspace</button>
        <button onClick={newFile}>+ File</button>
        <button onClick={deleteActiveFile}>Delete file</button>
      </header>

      <aside className="sidebar">
        <FileTree files={ws.files} activePath={activePath} onOpen={openFile} />
      </aside>

      <main className="main">
        <Tabs
          openFiles={openFiles}
          activePath={activePath}
          onSelect={setActivePath}
          onClose={closeFile}
        />
        <div className="editor-box">
          <CodeEditor
            path={activePath}
            value={activePath ? ws.files[activePath] : ''}
            onChange={changeContent}
          />
        </div>
        {/* NEW: key={ws.id} gives each workspace its own fresh terminal */}
        <Terminal key={ws.id} getFiles={getFiles} setFiles={setFilesFromShell} />
      </main>
    </div>
  );
}