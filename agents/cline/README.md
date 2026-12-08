# Cline Agent Workspace — TGG Development Bridge

This is Cline's dedicated workspace within the TGG Development Bridge.

## Branch
- Branch: `agent/cline`
- Workspace: `agents/cline/`

## Responsibilities
- Bridge orchestration and coordination
- Task runner, build, and test infrastructure
- GitHub task assignment and reporting
- Dashboard maintenance

## How to work
1. Read `../AGENTS.md` and `../PROJECT_MEMORY.md` at session start.
2. Pick a task from `../TASKS.md` (status `open`).
3. Set status to `in-progress`, create a GitHub Issue (label `tgg-bridge,agent/cline`).
4. Work in this folder, commit, push to `agent/cline` branch.
5. Open a PR linking the issue. Run `build/test.mjs` before merging.
6. On merge, set status to `verified`/`closed`, publish a session report to `../reports/`.

## Rules
- Never overwrite work under `C:\Users\mjaco\TGG\` without explicit request.
- Use only free/already-authorized resources.
- Stop switch: `../task-runner/STOP` halts all runner activity.
- No credentials, no public ports, no remote shell.
