# Security notes

## Threat model
Code runs in the user's own browser. The risks are: (1) code the user pastes,
(2) code that arrives from a collaborator in a shared session, (3) malformed data
from peers (names, colours, file paths).

## Controls
| Control | Where | Result |
|---|---|---|
| Execution in a Web Worker (no DOM, no cookies) | runner.js | |
| 5 s time limit, worker terminated | runner.js | |
| 100 KB output cap | runner.js | |
| fetch/XHR/WebSocket/Worker removed from JS sandbox | jsWorker.js | |
| IndexedDB, Cache Storage, BroadcastChannel removed (JS and Python) | jsWorker.js, pyWorker.js | |
| Strict CSP on the JS worker (no network, no eval, no child workers) | vercel.json | |
| Peer data sanitised (colour, name, file path) | collab.js | |
| Path-traversal checks on file paths | collab.js, shell.js | |
| Security headers (nosniff, frame deny, referrer, permissions) | vercel.json | |

## Known limitations (honest)
- **No kernel-level isolation.** A Worker is not a container. This design trades
  isolation strength for zero infrastructure.
- **Memory is not limited.** Browsers have no per-worker memory cap. The 5 s timeout
  only bounds how much a script can allocate; a hostile script can still use gigabytes.
- **CPU:** a script can use a full core until the timeout.
- **Python network access is not blocked** (Pyodide needs it to download packages).
  The strict CSP is only applied to the JS worker; the Python worker only gets a
  Report-Only policy.
- **Same origin:** workers run on the site's own origin. APIs are removed by deny-list,
  which is defence in depth, not a proof. A new browser API could be missed.

## What a production version would do
- Run code in a sandboxed iframe with an opaque origin (no `allow-same-origin`),
  which removes access to the site's storage by design.
- Or run code server-side in Docker with gVisor/Firecracker, cgroup limits and a
  seccomp profile, as in the original brief.
- Add authentication and a persistent sync server (y-websocket) for collaboration.