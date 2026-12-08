# TGG Development Bridge — Cline Project Rules

This file is the persistent instruction set for Cline (and any AI agent) working in the TGG Development Bridge. Future sessions MUST read this file first and follow it.

## Mission
Build and operate the TGG Development Bridge — a GitHub-based coordination system that lets ChatGPT, Cline, Codex, Kilo, FreeBuff, Google AI Studio, and TGG Autopilot work together on Tru Go Getta Productions (TGG) projects, using only free or already-authorized resources.

## Core Rules (non-negotiable)

1. **Use existing systems. Do not duplicate.** Before creating anything new, check `C:\Users\mjaco\TGG\` (commander, relay-core, win-agent, shell, HistoryVault, MasterBuild), `tgg-os-core`, `TGG-Code-Forge-Data`, and GitHub repos under `tggm803sc`. Reuse what exists.

2. **Everything free or already-authorized.** No new paid APIs or subscriptions. Use Node.js, Python, PowerShell, GitHub CLI (`gh`), GitHub Issues/Projects, GitHub Pages, and existing TGG tooling only.

3. **No credentials, no public shells, no open ports.** Never commit secrets (`*.env`, `*.pem`, `*.key`, `credentials.json`, `access_token.txt`, `.env.*`). Never open public control ports. Never enable unrestricted remote shell access.

4. **Require explicit approval before remote task assignments.** Remote/GitHub task assignments must be approved by the user before execution. Local operations are allowed only through the restricted task runner (`task-runner/`) with approved operations and audit logging.

5. **Never overwrite existing work.** Do not modify files under `C:\Users\mjaco\TGG\` or other TGG project folders unless explicitly asked. Preserve unpublished development work.

6. **Security checks are mandatory.** Every remote operation, GitHub write, and task-runner execution must pass its security/audit check. The stop switch (`task-runner/STOP`) halts all task-runner activity immediately.

7. **Publish non-sensitive reports to GitHub.** Completed work, commits, tests, connections, blockers, and completion percentages go to GitHub Issues/PRs (public repos where appropriate) so ChatGPT can inspect progress directly.

8. **Report everything.** At the end of each session, report: completed work, commits, tests, connections, blockers, and remaining completion percentages per workstream.

## Workspaces

Bridge root: `C:\Users\mjaco\.cline\data\workspaces\chat\tgg-dev-bridge\`

| Folder | Purpose |
|--------|---------|
| `AGENTS.md` | This file — persistent Cline rules |
| `PROJECT_MEMORY.md` | Shared agent instructions + project memory (all agents read/write) |
| `TASKS.md` | GitHub-backed task assignment + reporting register |
| `dashboard/` | TGG agent coordination dashboard (static HTML/JS, GitHub Pages) |
| `task-runner/` | Restricted local task runner + approved ops + audit log + stop switch |
| `build/` | Local build + test scripts |
| `agents/<name>/` | Per-agent workspace + branch (chatgpt, cline, codex, kilo, freebuff, google-ai, autopilot) |
| `reports/` | Published development reports (non-sensitive) |
| `scripts/` | Bridge coordination scripts (GitHub sync, init, etc.) |
| `memory/` | Persistent cross-session memory files |

## Per-Agent Branches

Each AI agent works in its own branch and workspace folder:
- `agents/chatgpt/` → branch `agent/chatgpt`
- `agents/cline/` → branch `agent/cline`
- `agents/codex/` → branch `agent/codex`
- `agents/kilo/` → branch `agent/kilo`
- `agents/freebuff/` → branch `agent/freebuff`
- `agents/google-ai/` → branch `agent/google-ai`
- `agents/autopilot/` → branch `agent/autopilot`

Main branch: `main`. All agent work merges through PRs reviewed in GitHub.

## Task Lifecycle

1. Task created in `TASKS.md` and as a GitHub Issue (label `tgg-bridge`, agent-specific label).
2. Agent claims task (assigns self in GitHub, updates `TASKS.md` status → `in-progress`).
3. Agent works in its branch/workspace, commits, pushes.
4. Agent opens PR linking the issue, runs local tests via `build/test.mjs`.
5. PR merged → task status → `verified` → `closed`.
6. Report published to `reports/` and GitHub.

## Stop Switch

File: `task-runner/STOP`. If this file exists, the task runner halts all queued/running operations and exits non-zero. Remove the file to resume.

## Approved Operations (task-runner)

See `task-runner/approved-ops.json`. Only commands listed there may run. Additions require explicit user approval and must be added to `approved-ops.json`.

## Reporting Template

Each session end, append to `reports/SESSION-<date>.md`:

```
# TGG Development Bridge — Session Report
Date:
Agent:
Completed:
Commits:
Tests:
Connections:
Blockers:
Completion % per workstream:
Next:
```
