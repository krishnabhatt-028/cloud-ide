import { get, set, del, keys } from 'idb-keyval';
import { templates } from '../templates';

// ---------- storage (replaces MongoDB) ----------
const KEY = (id) => 'ws:' + id;

export async function listWorkspaces() {
  const allKeys = await keys();
  const wsKeys = allKeys.filter((k) => typeof k === 'string' && k.startsWith('ws:'));
  const list = [];
  for (const k of wsKeys) list.push(await get(k));
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export const loadWorkspace = (id) => get(KEY(id));
// touch = true updates "Updated 2h ago"; star/trash changes pass false
export const saveWorkspace = (ws, touch = true) =>
  set(KEY(ws.id), touch ? { ...ws, updatedAt: Date.now() } : ws);
export const deleteWorkspace = (id) => del(KEY(id));

export async function patchWorkspace(id, patch) {
  const ws = await loadWorkspace(id);
  if (ws) await saveWorkspace({ ...ws, ...patch }, false);
}

export async function createWorkspace(name, templateKey) {
  const ws = {
    id: crypto.randomUUID(),
    name,
    template: templateKey,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    starred: false,
    deleted: false,
    files: { ...templates[templateKey].files },
  };
  await saveWorkspace(ws, false);
  return ws;
}

export async function duplicateWorkspace(id) {
  const ws = await loadWorkspace(id);
  const copy = {
    ...ws,
    id: crypto.randomUUID(),
    name: ws.name + ' (copy)',
    createdAt: Date.now(),
    starred: false,
    deleted: false,
  };
  await saveWorkspace(copy);
  return copy;
}

// Import a folder picked from the user's computer (text files only)
export async function importFiles(name, fileList) {
  const files = {};
  let count = 0;
  for (const f of fileList) {
    const rel = (f.webkitRelativePath || f.name).split('/').slice(1).join('/') || f.name;
    if (/(^|\/)(node_modules|\.git|dist|build)\//.test(rel)) continue;
    if (f.size > 500_000 || count >= 200) continue;
    try {
      const text = await f.text();
      if (text.includes('\u0000')) continue; // binary file
      files[rel] = text;
      count++;
    } catch { /* skip unreadable file */ }
  }
  if (!count) return null;
  const ws = {
    id: crypto.randomUUID(), name, template: 'blank',
    createdAt: Date.now(), updatedAt: Date.now(), starred: false, deleted: false, files,
  };
  await saveWorkspace(ws, false);
  return ws;
}
// ---------- helpers ----------
const LANGS = {
  js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
  py: 'python', html: 'html', css: 'css', json: 'json', md: 'markdown',
};
export function languageOf(path) {
  const ext = path.split('.').pop().toLowerCase();
  return LANGS[ext] || 'plaintext';
}

// Turns { 'src/utils.js': '..', 'index.js': '..' } into a tree for the explorer
export function buildTree(files) {
  const root = [];
  for (const path of Object.keys(files).sort()) {
    const parts = path.split('/');
    let level = root;
    parts.forEach((part, i) => {
      const id = parts.slice(0, i + 1).join('/');
      let node = level.find((n) => n.id === id);
      if (!node) {
        node = { id, name: part };
        if (i < parts.length - 1) node.children = [];
        level.push(node);
      }
      level = node.children;
    });
  }
  return root;
}