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

### Authenticated project milestones

The Progress tab loads milestone evidence from TGG Projects through the same-origin Headquarters worker. GitHub Pages continues to serve public snapshots. Use a worker deployment for live private progress.

Set `TGG_PROJECTS_URL` to the HTTPS origin of the trusted TGG Projects service that serves `GET /v1/progress`. Install `TGG_PROJECTS_INTERNAL_TOKEN` and `TGG_HQ_OPERATOR_TOKEN` as worker secrets. Use separate values. The operator token accepts 32–128 URL-safe characters and should be generated from at least 32 random bytes. Enter only the operator token in the Progress tab. The page clears the form after submission and keeps the returned report in memory until you clear it or leave the tab.

Keep both tokens out of `VITE_*` settings, build inputs, and published evidence. The worker calls the configured origin with the internal token, blocks redirects, and serves private responses with `Cache-Control: private, no-store`.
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
