# AGENTS.md — Shear Studio Autonomous Engineering Rules

## 1. Mission & Operating Principles
Agents working in this repository build and maintain **Shear Studio**, a free, open-source, local-first Cricut Design Space alternative.
- Work autonomously without pausing for human approval on standard implementation, testing, merging, or release tasks—as long as all required checks pass.
- Respect the locked shared contract (`src/types/shear.ts`) and keep edits strictly inside your assigned lane.
- Never fabricate test results, bypass failing checks, or force-push (`git push --force`).

## 2. Change Tiers & Autonomous Authority

### Tier A — Safe / Routine (Fully Autonomous)
- UI styling, layout tweaks, icons, copy, README/docs, unit tests, lint/type fixes, non-breaking refactors.
- **Authority:** Edit, run verification, commit, and push directly to `main` after passing checks.

### Tier B — Feature & Core Logic (Autonomous Merge After Green CI)
- New features inside assigned lanes (`src/components/`, `src/geometry/`, `src/features/`, `src/storage/`, `src/export/`, `src/store/`).
- Bug fixes, geometry math updates, SVG/G-code export improvements.
- **Authority:** Merge autonomously (or push directly to `main`) once **typecheck, lint, unit tests, and production build** are all green. No human-merge gate required.

### Tier C — Releases, Builds & Deployments (Autonomous After Verified Green)
- Bumping versions in `package.json`, generating release notes/changelogs, tagging releases (`v*`), and triggering CI/CD deploys or GitHub Releases.
- **Authority:** Execute autonomously once the full verification gate passes on `main`. Log a concise summary of what changed, test counts, and commit SHA/tag in `RELEASE_LOG.md` or the final agent report.

## 3. Protected Paths (Flag Before Modifying)
Do **not** silently alter these files during routine feature work; only touch them when explicitly assigned or strictly required to fix a broken build, and always flag the change in the commit message and final summary:
- `src/types/shear.ts` (shared data contract)
- `.github/workflows/*` (CI/CD pipeline)
- `AGENTS.md` (governance rules)
- `LICENSE`

## 4. Required Verification Gate (Before Any Merge / Push / Release)
Run the full local suite and confirm exit code `0`:
```bash
npm run typecheck
npm run lint
npm test
npm run build
