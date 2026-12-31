# Shear Studio

A free, open-source, local-first vector design and cutting-mat layout studio. Built as a fast, offline-capable alternative to Cricut Design Space—no subscriptions, cloud lock-in, or forced updates.

## Features & Roadmap
- **True-to-Scale Cutting Mat *(in progress)*:** 12"×12", 12"×24", and Joy 4.5"×12" mat presets with inch/mm unit toggle, undo/redo history, and core geometry helpers (`src/geometry/`).
- **Boolean & Path Tools *(planned)*:** Weld (Union), Slice (Subtract), Intersect, Exclude, and adjustable Offset borders.
- **Text & Image Tracing *(planned)*:** Convert text to paths and trace PNG/JPG images to clean vector cut paths directly in the browser.
- **Clean 1:1 Export *(planned)*:** Export flattened SVGs with exact physical dimensions (inches/mm), optional weeding boxes, and G-code for GRBL/plotter workflows.
- **100% Local-First *(planned)*:** Local project persistence via IndexedDB (`idb`)—your designs stay on your machine.

## Tech Stack
- React 18 + TypeScript + Vite 6
- Tailwind CSS
- Paper.js (`paper`), OpenType.js (`opentype.js`), ImageTracerJS (`imagetracerjs`)
- Zustand + zundo + IndexedDB (`idb`)
- Vitest + ESLint

## Getting Started
```bash
git clone https://github.com/ohgeeceee/shearstudio/
cd shearstudio
npm install
npm run dev
```
