import { get, set, del, keys } from 'idb-keyval';
import { templates } from '../templates';

// ---------- storage ( MongoDB) ----------
export async function listWorkspaces() {
  const allKeys = await keys();
  const wsKeys = allKeys.filter((k) => typeof k === 'string' && k.startsWith('ws:'));
  const list = [];
  for (const k of wsKeys) list.push(await get(k));
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export const loadWorkspace = (id) => get('ws:' + id);
export const saveWorkspace = (ws) => set('ws:' + ws.id, ws);
export const deleteWorkspace = (id) => del('ws:' + id);

export async function createWorkspace(name, templateKey) {
  const ws = {
    id: crypto.randomUUID(),
    name,
    template: templateKey,
    createdAt: Date.now(),
    files: { ...templates[templateKey].files },
  };
  await saveWorkspace(ws);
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