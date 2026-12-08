# TGG Development Bridge — GitHub Task Assignment & Reporting System

This file is the local task register. It mirrors GitHub Issues (labels: `tgg-bridge`, agent-specific). All agents read and update it.

## How tasks flow

1. **Create** — Add a task here AND create a matching GitHub Issue via `gh issue create` (label `tgg-bridge`, plus agent label like `agent/cline`).
2. **Claim** — Agent sets `status: in-progress` here and assigns the issue to themselves in GitHub.
3. **Work** — Agent works in their branch (`agents/<name>/`, branch `agent/<name>`), commits, pushes.
4. **Verify** — Agent runs `build/test.mjs`, opens a PR linking the issue.
5. **Close** — PR merged → status `verified` → `closed`. Report published to `reports/` and GitHub.

## Task fields

| Field | Description |
|-------|-------------|
| ID | `TGGB-####` (sequential) |
| Title | Short description |
| Workstream | 1–14 (from AGENTS.md) |
| Agent | chatgpt / cline / codex / kilo / freebuff / google-ai / autopilot |
| Branch | `agent/<name>` |
| Status | open / in-progress / review / verified / closed / blocked |
| GitHub Issue | Issue URL or number |
| PR | PR URL or number |
| Completion % | 0–100 |
| Blocker | Any blocker, or "none" |

## Current task register

| ID | Title | Workstream | Agent | Status | GitHub Issue | PR | % | Blocker |
|----|-------|------------|-------|--------|--------------|----|---|---------|
| TGGB-0001 | Inspect Windows dev environment | 1 | cline | closed | — | — | 100 | none |
| TGGB-0002 | Discover TGG project folders and repos | 2 | cline | closed | — | — | 100 | none |
| TGGB-0003 | Verify GitHub auth and sync | 3 | cline | closed | — | — | 100 | none |
| TGGB-0004 | Recover and preserve unpublished dev work | 4 | cline | in-progress | — | — | 30 | none |
| TGGB-0005 | Create shared agent instructions and project memory | 5 | cline | in-progress | — | — | 70 | none |
| TGGB-0006 | Build GitHub-based task assignment and reporting system | 6 | cline | in-progress | — | — | 40 | none |
| TGGB-0007 | Implement local build and testing capabilities | 7 | cline | open | — | — | 0 | none |
| TGGB-0008 | Create TGG agent coordination dashboard | 8 | cline | open | — | — | 0 | none |
| TGGB-0009 | Establish separate branches and workspaces for each AI agent | 9 | cline | open | — | — | 0 | none |
| TGGB-0010 | Connect bridge with TGG OS and TGG Autopilot | 10 | cline | open | — | — | 0 | none |
| TGGB-0011 | Implement restricted local task runner with audit log and stop switch | 11 | cline | open | — | — | 0 | none |
| TGGB-0012 | Continue TGG World 2027 graphics/gameplay/storylines/connected-world/Android | 12 | cline | open | — | — | 0 | none |
| TGGB-0013 | Run regression tests and prepare verified PRs | 13 | cline | open | — | — | 0 | none |
| TGGB-0014 | Create persistent Cline project rules | 14 | cline | closed | — | — | 100 | none |

## How to add a task (example)

```powershell
# Create GitHub issue
gh issue create --repo tggm803sc/tgg-dev-bridge --title "TGG Bridge: task title" --body "Workstream N — ..." --label "tgg-bridge,agent/cline"

# Then add a row to this table with the issue number
```

## Reporting

After completing a task, append a session report to `reports/SESSION-<YYYY-MM-DD>.md`:

```
# TGG Development Bridge — Session Report
Date: 2026-12-08
Agent: cline
Completed: TGGB-0001, TGGB-0002, TGGB-0003
Commits: <list>
Tests: <results>
Connections: <list>
Blockers: <list>
Completion % per workstream: <list>
Next: <next tasks>
```

## Rules

- Never assign a remote task without explicit user approval.
- Local task-runner operations only through `task-runner/` with approved ops.
- Stop switch: `task-runner/STOP` halts all task-runner activity.
- Publish non-sensitive reports to GitHub so ChatGPT can inspect progress.
