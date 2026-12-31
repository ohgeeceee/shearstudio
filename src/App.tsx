import React, { useEffect } from 'react';
import {
  Scissors,
  Undo2,
  Redo2,
  Sun,
  Moon,
  Square,
  Circle,
  Layers,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Trash2,
  Copy,
} from 'lucide-react';
import {
  useShearStore,
  undoShear,
  redoShear,
} from './store/useShearStore';
import { convertUnit, formatDimension } from './geometry';
import {
  MAT_PRESETS,
  type MatPreset,
  type Unit,
  type ThemeMode,
} from './types/shear';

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
  const setMatPreset = useShearStore((state) => state.setMatPreset);
  const setUnit = useShearStore((state) => state.setUnit);
  const setTheme = useShearStore((state) => state.setTheme);
  const setViewport = useShearStore((state) => state.setViewport);
  const addObject = useShearStore((state) => state.addObject);
  const removeObjects = useShearStore((state) => state.removeObjects);
  const duplicateObjects = useShearStore((state) => state.duplicateObjects);
  const setSelectedIds = useShearStore((state) => state.setSelectedIds);
  const clearSelection = useShearStore((state) => state.clearSelection);

  const mat = MAT_PRESETS[project.matPreset];
  const matScale = Math.min(40, 500 / mat.widthIn, 500 / mat.heightIn);
  const formattedMatDimensions = `${formatMatDimension(mat.widthIn, project.unit)} × ${formatMatDimension(mat.heightIn, project.unit)}`;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const handleAddRect = () => {
    addObject({
      name: `Rectangle ${project.objects.length + 1}`,
      type: 'rect',
      operation: 'cut',
      visible: true,
      locked: false,
      color: '#22c55e',
      pathData: 'M 0 0 L 2 0 L 2 2 L 0 2 Z',
      x: 1,
      y: 1,
      width: 2,
      height: 2,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    });
  };

  const handleAddCircle = () => {
    addObject({
      name: `Circle ${project.objects.length + 1}`,
      type: 'circle',
      operation: 'cut',
      visible: true,
      locked: false,
      color: '#3b82f6',
      pathData: 'M 1 0 A 1 1 0 1 1 1 2 A 1 1 0 1 1 1 0 Z',
      x: 3.5,
      y: 1,
      width: 2,
      height: 2,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    });
  };

  const toggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  };

  const isDark = theme === 'dark';

  return (
    <div
      data-theme={theme}
      className={`h-screen flex flex-col font-sans select-none ${
        isDark ? 'bg-neutral-950 text-neutral-100' : 'bg-neutral-100 text-neutral-900'
      }`}
    >
      {/* Top Header */}
      <header
        className={`h-14 border-b px-4 flex items-center justify-between shrink-0 ${
          isDark
            ? 'bg-neutral-900 border-neutral-800'
            : 'bg-white border-neutral-300 shadow-sm'
        }`}
      >
        <div className="flex items-center space-x-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-600 text-white shadow-sm">
            <Scissors className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-base tracking-tight leading-none flex items-center gap-2">
              Shear Studio
              <span className="text-xs font-medium px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                v0.1.0
              </span>
            </h1>
            <p className="text-xs text-neutral-400 mt-0.5">{project.name}</p>
          </div>
        </div>

        {/* Center Preset & History Controls */}
        <div className="flex items-center space-x-2">
          {/* Mat Presets */}
          <div className="flex items-center space-x-1 mr-2">
            {(['12x12', '12x24', 'joy-4.5x12'] as MatPreset[]).map((preset) => (
              <button
                key={preset}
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
            className={`flex rounded border overflow-hidden text-xs mr-2 ${
              isDark ? 'border-neutral-700' : 'border-neutral-300'
            }`}
          >
            {(['in', 'mm'] as Unit[]).map((u) => (
              <button
                key={u}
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

          {/* History */}
          <div className="flex items-center space-x-1">
            <button
              onClick={undoShear}
              title="Undo"
              aria-label="Undo"
              className={`p-1.5 rounded transition-colors ${
                isDark
                  ? 'hover:bg-neutral-800 text-neutral-300'
                  : 'hover:bg-neutral-200 text-neutral-700'
              }`}
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={redoShear}
              title="Redo"
              aria-label="Redo"
              className={`p-1.5 rounded transition-colors ${
                isDark
                  ? 'hover:bg-neutral-800 text-neutral-300'
                  : 'hover:bg-neutral-200 text-neutral-700'
              }`}
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right Settings */}
        <div className="flex items-center space-x-2">
          <button
            onClick={toggleTheme}
            aria-label="Toggle Theme"
            className={`p-2 rounded-lg transition-colors ${
              isDark
                ? 'hover:bg-neutral-800 text-neutral-300'
                : 'hover:bg-neutral-200 text-neutral-700'
            }`}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Workspace Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Toolbar */}
        <aside
          className={`w-14 border-r flex flex-col items-center py-3 space-y-3 shrink-0 ${
            isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-white border-neutral-300'
          }`}
        >
          <button
            onClick={handleAddRect}
            title="Add Rectangle"
            aria-label="Add Rectangle"
            className={`p-2.5 rounded-lg transition-colors ${
              isDark
                ? 'hover:bg-neutral-800 text-neutral-300 hover:text-white'
                : 'hover:bg-neutral-100 text-neutral-700'
            }`}
          >
            <Square className="w-5 h-5" />
          </button>

          <button
            onClick={handleAddCircle}
            title="Add Circle"
            aria-label="Add Circle"
            className={`p-2.5 rounded-lg transition-colors ${
              isDark
                ? 'hover:bg-neutral-800 text-neutral-300 hover:text-white'
                : 'hover:bg-neutral-100 text-neutral-700'
            }`}
          >
            <Circle className="w-5 h-5" />
          </button>
        </aside>

        {/* Center Canvas / Cutting Mat Area */}
        <main
          className={`flex-1 relative overflow-hidden flex items-center justify-center p-8 ${
            isDark ? 'bg-neutral-950' : 'bg-neutral-200'
          }`}
          onClick={() => clearSelection()}
        >
          {/* Mat Wrapper */}
          <div
            data-testid="mat-wrapper"
            className={`relative rounded-xl border shadow-2xl transition-all flex flex-col ${
              isDark
                ? 'bg-neutral-900/90 border-neutral-700'
                : 'bg-white border-neutral-300'
            }`}
            style={{
              width: `${mat.widthIn * matScale}px`,
              height: `${mat.heightIn * matScale}px`,
              transform: `translate(${viewport.panX}px, ${viewport.panY}px) scale(${viewport.zoom})`,
              transformOrigin: 'center center',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mat Header / Label */}
            <div
              className={`px-3 py-1.5 border-b text-[11px] font-semibold flex justify-between items-center ${
                isDark
                  ? 'border-neutral-800 text-neutral-400'
                  : 'border-neutral-200 text-neutral-600'
              }`}
            >
              <span>{mat.label}</span>
              <span data-testid="mat-dimensions">{formattedMatDimensions}</span>
            </div>

            {/* Mat Surface */}
            <div className="flex-1 relative overflow-hidden p-2">
              {/* Cutting Mat Grid Placeholder */}
              <div
                className={`w-full h-full rounded border border-dashed relative ${
                  isDark ? 'border-neutral-800' : 'border-neutral-300'
                }`}
              >
                {project.objects.map((obj) => {
                  const isSelected = selectedIds.includes(obj.id);
                  return (
                    <div
                      key={obj.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedIds([obj.id]);
                      }}
                      className={`absolute cursor-pointer transition-transform rounded border ${
                        isSelected
                          ? 'ring-2 ring-emerald-500 border-emerald-400'
                          : 'border-transparent'
                      }`}
                      style={{
                        left: `${(obj.x / mat.widthIn) * 100}%`,
                        top: `${(obj.y / mat.heightIn) * 100}%`,
                        width: `${(obj.width / mat.widthIn) * 100}%`,
                        height: `${(obj.height / mat.heightIn) * 100}%`,
                        backgroundColor: obj.color,
                        opacity: obj.visible ? 0.85 : 0.2,
                      }}
                      title={`${obj.name} (${obj.operation})`}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </main>

        {/* Right Inspector & Layers Panel */}
        <aside
          className={`w-64 border-l flex flex-col shrink-0 ${
            isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-white border-neutral-300'
          }`}
        >
          {/* Panel Header */}
          <div
            className={`p-3 border-b flex items-center justify-between text-xs font-semibold uppercase tracking-wider ${
              isDark
                ? 'border-neutral-800 text-neutral-400'
                : 'border-neutral-200 text-neutral-600'
            }`}
          >
            <div className="flex items-center space-x-1.5">
              <Layers className="w-4 h-4" />
              <span>Layers ({project.objects.length})</span>
            </div>
            {selectedIds.length > 0 && (
              <div className="flex items-center space-x-1">
                <button
                  onClick={() => duplicateObjects(selectedIds)}
                  title="Duplicate Selected"
                  aria-label="Duplicate Selected"
                  className="p-1 hover:text-emerald-400"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => removeObjects(selectedIds)}
                  title="Delete Selected"
                  aria-label="Delete Selected"
                  className="p-1 hover:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Object List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {project.objects.length === 0 ? (
              <div className="text-center py-8 text-neutral-500 text-xs">
                No objects on mat yet.
                <br />
                Click tools on the left to add shapes.
              </div>
            ) : (
              project.objects
                .slice()
                .reverse()
                .map((obj) => {
                  const isSelected = selectedIds.includes(obj.id);
                  return (
                    <div
                      key={obj.id}
                      onClick={() => setSelectedIds([obj.id])}
                      className={`px-3 py-2 rounded text-xs flex items-center justify-between cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                          : isDark
                            ? 'hover:bg-neutral-800 text-neutral-300'
                            : 'hover:bg-neutral-100 text-neutral-700'
                      }`}
                    >
                      <div className="flex items-center space-x-2 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: obj.color }}
                        />
                        <span className="truncate">{obj.name}</span>
                      </div>
                      <span className="text-[10px] uppercase font-mono text-neutral-400 shrink-0">
                        {obj.operation}
                      </span>
                    </div>
                  );
                })
            )}
          </div>
        </aside>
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
        </div>

        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1">
            <button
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
            <span className="font-mono">{Math.round(viewport.zoom * 100)}%</span>
            <button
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
    </div>
  );
};

export default App;
