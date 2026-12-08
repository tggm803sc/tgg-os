# TGG Development Bridge — Shared Agent Instructions & Project Memory

All agents (ChatGPT, Cline, Codex, Kilo, FreeBuff, Google AI Studio, TGG Autopilot) MUST read this file at session start and update it with new discoveries. This is the long-term project memory that survives across sessions.

## 1. Environment (as of 2026-12-08)

| Item | Value |
|------|-------|
| OS | Windows 11 |
| Shell | PowerShell 7.7.0 |
| Node.js | v24.22.0 |
| npm | 11.19.1 |
| Python | 3.15.0 / 3.15.2 |
| .NET | 11.0.100-rc.3 |
| Java | Not installed |
| Flutter | Not installed |
| Git user | tggm803sc / trugmusicgroup@gmail.com |
| GitHub CLI | Authenticated as `tggm803sc` (active) |
| GitHub second account | trugmusicgroup-afk (not active) |

## 2. GitHub Repositories (tggm803sc)

Public (22 total, key ones):
- `tggm` — tggm website and game
- `tgg-os` — TGG OS unified front door + Snap + suite launcher
- `tggm-living-city` — TGG World Living City browser app (Vite + Three.js, GitHub Pages)
- `tru-go-getta-mixtape`
- `airflow` (fork)

Private:
- `tgg-master-registry` — TGG master registry
- `tgg-ai-studio` — TGG AI Studio
- `tgg-hub` — TGG hub
- `tgg-game-runtime` — TGG game runtime
- `tgg-archive` — consolidated TGG project archive
- `tgg-site-builder` — TGG Site Builder (Worker + registry + store, freebuff.page)
- `tgg-ai-builder-reel-lab`
- `tgg-studio` — browser video studio editor
- `tgg-maximum-power`
- `tgg-asset-vault` — TGG asset vault
- `tgg-native-gateway` — TGG native gateway
- `tgg-7lane-validator` — TGG 7-lane validator
- `tgg-unreal-bindings` — TGG Unreal bindings
- `tggm-website` — tggm website
- `tggm-universe-private` — branch `feat/tggm-universe-enhancements`
- `tggm-forge` — TGGM FORGE
- `tgg-copilot` — TGG copilot
- `TGG-Spacecode`
- `f1ee213.zip-`
- `TGGM-WEBSITE-APP-` — Android website app
- `tgg-jarvis` — JARVIS AI core (agents, workflows, protected memory, ollama/openai/offline provider chain)

## 3. Local TGG Project Folders (C:\Users\mjaco\)

| Folder | Description |
|--------|-------------|
| `TGG\` | Root — commander, relay-core, win-agent, shell, HistoryVault, DirectorQC, live, Toolkit, Use, MasterBoard |
| `TGG-MASTER\` | Master build output (12MB binary) |
| `tgg-os-core\` | TGG OS core (large files: 210MB, 39MB) |
| `TGG_Asset_Vault\` | Asset vault |
| `TGG_Native_Gateway\` | Native gateway |
| `TGG-Code-Forge-Data\` | Code forge data |
| `.tgg\` | Hidden agent data (393KB file) |
| `.tgg_master_final\` | Master final state (many dated subfolders) |
| `.tgg_control\` | Control data |
| `.tgg_remote_mesh\` / `.tgg_remote_native\` | Remote mesh/native |
| `.tgg-code-commander\` | Code commander |
| `.tgg-studio\` | Studio |
| `tggm\` | tggm local clone |
| `tggm-backup-clone-2026-11-12\` | Backup clone |
| `TGG_STARTUP_BACKUP_*` | Startup backups (10/4/2026) |
| `TGG_System_Backups\` | System backups |
| `TGG-ARCHIVE\` | Archive |

## 4. Existing Systems to Reuse (DO NOT DUPLICATE)

### TGG Desktop Commander (`C:\Users\mjaco\TGG\tgg-commander.mjs`)
Node.js desktop agent bridging Windows PC to TGG Phone relay. Captures JPEG screen frames, accepts mouse/keyboard/power commands. Supports `--server`, `--relay` (port 3006), `--tunnel`, `--code` pairing, `--approve` (prompt/auto/deny). Registry: `https://site-756b8c716666474c90e1a498c1b7fbf3.freebuff.page`

### relay-core.mjs
WebSocket relay pairing one phone controller with one studio PC host per pairing code. `requireApproval` flag controls pairing approval. Runs on port 3006.

### win-agent.ps1
Windows bridge: reads JSON requests on stdin, writes JSON responses on stdout. Commands: info, capture, input, launch, power, stats, keepawake, mac, wol, clipboard:get/set, files:list/read/begin/write. Uses .NET user32.dll for input, System.Drawing for screen capture.

### shell.ps1
Persistent PowerShell terminal over stdin/stdout with output protocol (`O:`, `E:`, `P:` prefixes).

### TGG-MasterBuild.ps1
TGG OS Master Autonomous Pipeline — compiles Express + Transformers.js to standalone exe via `pkg`.

### HistoryVault (`C:\Users\mjaco\TGG\HistoryVault\`)
23,645 files cataloged (asset catalog v1).

### DirectorQC (`C:\Users\mjaco\TGG\DirectorQC\`)
QC framework v1 — scripts exist but not executed.

### Git ignore (`C:\Users\mjaco\TGG\.gitignore`)
Ignores: node_modules, dist, build, logs, archives, large media, `.env`, secrets, HistoryVault/, live/, Use/.

## 5. Project Memory — Key Facts

- No local `.git` repositories exist under `C:\Users\mjaco\`. Local TGG work is unpublished.
- GitHub repos were last pushed 2026-12-06 to 2026-12-08 (recent activity).
- `tgg-os` and `tggm` are public and recently updated (2026-12-08).
- `tgg-commander.exe` (37MB) exists at `C:\Users\mjaco\TGG\tgg-commander.exe`.
- Bridge connects to TGG OS (`tgg-os` repo) and TGG Autopilot (`tgg-copilot` / `tgg-jarvis` repos).
- TGG World 2027 work relates to `tggm-living-city` (Vite + Three.js browser app).

## 6. Cross-Session Memory Format

When ending a session, append to this file:
- New files created or modified
- New GitHub repos discovered
- New local folders discovered
- Blocker resolutions
- Completion % changes per workstream

## 7. Bridge Workstreams (14 total)

1. Inspect Windows development environment — DONE
2. Discover all TGG project folders and repos — DONE
3. Verify GitHub auth and sync — DONE (auth active; no local git repos yet)
4. Recover and preserve unpublished development work — IN PROGRESS
5. Create shared agent instructions and project memory — THIS FILE (IN PROGRESS)
6. Build GitHub-based task assignment and reporting system — PENDING
7. Implement local build and testing capabilities — PENDING
8. Create TGG agent coordination dashboard — PENDING
9. Establish separate branches and workspaces for each AI agent — PENDING
10. Connect bridge with TGG OS and TGG Autopilot — PENDING
11. Implement restricted local task runner with approved ops, audit logs, stop switch — PENDING
12. Continue TGG World 2027 graphics, gameplay, storylines, connected-world, Android optimization — PENDING
13. Run regression tests and prepare verified PRs — PENDING
14. Create persistent Cline project rules — AGENTS.md (DONE)