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
on the local-only Windows Workspace origin to show private repository names and private evidence links. It does not upload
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


## The-Studio Windows Workspace (private review)

This is a **new view in the existing TGG OS**, reachable from the OS home and Hub. It is not a replacement Windows shell, a new agent service, or a new project registry. Existing TGG apps and Headquarters remain in place.

On a Windows machine with this repository and the existing Node dependencies:

```powershell
npm ci
npm run windows:workspace
```

The existing Vite app opens at `http://127.0.0.1:3002/#windows`. It binds only to loopback and keeps credentials outside TGG OS. Use the Windows Workspace's links to open TGG Connect's existing operator console, or the opt-in SkyDrive page. The latter follows [the SkyDrive draft #1394](https://github.com/tggm803sc/tggm/pull/1394) at reviewed interface revision `ed98939` and **does not** start or install SkyDrive. Connect and SkyDrive may be unavailable if their local services are not running. Do not expose either service to the LAN or Internet as part of this preview.

### Status and native application launch

Run this **read-only** check from the local repository terminal. It requests only Connect's fixed health route and SkyDrive's fixed app page; no redirects, credentials, scans, remote requests or model calls. It writes a JSON report to standard output:

```powershell
node scripts/windows-workspace.mjs check | Set-Content -Encoding utf8 windows-status.json
```

Use **Load status report** in the local Workspace. The status is a five-minute observation, not continuous health, device certification, an authenticated session or permission. It contains IDs, timestamps, platform category and availability states only. No local path, token, username or file content is retained. The report is imported in memory; it clears on reload. Public/remote browser origins see catalog entries only and cannot open loopback links or import the report.

Supply an **explicit existing trusted Windows installation path** to check a nominated native program (not a filesystem search). For example, substitute your installed `blender.exe`:

```powershell
node scripts/windows-workspace.mjs check --blender "C:\Path\To\blender.exe" | Set-Content -Encoding utf8 windows-status.json
node scripts/windows-workspace.mjs open blender "C:\Path\To\blender.exe" --confirm blender
```

Supported native IDs are `astro` (`TGGLocalAI.exe`), `blender` (`blender.exe`) and `unreal` (`UnrealEditor.exe`). The local operator must nominate the executable and explicitly confirm the tool ID. The open command verifies a local drive path and exact basename, resolves it to a regular file, and launches it without a shell, arbitrary arguments or a project file. It is not a code-signing or executable-safety scanner: choose the application's trusted installation. Check its actual window before assigning work. TGG Game Studio uses its existing web workspace.

**Connection boundary:** TGG Connect remains the one authorization, task and artifact bridge. Actual local Astro model use, phone access, Windows application control, project adapters and physical-device verification are separate milestones. This preview does not run arbitrary commands from a browser, change project saves, install apps, start services automatically, or grant AI access to native programs. No live deployment/installation is performed by the draft.

Generated status reports are local-only; do not commit them.


### Same Studio catalog on desktop and phone

Choose **Studio catalog** in the Windows Workspace (or **Registry** in existing Headquarters). Both views share the existing operator registry key, on the local-only OS origin. Import a metadata-only JSON file prepared from the approved GitHub account; no file copying, filesystem paths, account credentials, code or private inventory is included in this public repo. The Workspace previews the entries before you explicitly choose **Save local catalog**.

```json
{"repositories":[{"name":"example-repository","visibility":"private","branch":"main","url":"https://github.com/tggm803sc/example-repository"}],"privateReadiness":[]}
```

The example is fictional; real links remain subject to GitHub's account permissions. Names are unique (case-insensitive), branches validated and links restricted to the known repository owner. The public/mobile view only renders the approved public registry and existing public app links; it ignores private local storage, cannot import private metadata and never requests Windows loopback services. The proposed TGG Phone shortcut targets this same route once this OS change is published. Secure authenticated phone-to-Connect / SkyDrive access is a later device gate, not a feature claimed complete by the responsive screen.
