# CodeSphere: a cloud IDE that runs in your browser

[![Live demo](https://img.shields.io/badge/live%20demo-cloud--ide--liard.vercel.app-2563eb)](https://cloud-ide-liard.vercel.app)

**Live demo: https://cloude-ide-liard.vercel.app**

![CodeSphere dashboard and editor](docs/screenshot.png)

CodeSphere is a browser-based IDE with a multi-file editor, a terminal, sandboxed JavaScript and Python execution, language intelligence, real-time pair programming and offline support. It has no backend: everything runs in the browser and the app is hosted as a static site on Vercel.

## Features

- **Editor:** Monaco (the engine behind VS Code) with multi-file tabs, syntax highlighting and a virtualized file explorer
- **Workspaces:** create from templates (JavaScript, Python, HTML/CSS, Blank), import a folder, rename, duplicate, star, trash and restore. Saved in IndexedDB
- **Dashboard:** recent workspaces, quick actions, templates, and usage stats computed from real data (workspaces, executions, coding time, storage)
- **Terminal:** xterm.js with a custom in-browser shell. Commands: `ls`, `cd`, `pwd`, `cat`, `echo`, `touch`, `mkdir`, `rm`, `node`, `python`, `history`, `clear`, `bench`, `selftest`
- **Sandboxed execution:** JavaScript and Python run in Web Workers. Python runs on [Pyodide](https://pyodide.org) (CPython compiled to WebAssembly). Limits: 5 s time limit, 100 KB output cap, Ctrl+C to stop
- **Language intelligence:** cross-file TypeScript/JavaScript diagnostics and completion, Python completion with auto-import, and a Python linter built on CPython's `ast`
- **Pair programming:** share a link and edit the same workspace live with colored cursors and names, synced file tree and presence avatars (Yjs CRDTs over WebRTC)
- **Offline:** installable PWA that keeps working without a connection
- **Built-in checks:** run `selftest` in the terminal to test the sandbox limits, both runtimes, the linter and the collaboration merge logic

## Architecture

```mermaid
flowchart LR
  UI[React UI] --> Monaco[Monaco editor]
  UI --> Term[xterm.js terminal]
  UI --> Dash[Dashboard]
  Monaco --> Lang[Language services<br/>TS worker + Pyodide linter]
  Monaco --> Bind[Yjs binding]
  Bind --> RTC[WebRTC peers]
  Term --> Shell[In-browser shell]
  Shell --> FS[(Virtual file system<br/>IndexedDB)]
  Shell --> Runner[Runner]
  Runner --> JS[Web Worker: JavaScript]
  Runner --> Py[Web Worker: Pyodide / WebAssembly]
```

## How it maps to the original brief

This project started from a plan for a distributed cloud IDE with Docker containers, node-pty and MongoDB. I built a serverless version so it can be hosted for free and work offline. The trade-offs are documented below and in `docs/security.md`.

| Original requirement | This project |
|---|---|
| Docker containers per session | Web Worker sandboxes (no server) |
| node-pty + WebSocket terminal | xterm.js + in-browser shell |
| cgroups / seccomp limits | time limit, output cap, removed browser APIs, strict CSP on the JS worker |
| LSP over WebSockets | in-browser language services (Monaco workers + Pyodide linter) |
| Yjs pair programming | Yjs + WebRTC with a custom Monaco binding |
| WASM execution fallback | Pyodide (Python in WebAssembly) |
| Nginx / Traefik deployment | Vercel static hosting + security headers |
| MongoDB workspaces | IndexedDB |

## Tech stack

React, Vite, Monaco Editor, xterm.js, Pyodide, Yjs, y-webrtc, idb-keyval, lucide-react, vite-plugin-pwa. Deployed on Vercel.

## Using it

1. Open the [live demo](https://cloud-ide-liard.vercel.app) and create a workspace from the dashboard.
2. Edit files, then press **Run** or type `node index.js` / `python main.py` in the terminal.
3. Press **Share** to get a link. Open it in another tab or device to edit together.
4. Type `selftest` in the terminal to run the built-in checks.

Pair programming is peer-to-peer. The host's tab must stay open, and connecting two different devices needs a reachable WebRTC signaling server (two tabs in the same browser work without one).

## Security

Details, test cases and results are in [docs/security.md](docs/security.md).

Controls: Worker isolation (no DOM or cookies), a 5 s time limit enforced by terminating the worker, an output cap, removal of network, storage and child-worker APIs from the JS sandbox, a strict Content Security Policy on the JS worker, and validation of all data received from collaborators (names, colors, file paths).

Known limits, stated plainly:

- A Web Worker is not a container. There is no kernel-level isolation.
- Browsers give no per-worker memory limit, so a hostile script can use a lot of memory before the timeout.
- Workers run on the site's own origin, and the dangerous APIs are removed by deny-list. This is defense in depth, not a proof.
- Python network access is not blocked, because Pyodide needs the network to download packages.

A production version would run code in a sandboxed iframe with an opaque origin, or server-side in containers (for example gVisor or Firecracker) with cgroup limits and a seccomp profile.

## Run locally

```bash
git clone https://github.com/krishnabhatt-028/cloud-ide.git
cd cloud-ide
npm install
npm run dev                         # development
npm run build && npm run preview    # production build (needed to test the PWA)
```

## Project structure

```
src/
  pages/        Dashboard.jsx, IDE.jsx
  components/   CodeEditor, FileTree, Tabs, Terminal, NewWorkspaceModal
  lib/          fs (storage), shell, runner, languages, pyLint, collab, stats, selftest
  workers/      jsWorker, pyWorker, pyLintWorker
  config.js     limits, links, signaling servers
  templates.js  workspace templates
vercel.json     security headers
docs/           security.md, benchmarks, screenshots
```

## Roadmap

- Run code in a sandboxed iframe with an opaque origin
- Optional Express + MongoDB layer for accounts and cloud sync
- A persistent sync server (y-websocket) for collaboration
- Automated tests in CI

README
 · MD
CodeSphere: Week 4 and Week 5 plan

Status at the start of Week 4: the React frontend is complete (editor, file tree, terminal, sandboxed JavaScript and Python execution, language intelligence, dashboard, Firebase login, pair programming, offline PWA). Workspaces are stored in the browser (IndexedDB).

Goal for Weeks 4 and 5: add a real backend (Express + Node.js + MongoDB Atlas) so workspaces are saved in the cloud, sync across devices, and are protected per user. After this the project is a MERN application.

Scope
In scope	Out of scope (stated openly)
Express API with MongoDB Atlas	Server-side Docker code execution (needs a paid server)
Server-side verification of the Firebase login token	Own password system (bcrypt + JWT)
Cloud sync of workspaces, local-first	Real-time sync server for pair programming (y-websocket)
Validation, limits, rate limiting, security headers	Billing or paid plans
Deployment on Vercel, tests, documentation	
Architecture after this plan
Firebase ID token
verify token
React app
Express API Vercel /api
IndexedDB cache
Google public keys
MongoDB Atlas
The browser keeps working offline from IndexedDB. Changes are pushed to the server when online.
The server never trusts the browser: every request carries a Firebase token, and every query is filtered by the user's id.
Data model

Collection workspaces:

Field	Type	Notes
_id	string (uuid)	same id the frontend already uses
ownerId	string	Firebase user id, indexed
name	string	max 80 characters
template	string	javascript, python, web, blank
starred, deleted	boolean	
files	[{ path, content }]	an array, because MongoDB field names should not contain dots
createdAt, updatedAt	date	updatedAt decides sync conflicts

Limits: 200 files per workspace, 500 KB per file, 2 MB per workspace (MongoDB's document limit is 16 MB, so this is safe).

API

All routes require Authorization: Bearer <Firebase ID token>.

Method	Route	Purpose
GET	/api/workspaces	list my workspaces (without file contents)
GET	/api/workspaces/:id	one workspace with files
POST	/api/workspaces	create
PUT	/api/workspaces/:id	save files and name (with updatedAt check)
PATCH	/api/workspaces/:id	star, trash, restore, rename
DELETE	/api/workspaces/:id	delete permanently
GET	/api/health	uptime check

## Author

Krishna Bhatt ([@krishnabhatt-028](https://github.com/krishnabhatt-028))