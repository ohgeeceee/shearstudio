# Shear Studio — Release & Milestone Log

This document records autonomous engineering milestones, verification results, test counts, and release hygiene in accordance with [`AGENTS.md`](./AGENTS.md) Tier C release rules.

---

## [Unreleased / Current] — Studio Polish, Expanded Test Suite & Comprehensive Docs

- **Date:** 2027-01-01
- **Tier:** Tier A (Docs, Unit Tests, Polish)
- **Status:** Verified Green on CI
- **Changes:**
  - **Component Unit Tests:** Added `src/components/CuttingMat.test.tsx` testing mat presets, ruler tick generation, grid visibility, object rendering, selection handles, and empty mat guidance.
  - **Text-to-Path Unit Tests:** Added `src/features/trace/textToPath.test.ts` testing input validation, empty string errors, and canvas 2D vector conversion.
  - **Export Modal Unit Tests:** Added `src/export/ExportModal.test.tsx` testing modal tabs (SVG and G-code), options controls (weeding box), and preview generation.
  - **Projects Modal Unit Tests:** Added `src/storage/ProjectsModal.test.tsx` testing project library UI, active project details, and new project initialization.
  - **Documentation:** Completely overhauled `README.md` to document the full studio suite, canonical 96 DPI coordinate system, keyboard shortcuts reference table, tech stack, and verification commands.
  - **Release Log:** Established `RELEASE_LOG.md` tracking repository milestones and test counts.
- **Test File Count:** 20 test files (+4 added in this increment)
- **Protected Paths Altered:** None (`src/types/shear.ts`, `.github/workflows/*`, `AGENTS.md`, and `LICENSE` remained untouched).

---

## [v0.1.0-bootstrap] — CI & Lockfile Stabilization

- **Date:** 2026-12-31
- **Commit:** `4cffd9f` (PR #6 / Merge commit `20ac7cf`)
- **Tier:** Tier B / Infrastructure Fix
- **Status:** Verified Green (Node.js CI + CI)
- **Changes:**
  - Added reproducible `package-lock.json` for deterministic `npm ci` and runner caching.
  - Resolved `vite.config.ts` TypeScript type definition (TS2769) for Vitest inline config.
  - [Flagged Protected Path] Updated `.github/workflows/node.js.yml` runner matrix to `[20.x, 22.x]` to align with `package.json` engines (`>=20.0.0`).
- **Test File Count:** 16 test files (80 passing tests)

---

## [v0.1.0-studio] — Photoshop-Style Studio Suite (Phases 1–5)

- **Date:** 2026-12-31
- **Commit:** `79db96c` & `2f05a59` (PR #5)
- **Tier:** Tier B (Core Feature Suite)
- **Status:** Verified Green
- **Changes:**
  - **Phase 1 (Cutting Mat):** True-to-scale cutting mat with 12"×12", 12"×24", and Joy 4.5"×12" presets, grid snapping, hand pan, zoom (25%–400%), smart alignment guides, and selection/transform handles.
  - **Phase 2 (Geometry & Booleans):** Paper.js boolean ops (Weld, Slice, Intersect, Exclude), offset border generation with round/miter/bevel joins, and horizontal/vertical distribution.
  - **Phase 3 (Text & Tracing):** Convert-to-path for system fonts and `imagetracerjs` raster-to-vector cut path tracing.
  - **Phase 4 (Storage & Backups):** 100% local-first IndexedDB project library (`idb`), debounced auto-save, and `.shear.json` file export/import.
  - **Phase 5 (Export Engine):** 1:1 physical scale SVG export with optional weeding boxes and GRBL/plotter G-code export.

---

## [v0.1.0-geometry] — Core Geometry Engine

- **Date:** 2026-12-30
- **Commit:** `6bfb4ab` (PR #3)
- **Tier:** Tier B
- **Status:** Verified Green
- **Changes:**
  - Canonical unit conversion math (`units.ts`) at 96 DPI (`in`, `mm`, `px`).
  - Bounding box calculations and intersection checks (`bounds.ts`).
  - Align and distribute algorithms (`align.ts`).
  - Primitive shape generators (`shapes.ts`).
