import { useEffect, useRef, useState } from 'react';
import { Home, Folder, Star, Trash2, LayoutGrid, Search, Sun, Moon, Plus, Upload, Clock, Users, Cloud, Zap, ArrowRight, Play } from 'lucide-react';
import {
  listWorkspaces, createWorkspace, patchWorkspace, deleteWorkspace,
  duplicateWorkspace, importFiles,
} from '../lib/fs';
import { getStats } from '../lib/stats';
import { templates } from '../templates';
import { USER, LIMITS, LINKS } from '../config';
import NewWorkspaceModal from '../components/NewWorkspaceModal';
import './Dashboard.css';

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'workspaces', label: 'My Workspaces', icon: Folder },
  { id: 'starred', label: 'Starred', icon: Star },
  { id: 'trash', label: 'Trash', icon: Trash2 },
];

function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  return Math.floor(s / 86400) + 'd ago';
}
function formatBytes(n) {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}
const sizeOf = (w) => Object.entries(w.files).reduce((n, [p, c]) => n + p.length + c.length, 0);
const stamp = (w) => w.updatedAt ?? w.createdAt;
const isActive = (w) => Date.now() - stamp(w) < 7 * 86400 * 1000; // opened in the last 7 days
const pct = (v, max) => Math.min(100, Math.round((v / max) * 100));

function Bar({ label, icon, text, value, color }) {
  return (
    <div className="d-usage">
      <div className="d-usage-top">
        <span>{icon} {label}</span>
        <b>{text}</b>
      </div>
      <div className="d-bar"><i style={{ width: value + '%', background: color }} /></div>
      <small>{value}%</small>
    </div>
  );
}

export default function Dashboard() {
  const [list, setList] = useState([]);
  const [stats, setStats] = useState({ executions: 0, codingMs: 0 });
  const [view, setView] = useState('dashboard');
  const [query, setQuery] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [preset, setPreset] = useState('javascript');
  const [menuId, setMenuId] = useState(null);
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('theme') || 'light'; } catch { return 'light'; }
  });
  const searchRef = useRef(null);
  const importRef = useRef(null);

  async function load() {
    const [l, s] = await Promise.all([listWorkspaces(), getStats()]);
    setList(l);
    setStats(s);
  }
  useEffect(() => { load(); }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('theme', theme); } catch { /* ignore */ }
  }, [theme]);

  // Ctrl/Cmd + K focuses the search box, any click closes the ⋮ menu
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    const close = () => setMenuId(null);
    window.addEventListener('keydown', onKey);
    window.addEventListener('click', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('click', close);
    };
  }, []);

  // ----- numbers for the cards -----
  const live = list.filter((w) => !w.deleted);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const newThisMonth = live.filter((w) => w.createdAt >= monthStart.getTime()).length;
  const used = live.reduce((n, w) => n + sizeOf(w), 0);
  const hours = Math.floor(stats.codingMs / 3600000);
  const mins = Math.floor((stats.codingMs % 3600000) / 60000);

  // ----- which workspaces to show -----
  const source = view === 'trash' ? list.filter((w) => w.deleted)
    : view === 'starred' ? live.filter((w) => w.starred)
    : live;
  const filtered = source
    .filter((w) => w.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => stamp(b) - stamp(a));
  const shown = view === 'dashboard' ? filtered.slice(0, 5) : filtered;
  const titles = { dashboard: 'Recent Workspaces', workspaces: 'My Workspaces', starred: 'Starred', trash: 'Trash' };

  const openWs = (id) => { window.location.hash = '#/ide/' + id; };

  function openCreate(key = 'javascript') {
    if (live.length >= LIMITS.workspaces) return alert(`Workspace limit reached (${LIMITS.workspaces})`);
    setPreset(key);
    setShowNew(true);
  }

  async function handleCreate(name, key) {
    const w = await createWorkspace(name, key);
    setShowNew(false);
    openWs(w.id);
  }

  async function onImport(e) {
    const picked = [...e.target.files];
    e.target.value = '';
    if (!picked.length) return;
    const folderName = picked[0].webkitRelativePath?.split('/')[0] || 'Imported project';
    const w = await importFiles(folderName, picked);
    if (!w) return alert('No text files could be imported');
    openWs(w.id);
  }

  async function act(kind, w) {
    setMenuId(null);
    if (kind === 'star') await patchWorkspace(w.id, { starred: !w.starred });
    if (kind === 'rename') {
      const name = prompt('New name', w.name);
      if (name?.trim()) await patchWorkspace(w.id, { name: name.trim() });
    }
    if (kind === 'duplicate') await duplicateWorkspace(w.id);
    if (kind === 'trash') await patchWorkspace(w.id, { deleted: true });
    if (kind === 'restore') await patchWorkspace(w.id, { deleted: false });
    if (kind === 'purge' && confirm('Delete permanently? This cannot be undone.')) await deleteWorkspace(w.id);
    load();
  }

  function goTemplates() {
    setView('dashboard');
    setTimeout(() => document.getElementById('templates')?.scrollIntoView({ behavior: 'smooth' }), 50);
  }

  const latest = [...live].sort((a, b) => stamp(b) - stamp(a))[0];

  return (
    <div className="dash">
      {/* ---------- sidebar ---------- */}
      <aside className="d-side">
        <div className="d-logo">
          <span className="d-mark">{'</>'}</span>
          <div>CodeSphere<small>Cloud IDE</small></div>
        </div>

        {NAV.map(({ id, label, icon: Icon }) => (
          <button key={id} className={'d-nav' + (view === id ? ' active' : '')} onClick={() => setView(id)}>
            <Icon size={18} /> {label}
          </button>
        ))}
        <button className="d-nav" onClick={goTemplates}><LayoutGrid size={18} /> Templates</button>

        <div className="d-grow" />
        <div className="d-promo">
          <b>Like this project?</b>
          <p>Browser-based IDE with sandboxed code execution. Built with React.</p>
          <a className="d-btn primary" href={LINKS.github} target="_blank" rel="noreferrer">
            View on GitHub <ArrowRight size={14} />
          </a>
        </div>
      </aside>

      {/* ---------- main ---------- */}
      <div className="d-main">
        <header className="d-top">
          <div className="d-search">
            <Search size={16} />
            <input
              ref={searchRef}
              placeholder="Search workspaces…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <kbd>Ctrl K</kbd>
          </div>
          <a className="d-btn" href={LINKS.docs} target="_blank" rel="noreferrer">Docs</a>
          <button className="d-btn icon" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Toggle theme">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <div className="d-user">
            <span className="d-avatar">{USER.initials}</span> {USER.name}
          </div>
        </header>

        <div className="d-body">
          <h1 className="d-hello">Welcome back, {USER.first}! 👋</h1>
          <p className="d-muted">Ready to build something amazing today?</p>

          {/* stat cards */}
          <div className="d-stats">
            <div className="d-card d-stat">
              <span className="d-stat-icon" style={{ background: '#dbeafe', color: '#2563eb' }}><Folder size={24} /></span>
              <div><b>{live.length}</b><span>Workspaces</span><small>+{newThisMonth} this month</small></div>
            </div>
            <div className="d-card d-stat">
              <span className="d-stat-icon" style={{ background: '#dcfce7', color: '#16a34a' }}><Play size={24} /></span>
              <div><b>{stats.executions}</b><span>Executions</span><small>this month</small></div>
            </div>
            <div className="d-card d-stat">
              <span className="d-stat-icon" style={{ background: '#fef3c7', color: '#d97706' }}><Clock size={24} /></span>
              <div><b>{hours}h {mins}m</b><span>Coding Time</span><small>this month</small></div>
            </div>
            <div className="d-card d-stat">
              <span className="d-stat-icon" style={{ background: '#ede9fe', color: '#7c3aed' }}><Cloud size={24} /></span>
              <div>
                <b>{formatBytes(used)}</b><span>Storage Used</span>
                <div className="d-bar"><i style={{ width: pct(used, LIMITS.storageBytes) + '%', background: '#7c3aed' }} /></div>
                <small>of {formatBytes(LIMITS.storageBytes)}</small>
              </div>
            </div>
          </div>

          <div className="d-grid">
            {/* workspace list */}
            <section className="d-card">
              <div className="d-head">
                <h2>{titles[view]}</h2>
                {view === 'dashboard' && (
                  <button className="d-btn small" onClick={() => setView('workspaces')}>View all <ArrowRight size={14} /></button>
                )}
              </div>

              {shown.length === 0 && <div className="d-empty">Nothing here yet.</div>}

              {shown.map((w) => {
                const t = templates[w.template] ?? templates.blank;
                return (
                  <div className="d-row" key={w.id}>
                    <span className="d-badge" style={{ background: t.color }}>{t.badge}</span>
                    <div className="d-rowmain">
                      <div className="d-name">{w.starred && <Star size={13} fill="currentColor" />} {w.name}</div>
                      <div className="d-muted">{t.label} • Updated {timeAgo(stamp(w))}</div>
                    </div>
                    <div className={'d-status ' + (isActive(w) ? 'on' : 'off')}>
                      <i /> {isActive(w) ? 'Active' : 'Inactive'}
                    </div>
                    <div className="d-people"><Users size={15} /> 1</div>
                    {w.deleted
                      ? <button className="d-btn small" onClick={() => act('restore', w)}>Restore</button>
                      : <button className="d-btn small" onClick={() => openWs(w.id)}>Open</button>}
                    <div className="d-menu-wrap">
                      <button
                        className="d-dots"
                        onClick={(e) => { e.stopPropagation(); setMenuId(menuId === w.id ? null : w.id); }}
                      >⋮</button>
                      {menuId === w.id && (
                        <div className="d-menu" onClick={(e) => e.stopPropagation()}>
                          {w.deleted ? (
                            <>
                              <button onClick={() => act('restore', w)}>Restore</button>
                              <button onClick={() => act('purge', w)}>Delete forever</button>
                            </>
                          ) : (
                            <>
                              <button onClick={() => act('star', w)}>{w.starred ? 'Unstar' : 'Star'}</button>
                              <button onClick={() => act('rename', w)}>Rename</button>
                              <button onClick={() => act('duplicate', w)}>Duplicate</button>
                              <button onClick={() => act('trash', w)}>Move to Trash</button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>

            {/* right column */}
            <div className="d-col">
              <section className="d-card">
                <div className="d-head"><h2><Zap size={15} /> Quick Actions</h2></div>
                <button className="d-action" onClick={() => openCreate()}>
                  <Plus size={18} /><div><b>New Workspace</b><small>Create a new workspace</small></div>
                </button>
                <button className="d-action" onClick={() => importRef.current?.click()}>
                  <Upload size={18} /><div><b>Import Folder</b><small>From your computer</small></div>
                </button>
                <button className="d-action" disabled={!latest} onClick={() => latest && openWs(latest.id)}>
                  <Clock size={18} /><div><b>Resume Last</b><small>{latest ? latest.name : 'No workspace yet'}</small></div>
                </button>
                <input ref={importRef} type="file" hidden multiple webkitdirectory="" onChange={onImport} />
              </section>

              <section className="d-card">
                <div className="d-head"><h2>Resource Usage</h2></div>
                <Bar label="Storage" icon="☁" color="#2563eb"
                  text={`${formatBytes(used)} / ${formatBytes(LIMITS.storageBytes)}`}
                  value={pct(used, LIMITS.storageBytes)} />
                <Bar label="Executions" icon="⚡" color="#16a34a"
                  text={`${stats.executions} / ${LIMITS.executions}`}
                  value={pct(stats.executions, LIMITS.executions)} />
                <Bar label="Workspaces" icon="📁" color="#7c3aed"
                  text={`${live.length} / ${LIMITS.workspaces}`}
                  value={pct(live.length, LIMITS.workspaces)} />
              </section>
            </div>
          </div>

          {/* templates */}
          <section className="d-card" id="templates">
            <div className="d-head"><h2>Popular Templates</h2></div>
            <div className="d-templates">
              {Object.entries(templates).map(([key, t]) => (
                <button key={key} className="d-tpl" onClick={() => openCreate(key)}>
                  <span className="d-badge" style={{ background: t.color }}>{t.badge}</span>
                  <div><b>{t.label}</b><small>{t.desc}</small></div>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>

      {showNew && (
        <NewWorkspaceModal initialTemplate={preset} onCreate={handleCreate} onClose={() => setShowNew(false)} />
      )}
    </div>
  );
}