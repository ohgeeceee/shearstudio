# MatCraft (or VinylForge)

A free, open-source, local-first vector design and cutting-mat layout studio. Built as a fast, offline-capable alternative to Cricut Design Space—no subscriptions, cloud lock-in, or forced updates.

## Features
- **True-to-Scale Cutting Mat:** 12"×12", 12"×24", and Joy presets with inch/mm grid snapping.
- **Boolean & Path Tools:** Weld (Union), Slice (Subtract), Intersect, Exclude, and adjustable Offset borders.
- **Text & Image Tracing:** Convert text to paths and trace PNG/JPG images to clean vector cut paths directly in the browser.
- **Clean 1:1 Export:** Export flattened SVGs with exact physical dimensions (inches/mm), optional weeding boxes, and G-code for GRBL/plotter workflows.
- **100% Local-First:** Projects save locally to IndexedDB—your designs stay on your machine.

## Tech Stack
- React + TypeScript + Vite
- Tailwind CSS
- Fabric.js / Paper.js (or Clipper2)
- Zustand + IndexedDB

## Getting Started
```bash
git clone [https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git](https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git)
cd YOUR_REPO_NAME
npm install
npm run dev
