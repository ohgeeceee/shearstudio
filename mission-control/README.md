# Shear Mission Control

A local control plane for **Shear Studio**: one dashboard for the Hermes kanban board, worker
profiles and run logs, the verification gate, merge candidates, and release metadata. It is a
read-mostly observer with explicit, confirmed actions — it does not tag, publish, or force-push.

- Repo: `C:\Users\USER\Documents\GitHub\shearstudio` (the app repo; this folder is its `mission-control/` tool)
- Board: `shearstudio` (project `shear-studio`)
- Default URL: <http://127.0.0.1:4310>
- Bind: `127.0.0.1` only. There is no authentication; do not expose this port to a network.

## Start

Requirements: Node 22.5+ (uses built-in `node:sqlite`) and the `hermes` CLI. In this
environment the CLI is at
`C:\Users\USER\AppData\Local\hermes\hermes-agent\.hermes\bin\hermes.exe`; the pane finds it
automatically or via `HERMES_EXE`.

Windows:

```bat
cd mission-control
start.cmd
```

Or, from any shell:

```bash
cd mission-control
node server.mjs
# or
npm start
```

Open <http://127.0.0.1:4310>. Use `MC_PORT=4311` / `MC_HOST=127.0.0.1` if the port is busy.

First-run checklist:

1. **Install dependencies** in the Verify tab (runs `npm install` in the app root). The app has
   no `node_modules` yet.
2. **Run gate** to record a baseline. The gate stops at the dependency check until
   `node_modules/.bin/vite` exists.
3. If the board shows `402` / `rate_limited` / `crashed` workers, the worker runtime is hitting
   billing or quota limits. Sign in to Nous or add credits, then **Reclaim** and **Dispatch**.
   The pane reports the error; it cannot add credits.

## What the tabs do

**Overview** — repo/head/change counts, status counts, live alerts, recent tasks, the latest
verification run, and the merge queue. The mission modal creates a kanban task with a lane, tier,
priority, assignee, branch, and markdown brief. Creating a task does not create a worktree or
dispatch a worker; dispatch does that.

**Board** — one card per task with status, tier, lane, assignee, age, latest run, and issue.
Opening a task shows its workspace/branch, comments, events, runs, worker log, and actions:
reclaim, promote, request review, comment. Logs are read from the per-task log file and refresh
while a task is running.

**Agents** — kanban assignees, task counts, active tasks, the latest run per profile, and the
most recent worker runs across the board, including failures that need a human.

**Verify** — install dependencies and run the gate. The gate runs, in order: dependencies,
typecheck, lint, `test:run` (CI-compatible, not the watch-mode `test`), and build. Each check
writes a log and exit code under `runtime/runs/<run>/checks/`. Runs are serialized by a lock;
stale locks are recoverable. The pane never edits source or skips a failing check.

**Review** — the main workspace status (branch, head, ahead/behind, changed/untracked files,
protected paths, tier), the changed-file table with diffs, and merge candidates (`done`/`review`
tasks with commits not on main). **Merge & test** requires a clean `main`, a non-protected
candidate, and an explicit confirmation; it merges locally and starts a verify run. It never
force-pushes. Protected paths (`src/types/shear.ts`, `AGENTS.md`, `LICENSE`,
`.github/workflows/*`) block merging until those files are removed from the branch or explicitly
assigned. **Revert** creates a new revert commit for a prior merge; **Push** is a separate
explicit action that pushes `main` to the remote (no force).

**Release** — current/target version, latest tag, commits since the tag, suggested bump,
changelog draft, guardrails (clean tree, green gate, no protected changes, free tag), and the
manual commands. The pane generates the draft and commands only; it does not tag, push, or create
a GitHub Release.

## Governance mapping

The pane reads the repo rules in `AGENTS.md`:

- Tier A (docs/tests/config-safe) vs Tier B (feature/core) vs Tier C (version bumps) vs
  `REVIEW` (protected paths).
- Protected paths are flagged in Review and block candidate merges at the API as well as the UI.
- The verification gate must be green before a merge/push/release is treated as ready.
- The pane never fabricates results: check statuses and exit codes come from the real commands,
  and worker issues come from real run metadata/logs.
- Agent missions remain commit-to-branch-only by default. Merge/revert/push are explicit local
  actions, and the pane does not push or merge to main on its own.

## How it works

```
browser (vanilla JS/CSS)  ->  server.mjs (127.0.0.1:4310)
                               |
                               +-- lib/kanbanDb.mjs   read kanban SQLite (node:sqlite)
                               +-- lib/kanban.mjs     `hermes kanban` CLI for writes
                               +-- lib/repo.mjs        git status/diff/merge/revert/push
                               +-- lib/verify.mjs      lock, checks, logs, run JSON
                               +-- lib/release.mjs     version/tag/changelog metadata
                               +-- public/             static UI
```

Reads are intentionally direct from the board SQLite DB because the Hermes CLI takes ~2.8s per
invocation, which is too slow for live polling. Writes go through the CLI so claim/lease
semantics remain authoritative. If the kanban schema changes, update `lib/kanbanDb.mjs`.

Board data is cached for 2 seconds; the Overview uses a lighter path, while Board/Agents read full
task detail. Runtime files live in `mission-control/runtime/` (logs, locks, run JSONs) and are
ignored by the repo's change detection and by this folder's `.gitignore`.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `MC_PORT` | `4310` | HTTP port |
| `MC_HOST` | `127.0.0.1` | Bind address (keep local) |
| `MC_ROOT` | `mission-control/` | Pane root |
| `MC_REPO` | parent of `mission-control/` | App/git repo root |
| `MC_BOARD` | `shearstudio` | Kanban board slug |
| `MC_PROJECT` | `shear-studio` | Hermes project slug |
| `MC_KANBAN_DB` | auto-detected | Override the board SQLite path |
| `HERMES_EXE` | auto-detected | Path to the `hermes` executable |

## Troubleshooting

- **Every worker is `rate_limited` / `crashed` with HTTP 402.** The worker runtime has no credits
  or no Nous login. Fix the account/login, then reclaim the task and dispatch. The pane will not
  invent a pass.
- **`Dependencies not installed`.** Click **Install dependencies**, then **Run gate**.
- **Port already in use.** Stop the old pane or set `MC_PORT=4311`.
- **`node:sqlite` is unavailable.** Upgrade Node to 22.5+ (22.5 introduced it; newer LTS is
  recommended). The pane has no npm dependencies.
- **Board not found.** Check `MC_BOARD` and the DB path; set `MC_KANBAN_DB` if your Hermes data
  directory differs. `hermes kanban --board shearstudio list --json` should show the tasks.
- **Changes you do not expect in Review.** `.worktrees/`, `node_modules/`, `dist/`, and
  `mission-control/runtime/` are ignored for status. The app's own dirty files are shown
  honestly; commit or stash them before merging.
- **Server still running old code.** Restart the process (`Ctrl+C`, then start again); the server
  does not hot-reload.

## Files

```
mission-control/
  server.mjs             HTTP API + static UI
  lib/util.mjs           paths, tiers, protected paths, ignored prefixes
  lib/kanban.mjs         Hermes CLI wrapper (writes) and read exports
  lib/kanbanDb.mjs       direct SQLite reads (tasks, runs, comments, events, logs)
  lib/repo.mjs           git status/diff/merge/revert/push
  lib/verify.mjs         install + gate runner, lock, per-check logs
  lib/release.mjs        version/tag/changelog metadata
  public/                index.html, styles.css, app.js (no build step)
  runtime/               logs, locks, run JSONs (generated; gitignored)
  package.json, start.cmd, .gitignore
```

## Development notes

- No build step or npm dependencies for the pane. Syntax-check with:
  `for %f in (server.mjs lib\*.mjs public\app.js) do node --check %f` (cmd) or `node --check` per file.
- Restart the server after changing server/lib code; static UI changes are served fresh.
- There is no pane test suite yet. Smoke-test the tabs, a real gate run, a merge candidate, and
  the release draft after meaningful changes.
- The pane is a local operator tool. It does not implement authentication, multi-user permissions,
  or GitHub API integration; it uses local git and the Hermes CLI.