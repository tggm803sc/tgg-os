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


## TGG OS Windows Setup / launcher (private install review)

The **TGG-OS-Setup.exe** review build contains the existing compiled TGG OS Workspace, not a new assistant or a duplicate Connect service. It needs no Node/Go installation at runtime. On Windows 10/11 x64:

1. Verify the exact candidate SHA-256 against its build receipt; keep the downloaded installer for uninstall. This review executable is unsigned, not a signed production release. Do not disable Windows security to run it.
2. Open the installer; confirm installation for your Windows user. It installs only `%LOCALAPPDATA%\TGG\OSLauncher\TGG-OS.exe`, a local hash receipt, and its own Start Menu shortcuts.
3. Opt into **Open TGG OS when signing in** if desired. This is per-user Windows sign-in, not a boot-time background system service. No administrator permissions or global settings.
4. Launch **TGG OS Workspace** from the Start Menu. If the known existing TGG OS is already responding on `127.0.0.1:3002`, the launcher reuses it rather than stopping/updating it. An older running OS build may not yet have the Workspace screen; leave it untouched until its separate review/upgrade is approved. If port 3002 is empty, the launcher serves its embedded build on **127.0.0.1 only**. If an unrecognized app occupies it, the launcher refuses to replace it.

The launcher starts only the OS front door. It never installs, starts, unlocks or obtains authentication from Connect, SkyDrive, Ollama, Astro, Blender, Unreal, or any private service. It does not grant desktop control; normal scoped Connect approvals remain required.

### Start, disable, uninstall

Open **TGG OS Startup Settings** from the Start Menu to explicitly enable, disable or leave the sign-in shortcut unchanged. The downloaded setup can also be used from a local PowerShell terminal:

```powershell
# Explicit optional installation, without opening a browser
.\TGG-OS-Setup.exe --install --startup off
# Or: --install --startup on (explicit opt-in)
.\TGG-OS-Setup.exe --enable-startup
.\TGG-OS-Setup.exe --disable-startup
.\TGG-OS-Setup.exe --status
# Prepare/reuse only the local OS preview without opening the browser
.\TGG-OS-Setup.exe --prepare
# Stop only this launcher's owned embedded preview, not an existing Vite server
.\TGG-OS-Setup.exe --stop
# Use the downloaded installer, not its installed copy:
.\TGG-OS-Setup.exe --uninstall
```

Uninstall removes only the hash-verified launcher and its owned Start Menu/startup shortcuts. It keeps unrelated files (even files in the launcher directory), project repositories, game saves, SkyDrive storage and browser data. A changed or unrelated executable/link is refused rather than overwritten. Close/retry if Windows still has the installed EXE locked. The original setup detects an installed launcher and allows opening it or explicitly uninstalling it before an upgrade.

For development, `npm ci` plus a locally installed Go 1.24+ compiler and `npm run windows:launcher` creates `artifacts/windows-launcher/TGG-OS-Setup.exe`, `SHA256SUMS`, and an exact source build receipt. It embeds the tracked Vite output with local system-font fallback and no new network server except its loopback static preview. The Windows CI smoke exercises real per-user install and shortcut creation/removal in a disposable runner; it is not a physical PC installation or actual login/desktop control result. The owner must install/review on The-Studio separately.


### Optional hand-off of an explicitly selected GitHub metadata catalog

Use the reviewed native launcher with a catalog JSON you explicitly selected on this development machine. This reads only that one local regular JSON file, not a filesystem or browser profile, and never contacts GitHub or uploads files:

```powershell
.\TGG-OS-Setup.exe --import-catalog "$env:USERPROFILE\Downloads\TGG_Private_Project_Catalog.json"
```

The launcher validates and canonicalizes the metadata-only operator registry, starts/reuses the recognized OS, and opens a one-use temporary loopback handoff. It carries only a random short-lived token in the browser fragment, **not** repository metadata or paths. The local OS at port 3002 clears the fragment, validates again with the existing operator registry schema, and saves only if its local roster is empty. An identical roster is unchanged. A different or malformed existing roster is held untouched; review/replace through the existing catalog picker and explicit Save, rather than silently overwriting. The handoff returns only status/count, expires in 60 seconds, accepts only the exact local OS origin, has no persistent service or filesystem API, and never sends credentials. An older already-running OS that does not yet support the handoff is left running; timeout indicates no confirmed import. No phone or remote origin can import via this local handoff.

### Manual local service readiness

The embedded Windows launcher adds **Refresh local service status** to the existing Tools view. It checks only fixed loopback identity boundaries, after an explicit click: Connect health (10050), opt-in SkyDrive shell (10052), and the existing local Work Desk authentication denial (42072). It never reads Work Desk HTML (which contains a per-launch capability), sends a token, queries Ollama models, probes arbitrary URLs, starts services or grants access. A recognized authentication boundary or shell is not proof of authentication, a file unlock, local inference or AI control. Results are in-memory, expire in five minutes and are unavailable on public/remote origins. Existing manual Windows report import remains supported and the private project catalog is unchanged. Open local Work Desk opens its existing fixed browser route; the service may have stopped after its existing idle limit. No service starts automatically. Use the existing application launcher if necessary.

### Local apps and archive catalog (private Windows review)

The Windows Workspace now includes a separate **Apps & archives** tab. Import a
local operator-approved metadata-only JSON file, inspect its count and rows,
then explicitly save to the local browser. The existing GitHub repository
roster and actual project/archive files are unchanged. The closed
`tgg.local-app-library.v1` schema supports up to 1,600 records and 1 MiB;
search, filter, and 25-row pages keep large catalogs readable. Archive and
project records cannot launch anything; imported readiness is historical
operator metadata, not proof that the program is presently running.
No URLs, executable paths, commands, raw private Library IDs, or credentials
are accepted. A public or remote workspace does not read the local copy.

Two fixed app IDs are recognized only for unique verified app rows:
`studio-play-desk` gives the owner the exact existing Windows Start Menu
shortcut name (no executable/path is run), and `video-studio` gives the fixed
127.0.0.1:42173 link only after the existing native launcher's explicit manual
health probe confirms the expected app and mode. An older launcher has no
Video Studio result, so the button stays held. No automatic service starts,
new bridge, arbitrary native execution, credentials, network exposure, or
actions on real project files are introduced.


The fixed native-chatgpt app ID can additionally open the existing native
TGG ChatGPT V1.8.3 local app at 127.0.0.1:8767 only after an explicit
status check verifies the expected signature, version and local-only mode.
Health fields such as storage are intentionally ignored, not returned,
displayed or persisted. This is only the app identity, not proof of local
model access, provider selection, AI authority, or desktop control. No app
launch executable, startup modification, profile changes or service
installation is involved. Older 3/4-service reports still work with no
native ChatGPT proof and the link stays held.
