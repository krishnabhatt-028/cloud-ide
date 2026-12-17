# CodeSphere: Week 4 and Week 5 plan

Status at the start of Week 4: the React frontend is complete (editor, file tree, terminal, sandboxed JavaScript and Python execution, language intelligence, dashboard, Firebase login, pair programming, offline PWA). Workspaces are stored in the browser (IndexedDB).

**Goal for Weeks 4 and 5:** add a real backend (Express + Node.js + MongoDB Atlas) so workspaces are saved in the cloud, sync across devices, and are protected per user. After this the project is a MERN application.

## Scope

| In scope | Out of scope (stated openly) |
|---|---|
| Express API with MongoDB Atlas | Server-side Docker code execution (needs a paid server) |
| Server-side verification of the Firebase login token | Own password system (bcrypt + JWT) |
| Cloud sync of workspaces, local-first | Real-time sync server for pair programming (y-websocket) |
| Validation, limits, rate limiting, security headers | Billing or paid plans |
| Deployment on Vercel, tests, documentation | |

## Architecture after this plan

```mermaid
flowchart LR
  UI[React app] -->|Firebase ID token| API[Express API<br/>Vercel /api]
  UI --> Local[(IndexedDB cache)]
  API -->|verify token| Google[Google public keys]
  API --> DB[(MongoDB Atlas)]
```

- The browser keeps working offline from IndexedDB. Changes are pushed to the server when online.
- The server never trusts the browser: every request carries a Firebase token, and every query is filtered by the user's id.

## Data model

Collection `workspaces`:

| Field | Type | Notes |
|---|---|---|
| `_id` | string (uuid) | same id the frontend already uses |
| `ownerId` | string | Firebase user id, indexed |
| `name` | string | max 80 characters |
| `template` | string | `javascript`, `python`, `web`, `blank` |
| `starred`, `deleted` | boolean | |
| `files` | `[{ path, content }]` | an array, because MongoDB field names should not contain dots |
| `createdAt`, `updatedAt` | date | `updatedAt` decides sync conflicts |

Limits: 200 files per workspace, 500 KB per file, 2 MB per workspace (MongoDB's document limit is 16 MB, so this is safe).

## API

All routes require `Authorization: Bearer <Firebase ID token>`.

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/workspaces` | list my workspaces (without file contents) |
| GET | `/api/workspaces/:id` | one workspace with files |
| POST | `/api/workspaces` | create |
| PUT | `/api/workspaces/:id` | save files and name (with `updatedAt` check) |
| PATCH | `/api/workspaces/:id` | star, trash, restore, rename |
| DELETE | `/api/workspaces/:id` | delete permanently |
| GET | `/api/health` | uptime check |

---

## Week 4: Backend

### Day 1: MongoDB Atlas and project setup
- [ ] Create a free Atlas cluster (M0), a database user, and allow network access (`0.0.0.0/0` for Vercel, with a strong password)
- [ ] Copy the connection string into `.env.local` as `MONGODB_URI`
- [ ] Install: `express`, `mongoose`, `jose`, `zod`, `helmet`, `express-rate-limit`, `cors`
- [ ] Create `/api/index.js` exporting the Express app

### Day 2: Database layer
- [ ] Mongoose model for `workspaces` with the schema above and an index on `ownerId`
- [ ] Cached MongoDB connection (needed for serverless functions)
- [ ] Seed script and a quick connection test

### Day 3: Authentication middleware
- [ ] Verify the Firebase ID token with `jose` (issuer, audience, expiry, signature from Google's public keys)
- [ ] Attach `req.uid`; reject with 401 when missing or invalid
- [ ] Add `FIREBASE_PROJECT_ID` to the environment variables

### Day 4: Workspace routes
- [ ] Implement the six routes with `ownerId` filtering on every query
- [ ] Validate bodies with `zod` (types, lengths, allowed templates, path rules: no `..`, no leading `/`)
- [ ] Enforce the size limits and return clear error messages

### Day 5: Hardening
- [ ] `helmet` security headers, CORS limited to the site's origin
- [ ] Rate limit (for example 100 requests per 15 minutes per user)
- [ ] Central error handler, no stack traces in responses
- [ ] Test the API with Postman or curl: no token, wrong token, another user's id, oversized file, bad path

### Day 6 to 7: Deploy and buffer
- [ ] Add `MONGODB_URI` and `FIREBASE_PROJECT_ID` in Vercel, deploy, check `/api/health`
- [ ] Fix problems found in deployment
- [ ] Update this plan with what actually happened

**Week 4 deliverables:** working API on Vercel, MongoDB collection with real documents, a Postman collection or curl list in `docs/api-tests.md`, test results for the auth and ownership checks.

---

## Week 5: Frontend integration, testing and delivery

### Day 1: API client
- [ ] `src/lib/api.js` that attaches a fresh Firebase token to every request
- [ ] Handle 401 (log the user out), offline errors, and timeouts

### Day 2: Local-first sync
- [ ] Dashboard: show local workspaces immediately, then fetch the server list and merge
- [ ] IDE: load from the server when the cloud copy is newer, otherwise from IndexedDB
- [ ] Save: write to IndexedDB at once, push to the server after a short delay (debounced)
- [ ] Conflict rule: the newer `updatedAt` wins (last-write-wins). Document that two devices editing at the same time can lose the older change

### Day 3: Migration and offline queue
- [ ] One-time "Upload my local workspaces" for work created before the backend existed
- [ ] If offline, remember unsynced changes and send them when the connection returns
- [ ] Show a small sync status in the top bar (Saved, Syncing, Offline)

### Day 4: Testing
- [ ] Backend tests with `supertest` (auth, ownership, validation, limits)
- [ ] Extend the `selftest` command with an API check (create, read, delete a test workspace)
- [ ] Manual test on two devices: create on one, see it on the other

### Day 5: Security review
- [ ] Update `docs/security.md`: new threats (stolen token, another user's id, large payloads) and the controls
- [ ] Confirm no secrets are in the repository (only `.env.local`, which is ignored)
- [ ] Run `npm audit` and fix what is reasonable

### Day 6: Documentation and demo
- [ ] Update the root README: stack, architecture diagram, API table, setup steps
- [ ] Record a new demo: log in on two devices and show the same workspaces
- [ ] Update resume bullets and the LinkedIn post

### Day 7: Buffer and final review
- [ ] Fix remaining bugs, final deploy, check the live link in a private window

**Week 5 deliverables:** frontend connected to the API with cloud sync, tests, updated security notes, README, and demo video.

---

## Definition of done

- [ ] A user can log in on a second device and see their workspaces
- [ ] A user cannot read or change another user's workspace (tested)
- [ ] The app still works offline and syncs when back online
- [ ] Oversized or malformed requests are rejected with clear errors
- [ ] No secrets in the repository
- [ ] README, security notes and API notes are up to date
- [ ] The live deployment works from a fresh browser

## Risks and how to handle them

| Risk | What to do |
|---|---|
| Sync conflicts between devices | Last-write-wins, documented; show "Synced at" time |
| Serverless cold starts or connection limits | Cache the MongoDB connection; keep the API small |
| Atlas free tier limits (512 MB) | Enforce file and workspace size limits |
| Token verification mistakes | Test with expired, wrong-project and missing tokens |
| Running out of time | Cut in this order: offline queue, migration tool, extra tests. Never cut auth and ownership checks |

