# Shear Studio

A free, open-source, local-first vector design and cutting-mat layout studio. Built as a fast, offline-capable alternative to Cricut Design Space—no subscriptions, cloud lock-in, forced updates, or telemetry.

---

## Key Features

### 1. True-to-Scale Interactive Cutting Mat (`src/components/`)
- **Mat Presets:** Standard 12"×12", Long 12"×24", and Joy 4.5"×12" mat sizes.
- **Physical Scale Accuracy:** Strictly canonical 96 DPI internal inches (`SHEAR_DPI = 96`, `MM_PER_INCH = 25.4`).
- **Unit Toggle:** Instant switching between inches (`in`) and millimeters (`mm`) with unit-aware dynamic rulers and status bar dimensions.
- **Precision Canvas:** Zoom (25%–400%), hand pan, customizable grid, snap-to-grid (`gridStepIn`), and dynamic smart alignment guides.
- **Object Manipulation:** Single and multi-selection marquee, corner resize handles with aspect ratio locking (`Shift`), 360° rotation handle with 15° snap increments (`Shift`), and live coordinate HUD readouts.
- **Primitives:** One-click rectangle, rounded rectangle, circle, 5-point star, and hexagon polygon tools.

### 2. Core Geometry & Boolean Operations (`src/geometry/`)
- **Paper.js Vector Math:**
  - **Weld (Union):** Merge overlapping paths into a single unified outline.
  - **Slice (Subtract):** Cut overlapping shapes out of underlying geometry.
  - **Intersect:** Retain only overlapping intersection regions.
  - **Exclude (XOR):** Punch out mutual intersections while preserving unique outer geometry.
- **Contour Offset:** Create outward sticker borders or inward insets with `round`, `miter`, or `bevel` joins.
- **Alignment & Distribution:** Align left, center-h, right, top, center-v, bottom, center-on-mat, and distribute evenly along horizontal or vertical axes.
- **Horizontal & Vertical Flip:** Scale reflection without distorting path orientation.

### 3. Text-to-Path & Raster Vectorization (`src/features/`)
- **Editable Text:** Rich typography with font family, size in inches, line height, letter spacing, and alignment (`left`, `center`, `right`).
- **Convert-to-Path (`textToPath.ts`):** Rasterizes text via native canvas font rendering and traces it into clean vector cut paths for booleans, welding, and plotting.
- **Raster Image Tracing (`traceImage.ts`):** Drop PNG/JPG images to trace outlines using `imagetracerjs` with customizable threshold, despeckle filter, smoothing curves, and color invert.
- **Free SVG Library & Import (`src/features/svg-import/`):** Built-in catalog of cut-ready badges, borders, stars, and banners, plus direct SVG markup pasting and public URL fetching.

### 4. Local-First Storage & 1:1 Clean Export (`src/storage/`, `src/export/`)
- **100% Local-First Persistence:** Complete project library stored client-side in IndexedDB (`idb`) with automatic debounced background saving.
- **Portable Backups:** One-click `.shear.json` file export and import for lossless project transfer and offline backup.
- **1:1 Clean SVG Export:** Exact physical dimensions in inches or millimeters, optional weeding border with custom padding, and grouping by operation (`cut`, `draw`, `score`) or layer color.
- **GRBL / Plotter G-code Export:** Direct G-code generation with configurable feed rates, travel rates, pen/blade engage (`M3 S90` / `G1 Z0`) and lift commands (`M5` / `G0 Z5`), and bottom-left origin mapping.

### 5. Studio Inspector & Layers Panel
- **Layers Management:** Live layer stack with drag/button reordering (`up`, `down`, `front`, `back`), visibility toggle, lock toggle, and active selection sync.
- **Operation Types:** Assign layers to `Cut`, `Draw`, or `Score` operations with visual canvas styling (solid, stroke, dashed).
- **Color Swatches:** Fast hex palette picker for vinyl color separation.
- **Undo / Redo:** Full temporal history powered by `zundo` with 50-step undo/redo buffer.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl + Z` / `Cmd + Z` | Undo |
| `Ctrl + Shift + Z` / `Ctrl + Y` | Redo |
| `Ctrl + D` / `Cmd + D` | Duplicate selected objects |
| `Ctrl + A` / `Cmd + A` | Select all unlocked objects |
| `Escape` | Clear selection |
| `Delete` / `Backspace` | Remove selected unlocked objects |
| `Arrow Keys` | Nudge selected objects (fine step) |
| `Shift + Arrow Keys` | Nudge selected objects by grid step |
| `Space + Drag` | Pan cutting mat canvas |
| `Ctrl + Mouse Wheel` | Zoom in / out (25%–400%) |
| `Shift + Click` | Multi-select / toggle object selection |
| `Shift + Corner Drag` | Constrain aspect ratio while resizing |
| `Shift + Rotate Drag` | Snap rotation to 15° increments |
| `Alt + Drag` | Temporarily bypass smart alignment guides & grid snap |

---

## Tech Stack

- **Framework:** React 18 + TypeScript 5.7 + Vite 6
- **Styling:** Tailwind CSS 3.4
- **Vector Engines:** Paper.js (`paper`), OpenType.js (`opentype.js`), ImageTracerJS (`imagetracerjs`)
- **State & History:** Zustand 5 + Zundo 2.3
- **Client Storage:** IndexedDB via `idb` 8.0
- **Testing & Quality:** Vitest 2.1 + ESLint 9 + TypeScript `tsc`

---

## Getting Started

### Prerequisites
- Node.js >= 20.0.0
- npm >= 9.0.0

### Installation
```bash
git clone https://github.com/ohgeeceee/shearstudio.git
cd shearstudio
npm install
npm run dev
```

### Verification Suite
To run the full verification gate locally:
```bash
npm run verify
# or individually:
npm run typecheck
npm run lint
npm run test:run
npm run build
```

---

## Governance & Architecture Rules

This repository follows the autonomous engineering guidelines defined in [`AGENTS.md`](./AGENTS.md):
- **Protected Paths:** `src/types/shear.ts`, `.github/workflows/*`, `AGENTS.md`, `LICENSE`. These files are locked shared contracts and must not be altered during routine feature work without explicit flags.
- **Verification Gate:** All contributions must pass `typecheck`, `lint`, `test:run`, and `build` with zero warnings and exit code 0 before merging to `main`.
- **License Note:** The repository root contains `LICENSE` (GNU General Public License v3.0). Note that `package.json` currently specifies `"license": "MIT"`; see project governance rules regarding resolution of this metadata mismatch.
