import React, { useEffect, useState } from 'react';
import {
  Scissors,
  Undo2,
  Redo2,
  Sun,
  Moon,
  Square,
  RectangleHorizontal,
  Circle,
  Star,
  Hexagon,
  Type,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Globe,
  Grid3X3,
  Magnet,
  ScanLine,
  Download,
  FolderOpen,
} from 'lucide-react';
import {
  useShearStore,
  undoShear,
  redoShear,
} from './store/useShearStore';
import {
  MAT_PRESETS,
  type MatPreset,
  type Unit,
  type ThemeMode,
} from './types/shear';
import {
  convertUnit,
  createShapeObject,
  createTextObject,
  formatDimension,
  type BasicShapeKind,
} from './geometry';
import { CuttingMat } from './components/CuttingMat';
import { StudioInspector } from './components/StudioInspector';
import { ImportSvgModal } from './features/svg-import';
import { TraceImageModal } from './features/trace';
import { ExportModal } from './export';
import {
  isIndexedDbAvailable,
  ProjectsModal,
  saveProject,
} from './storage';

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.1;

const clampZoom = (zoom: number): number =>
  Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 100) / 100));

const formatMatDimension = (valueIn: number, unit: Unit): string => {
  const converted = convertUnit(valueIn, 'in', unit);
  return unit === 'mm'
    ? formatDimension(converted, 'mm', 1)
    : formatDimension(converted, 'in', Number.isInteger(converted) ? 0 : 1);
};

export const App: React.FC = () => {
  const project = useShearStore((state) => state.project);
  const theme = useShearStore((state) => state.theme);
  const viewport = useShearStore((state) => state.viewport);
  const selectedIds = useShearStore((state) => state.selectedIds);
  const setProjectName = useShearStore((state) => state.setProjectName);
  const setMatPreset = useShearStore((state) => state.setMatPreset);
  const setUnit = useShearStore((state) => state.setUnit);
  const setTheme = useShearStore((state) => state.setTheme);
  const setViewport = useShearStore((state) => state.setViewport);
  const addObject = useShearStore((state) => state.addObject);

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isTraceOpen, setIsTraceOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isProjectsOpen, setIsProjectsOpen] = useState(false);
  const anyModalOpen =
    isImportOpen || isTraceOpen || isExportOpen || isProjectsOpen;

  // Sync theme onto document.documentElement so :root[data-theme='light'] applies
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Debounced local-first auto-save to IndexedDB once a project has layers
  useEffect(() => {
    if (!isIndexedDbAvailable() || project.objects.length === 0) return;
    const timer = setTimeout(() => {
      void saveProject(project).catch(() => {
        // Ignore storage errors in private browsing or restricted contexts
      });
    }, 1200);
    return () => clearTimeout(timer);
  }, [project]);

  const mat = MAT_PRESETS[project.matPreset];
  const isDark = theme === 'dark';
  const formattedMatDimensions = `${formatMatDimension(mat.widthIn, project.unit)} × ${formatMatDimension(mat.heightIn, project.unit)}`;

  // Photoshop-style keyboard shortcuts (ignored when typing in inputs)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inEditable || anyModalOpen) return;

      const mod = e.ctrlKey || e.metaKey;
      const state = useShearStore.getState();

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redoShear();
        } else {
          undoShear();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redoShear();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        if (state.selectedIds.length > 0) {
          e.preventDefault();
          state.duplicateObjects(state.selectedIds);
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        state.setSelectedIds(
          state.project.objects.filter((o) => !o.locked).map((o) => o.id),
        );
        return;
      }
      if (e.key === 'Escape') {
        state.clearSelection();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const removable = state.project.objects
          .filter((o) => state.selectedIds.includes(o.id) && !o.locked)
          .map((o) => o.id);
        if (removable.length > 0) {
          e.preventDefault();
          state.removeObjects(removable);
        }
        return;
      }
      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown'
      ) {
        const movable = state.project.objects.filter(
          (o) => state.selectedIds.includes(o.id) && !o.locked,
        );
        if (movable.length === 0) return;
        e.preventDefault();
        const step = e.shiftKey
          ? state.viewport.gridStepIn
          : state.viewport.snapToGrid
            ? Math.min(0.125, state.viewport.gridStepIn)
            : 0.0625;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        state.replaceObjects(
          movable.map((o) => o.id),
          movable.map((o) => ({
            ...o,
            x: Math.round((o.x + dx) * 1000) / 1000,
            y: Math.round((o.y + dy) * 1000) / 1000,
          })),
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [anyModalOpen]);

  const handleAddShape = (kind: BasicShapeKind) => {
    addObject(createShapeObject(kind, project.objects.length, project.matPreset));
  };

  const handleAddText = () => {
    addObject(
      createTextObject('Hello Shear', project.objects.length, project.matPreset),
    );
  };

  const toggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  };

  const toolBtnClass = isDark
    ? 'hover:bg-neutral-800 text-neutral-300 hover:text-white'
    : 'hover:bg-neutral-100 text-neutral-700 hover:text-black';

  return (
    <div
      data-theme={theme}
      className={`h-screen flex flex-col font-sans select-none ${
        isDark ? 'bg-neutral-950 text-neutral-100' : 'bg-neutral-100 text-neutral-900'
      }`}
    >
      {/* Top Header */}
      <header
        className={`h-14 border-b px-4 flex items-center justify-between shrink-0 gap-3 ${
          isDark
            ? 'bg-neutral-900 border-neutral-800'
            : 'bg-white border-neutral-300 shadow-sm'
        }`}
      >
        <div className="flex items-center space-x-3 min-w-0">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-600 text-white shadow-sm shrink-0">
            <Scissors className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-base tracking-tight leading-none flex items-center gap-2">
              Shear Studio
              <span className="text-xs font-medium px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                v0.1.0
              </span>
            </h1>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="sr-only">{project.name}</span>
              <input
                type="text"
                aria-label="Project name"
                value={project.name}
                onChange={(e) => setProjectName(e.target.value)}
                className={`text-xs bg-transparent border-b border-transparent focus:border-emerald-500 outline-none truncate max-w-[180px] ${
                  isDark ? 'text-neutral-400 focus:text-neutral-100' : 'text-neutral-600 focus:text-neutral-900'
                }`}
              />
            </div>
          </div>
        </div>

        {/* Center Preset, Unit, Grid/Snap & History Controls */}
        <div className="flex items-center space-x-2">
          {/* Mat Presets */}
          <div className="flex items-center space-x-1 mr-1">
            {(['12x12', '12x24', 'joy-4.5x12'] as MatPreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setMatPreset(preset)}
                className={`text-xs px-2.5 py-1.5 rounded font-medium transition-colors ${
                  project.matPreset === preset
                    ? 'bg-emerald-600 text-white'
                    : isDark
                      ? 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                      : 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          {/* Unit Toggle */}
          <div
            className={`flex rounded border overflow-hidden text-xs mr-1 ${
              isDark ? 'border-neutral-700' : 'border-neutral-300'
            }`}
          >
            {(['in', 'mm'] as Unit[]).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnit(u)}
                className={`px-2 py-1 font-semibold ${
                  project.unit === u
                    ? 'bg-neutral-700 text-white'
                    : isDark
                      ? 'bg-neutral-900 text-neutral-400 hover:text-white'
                      : 'bg-neutral-100 text-neutral-600 hover:text-black'
                }`}
              >
                {u.toUpperCase()}
              </button>
            ))}
          </div>

          {/* Grid & Snap Toggles */}
          <div className="flex items-center space-x-1 mr-1">
            <button
              type="button"
              onClick={() => setViewport({ showGrid: !viewport.showGrid })}
              title={viewport.showGrid ? 'Hide Grid' : 'Show Grid'}
              aria-label="Toggle Grid"
              aria-pressed={viewport.showGrid}
              className={`p-1.5 rounded transition-colors ${
                viewport.showGrid
                  ? 'bg-emerald-600/20 text-emerald-400'
                  : toolBtnClass
              }`}
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewport({ snapToGrid: !viewport.snapToGrid })}
              title={viewport.snapToGrid ? 'Snap to Grid: ON' : 'Snap to Grid: OFF'}
              aria-label="Toggle Snap to Grid"
              aria-pressed={viewport.snapToGrid}
              className={`p-1.5 rounded transition-colors ${
                viewport.snapToGrid
                  ? 'bg-emerald-600/20 text-emerald-400'
                  : toolBtnClass
              }`}
            >
              <Magnet className="w-4 h-4" />
            </button>
          </div>

          {/* History */}
          <div className="flex items-center space-x-1">
            <button
              type="button"
              onClick={undoShear}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className={`p-1.5 rounded transition-colors ${toolBtnClass}`}
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={redoShear}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              className={`p-1.5 rounded transition-colors ${toolBtnClass}`}
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right Settings, Projects & Export */}
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => setIsProjectsOpen(true)}
            aria-label="Open Projects"
            title="Local Projects & .shear.json Backups"
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors ${
              isDark
                ? 'border-neutral-700 bg-neutral-800 hover:bg-neutral-700 text-neutral-200'
                : 'border-neutral-300 bg-neutral-100 hover:bg-neutral-200 text-neutral-800'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Projects
          </button>
          <button
            type="button"
            onClick={() => setIsExportOpen(true)}
            aria-label="Export Cut File"
            title="Export 1:1 Cut SVG or G-code"
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle Theme"
            className={`p-2 rounded-lg transition-colors ${toolBtnClass}`}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Workspace Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Photoshop-style Tool Rail */}
        <aside
          aria-label="Design tools"
          className={`w-14 border-r flex flex-col items-center py-3 space-y-2 shrink-0 ${
            isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-white border-neutral-300'
          }`}
        >
          <button
            type="button"
            onClick={() => handleAddShape('rect')}
            title="Add Rectangle"
            aria-label="Add Rectangle"
            className={`p-2.5 rounded-lg transition-colors ${toolBtnClass}`}
          >
            <Square className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => handleAddShape('rounded-rect')}
            title="Add Rounded Rectangle"
            aria-label="Add Rounded Rectangle"
            className={`p-2.5 rounded-lg transition-colors ${toolBtnClass}`}
          >
            <RectangleHorizontal className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => handleAddShape('circle')}
            title="Add Circle"
            aria-label="Add Circle"
            className={`p-2.5 rounded-lg transition-colors ${toolBtnClass}`}
          >
            <Circle className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => handleAddShape('star')}
            title="Add Star"
            aria-label="Add Star"
            className={`p-2.5 rounded-lg transition-colors ${toolBtnClass}`}
          >
            <Star className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => handleAddShape('polygon')}
            title="Add Hexagon"
            aria-label="Add Hexagon"
            className={`p-2.5 rounded-lg transition-colors ${toolBtnClass}`}
          >
            <Hexagon className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handleAddText}
            title="Add Text"
            aria-label="Add Text"
            className={`p-2.5 rounded-lg transition-colors ${toolBtnClass}`}
          >
            <Type className="w-5 h-5" />
          </button>

          <div
            className={`w-7 border-t my-1 ${
              isDark ? 'border-neutral-800' : 'border-neutral-200'
            }`}
          />

          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            title="Import Free SVG (Library / Public URL)"
            aria-label="Import Free SVG"
            className={`p-2.5 rounded-lg transition-colors ${
              isDark
                ? 'hover:bg-emerald-600/20 text-emerald-400 hover:text-emerald-300'
                : 'hover:bg-emerald-50 text-emerald-700'
            }`}
          >
            <Globe className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setIsTraceOpen(true)}
            title="Trace Image (PNG/JPG to Cut Path)"
            aria-label="Trace Image"
            className={`p-2.5 rounded-lg transition-colors ${
              isDark
                ? 'hover:bg-emerald-600/20 text-emerald-400 hover:text-emerald-300'
                : 'hover:bg-emerald-50 text-emerald-700'
            }`}
          >
            <ScanLine className="w-5 h-5" />
          </button>
        </aside>

        {/* Center Interactive Cutting Mat Canvas */}
        <CuttingMat formattedMatDimensions={formattedMatDimensions} />

        {/* Right Properties, Align & Layers Inspector */}
        <StudioInspector />
      </div>

      {/* Bottom Status Bar */}
      <footer
        className={`h-7 border-t px-4 flex items-center justify-between text-[11px] shrink-0 ${
          isDark
            ? 'bg-neutral-900 border-neutral-800 text-neutral-400'
            : 'bg-white border-neutral-300 text-neutral-600'
        }`}
      >
        <div className="flex items-center space-x-4">
          <span>Preset: {mat.label}</span>
          <span data-testid="status-dimensions">
            Dimensions: {formattedMatDimensions}
          </span>
          <span>Objects: {project.objects.length}</span>
          {selectedIds.length > 0 && (
            <span className="text-emerald-400">
              Selected: {selectedIds.length}
            </span>
          )}
          <span className="hidden md:inline opacity-70">
            Space+Drag pan · Ctrl+Wheel zoom · Shift+Click multi-select
          </span>
        </div>

        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1">
            <button
              type="button"
              onClick={() =>
                setViewport({ zoom: clampZoom(viewport.zoom - ZOOM_STEP) })
              }
              disabled={viewport.zoom <= MIN_ZOOM}
              title="Zoom Out"
              aria-label="Zoom Out"
              className={`disabled:opacity-40 disabled:cursor-not-allowed ${
                isDark ? 'hover:text-white' : 'hover:text-neutral-900'
              }`}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono w-10 text-center">
              {Math.round(viewport.zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setViewport({ zoom: clampZoom(viewport.zoom + ZOOM_STEP) })
              }
              disabled={viewport.zoom >= MAX_ZOOM}
              title="Zoom In"
              aria-label="Zoom In"
              className={`disabled:opacity-40 disabled:cursor-not-allowed ${
                isDark ? 'hover:text-white' : 'hover:text-neutral-900'
              }`}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewport({ zoom: 1, panX: 0, panY: 0 })}
              title="Reset View"
              aria-label="Reset View"
              className={`ml-1 ${isDark ? 'hover:text-white' : 'hover:text-neutral-900'}`}
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      </footer>

      <ImportSvgModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
      />
      <TraceImageModal
        isOpen={isTraceOpen}
        onClose={() => setIsTraceOpen(false)}
      />
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
      />
      <ProjectsModal
        isOpen={isProjectsOpen}
        onClose={() => setIsProjectsOpen(false)}
      />
    </div>
  );
};

export default App;
