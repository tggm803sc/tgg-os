# TGG OS

[![CI](https://github.com/tggm803sc/tgg-os/actions/workflows/ci.yml/badge.svg)](https://github.com/tggm803sc/tgg-os/actions/workflows/ci.yml)
[![node](https://img.shields.io/badge/node-%5E20.19%20%7C%7C%20%5E22.13%20%7C%7C%20%3E%3D23.5-blue)](package.json)

Unified front door for the TGG apps. Snap — camera, stories, chats and streaks — runs inside it, and the rest of the suite launches from the app grid.

## Development

Node 20.19+ is what CI runs (Vite 8 needs `^20.19.0 || ^22.13.0 || >=23.5.0`); `.nvmrc` pins the major for nvm/fnm users (`nvm use`).

```bash
npm install
npm run dev      # http://localhost:3002
npm run build    # refreshes APK metadata, then builds to dist/
```

`prebuild` refreshes the studio APK version and size into `src/apk-meta.json`; if the APK can't be fetched it keeps the cached values so the build still succeeds.

CI runs `npm ci`, `npm run typecheck` and `npm run build` on every push.

## Production Headquarters

Open Hub → Production Headquarters, or append `#production` to the OS entry URL.
The public registry and audit are versioned in Git. The operator registry can be imported
per device to show private repository names and private evidence links. It does not upload
the file or grant access to those repositories.

Task and release-review records are GitHub issues, shared with the team's existing tools.
Prepare a record in Headquarters, then submit and assign it in GitHub. Use the existing
conversation and close/reopen controls to record review decisions. TGG Autopilot and the
existing release checks remain the execution authority. A lane is a proposed owner until a
GitHub assignee is recorded. Reported file overlaps are advisory and do not grant a lease.

The Pages workflow refreshes public evidence every six hours and on manual dispatch.
Configure this repository's Pages source as GitHub Actions for live deployment. CI runs
without exposing browser credentials. Local development serves the checked-in audit; to
refresh it outside GitHub Actions, run `node scripts/production-evidence.mjs /tmp/production-evidence.json`
with locally configured GitHub credentials if required for rate limits. Keep operator files
outside this public repository.

### Phase 2 browser acceptance

Verified local production build of the merged OS HQ app (source tree from PR #22,
merged as `07d984a`) in headless Chromium at 390 × 844 on December 7, 2026.
Passed Hub navigation, all 12 department choices, task and release issue display,
issue URL preparation, import of 26 operator records, reload persistence and
horizontal layout. No page exceptions were reported. Physical Android acceptance
remains pending. The main CI run is 47921976646, and the official Pages deployment
is blocked at 47921976682 by the repository Pages configuration.

### Studio Connections (local workstation)

Production Headquarters → Studio connections can check already-installed services using the local, read-only companion. The public site never probes an operator's machine. Put a **device-only** schema-1 JSON config outside Git, with service records selected from `world-review`, `world-qa`, `skydrive`, `phone`, `ollama`, `desktop`, `codex`, and `cline`. HTTP records have an explicit `http://127.0.0.1:PORT/path` `url` and optional same-origin `launch`. Ollama uses `/api/tags`. The remaining three evidence records have a `checkedAt` ISO timestamp, `status` (`verified`, `configured`, or `pending`) and a brief `detail`; these are evidence, not a live-control claim. No secret, query, filesystem path, remote host, or credential belongs in the config or public repository.

Run `npm run build` locally; then `npm run studio:local -- /path/to/private-device-config.json 48774`. The server binds to IPv4 loopback, validates Host and same-origin requests, exposes GET-only status, and does not start workers, touch game saves, send input, or publish to GitHub. The browser launches configured local workspaces as separate tabs. Run `npm run test:studio` to exercise the request and data boundaries.

### Scoped Studio game QA (optional private review)
The local companion can optionally use the existing, checksum-pinned V6 six-scenario browser QA harness. Add a private `qa` object beside `services` in the device configuration containing absolute paths to the QA source root, a separate existing private evidence directory (outside the static web root), and the installed Chrome executable: `{"root":"<absolute QA world root>","evidenceRoot":"<absolute private output directory>","chrome":"<absolute browser executable>"}`. Omit it to disable task dispatch. No local paths or results belong in Git.

The fixed QA task is limited to the existing isolated loopback QA origin, starts only after the local operator explicitly initiates it, checks the exact pinned runner, guard and synthetic scenario manifest, and uses a fresh report directory for each run. The local API accepts only same-origin token-bound start/cancel requests with empty bodies, never arbitrary commands or destinations. It returns scenario statuses only, not raw reports or screenshots. One active task at a time; 15-minute timeout; cancellation targets only that task's isolated process. No background task is started by loading the UI. Run `npm run test:studio` before enabling it. This source review does not establish that the task is live on a device until an actual isolated browser run passes.

### Scoped engineering lane (private review)
The optional local `engineering` configuration has two absolute private paths: `codexJs` (the installed, fingerprint-pinned Codex CLI launcher) and `workRoot` (a separate existing directory outside the served web root). The first explicitly initiated, fixed engineering smoke task creates a fresh disposable directory, calls Codex directly through Node with a workspace-write sandbox, on-request auto review, ignored connector config, no subagents, disabled web search and workspace network, and ephemeral session. The CLI uses the operator's existing authenticated account normally; no key is copied to the browser or task. The only task prompt is a fixed two-file arithmetic exercise. No general shell endpoint, arbitrary project paths or arbitrary model prompts. The task reports PASS only when Codex completed, executed the expected Node test, and bounded inspection confirms both source files. The companion does not execute unreviewed generated code outside Codex. The operator starts one job explicitly, can cancel that job, and is never asked to allow broad system access to make it work. Do not claim general project coding is verified from this smoke alone.
