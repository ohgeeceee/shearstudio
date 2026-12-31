import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Circle,
  Square,
  Shapes,
} from 'lucide-react';
import {
  useShearStore,
  undoShear,
  redoShear,
} from './store/useShearStore';
import { useHistoryFlags } from './hooks/useHistory';
import { useProjectPersistence } from './hooks/useProjectPersistence';
import { MAT_PRESETS, type ShearObject } from './types/shear';
import { alignObjects, distributeObjects } from './geometry/align';
import { downloadSvg } from './export/svg';
import { downloadGcode } from './export/gcode';
import { findFreePosition, roundedRectPath } from './geometry/shapes';
import { Header } from './components/Header';
import { MatStage } from './components/MatStage';
import { Inspector } from './components/Inspector';
import { LayersPanel } from './components/LayersPanel';
import { StatusBar } from './components/StatusBar';
import { ExportDialog } from './components/ExportDialog';
import type { ExportGcodeOptions, ExportSvgOptions } from './types/shear';

const RECT_PATH = 'M 0 0 L 2 0 L 2 2 L 0 2 Z';
const CIRCLE_PATH = 'M 1 0 A 1 1 0 1 1 1 2 A 1 1 0 1 1 1 0 Z';

type ShapeKind = 'rect' | 'circle' | 'rounded-rect';

const SHAPE_LABELS: Record<ShapeKind, string> = {
  rect: 'Rectangle',
  circle: 'Circle',
  'rounded-rect': 'Rounded rectangle',
};

const SHAPE_COLORS: Record<ShapeKind, string> = {
  rect: '#22c55e',
  circle: '#3b82f6',
  'rounded-rect': '#f59e0b',
};

const SHAPE_PATHS: Record<ShapeKind, string> = {
  rect: RECT_PATH,
  circle: CIRCLE_PATH,
  'rounded-rect': roundedRectPath(2, 2, 0.35),
};

export const App = () => {
  const project = useShearStore((state) => state.project);
  const theme = useShearStore((state) => state.theme);
  const viewport = useShearStore((state) => state.viewport);
  const selectedIds = useShearStore((state) => state.selectedIds);

  const addObject = useShearStore((state) => state.addObject);
  const updateObject = useShearStore((state) => state.updateObject);
  const replaceObjects = useShearStore((state) => state.replaceObjects);
  const removeObjects = useShearStore((state) => state.removeObjects);
    const duplicateObjects = useShearStore((state) => state.duplicateObjects);
    const reorderObject = useShearStore((state) => state.reorderObject);
  const setSelectedIds = useShearStore((state) => state.setSelectedIds);
  const clearSelection = useShearStore((state) => state.clearSelection);
  const setMatPreset = useShearStore((state) => state.setMatPreset);
  const setUnit = useShearStore((state) => state.setUnit);
  const setTheme = useShearStore((state) => state.setTheme);
  const setProjectName = useShearStore((state) => state.setProjectName);
  const setViewport = useShearStore((state) => state.setViewport);

  const { status, persistent } = useProjectPersistence();
  const { canUndo, canRedo } = useHistoryFlags();
  const [rightTab, setRightTab] = useState<'inspector' | 'layers'>('inspector');
  const [exportOpen, setExportOpen] = useState(false);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const selectedObjects = useMemo(
    () => project.objects.filter((obj) => selectedIds.includes(obj.id)),
    [project.objects, selectedIds],
  );

  const applyPositions = useCallback(
    (
      ids: string[],
      positions: Map<string, { x: number; y: number }>,
    ) => {
      const idSet = new Set(ids);
      const next = project.objects.map((obj) => {
        if (!idSet.has(obj.id)) return obj;
        const position = positions.get(obj.id);
        return position ? { ...obj, x: position.x, y: position.y } : obj;
      });
      replaceObjects([], next);
      setSelectedIds(ids);
    },
    [project.objects, replaceObjects, setSelectedIds],
  );

  const applyPatch = useCallback(
    (patch: Partial<ShearObject>) => {
      if (selectedObjects.length === 0) return;
      if (selectedObjects.length === 1) {
        updateObject(selectedObjects[0].id, patch);
        return;
      }
      const next = project.objects.map((obj) =>
        selectedIds.includes(obj.id) ? { ...obj, ...patch } : obj,
      );
      replaceObjects([], next);
      setSelectedIds(selectedIds);
    },
    [selectedObjects, project.objects, selectedIds, updateObject, replaceObjects, setSelectedIds],
  );

  const applyChanged = useCallback(
    (changed: ShearObject[]) => {
      const byId = new Map(changed.map((obj) => [obj.id, obj]));
      const next = project.objects.map((obj) => byId.get(obj.id) ?? obj);
      replaceObjects([], next);
      setSelectedIds(selectedObjects.map((obj) => obj.id));
    },
    [project.objects, replaceObjects, setSelectedIds, selectedObjects],
  );

  const handleAlign = useCallback(
    (mode: Parameters<typeof alignObjects>[1]) => {
      if (selectedObjects.length === 0) return;
      applyChanged(alignObjects(selectedObjects, mode, project.matPreset));
    },
    [selectedObjects, project.matPreset, applyChanged],
  );

  const handleDistribute = useCallback(
    (axis: Parameters<typeof distributeObjects>[1]) => {
      if (selectedObjects.length === 0) return;
      applyChanged(distributeObjects(selectedObjects, axis));
    },
    [selectedObjects, applyChanged],
  );

  const handleMove = useCallback(
    (ids: string[], positions: Map<string, { x: number; y: number }>) => {
      applyPositions(ids, positions);
    },
    [applyPositions],
  );

  const addShape = useCallback(
    (kind: ShapeKind) => {
      const mat = MAT_PRESETS[project.matPreset];
      const size = 2;
      const position = findFreePosition(project.objects, mat, size, size);
      const type = kind === 'rect' ? 'rect' : kind === 'circle' ? 'circle' : 'rounded-rect';
      const count = project.objects.filter((obj) => obj.type === type).length + 1;

      addObject({
        name: `${SHAPE_LABELS[kind]} ${count}`,
        type,
        operation: 'cut',
        visible: true,
        locked: false,
        color: SHAPE_COLORS[kind],
        pathData: SHAPE_PATHS[kind],
        x: position.x,
        y: position.y,
        width: size,
        height: size,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
      });
    },
    [addObject, project.matPreset, project.objects],
  );

  const handleExport = useCallback(
      (options: ExportSvgOptions) => {
        downloadSvg(project, options, selectedIds);
        setExportOpen(false);
      },
      [project, selectedIds],
    );

    const handleExportGcode = useCallback(
      (options: ExportGcodeOptions, onlySelected: boolean) => {
        downloadGcode(project, options, selectedIds, onlySelected);
        setExportOpen(false);
      },
      [project, selectedIds],
    );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redoShear();
        else undoShear();
        return;
      }
      if (mod && key === 'y') {
        event.preventDefault();
        redoShear();
        return;
      }
      if (mod && key === 'd') {
        event.preventDefault();
        duplicateObjects(selectedIds);
        return;
      }
      if (mod && key === 'a') {
        event.preventDefault();
        setSelectedIds(project.objects.map((obj) => obj.id));
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        removeObjects(selectedIds);
        return;
      }
      if (event.key === 'Escape') {
        clearSelection();
        return;
      }

      if (event.key.startsWith('Arrow')) {
        if (selectedIds.length === 0) return;
        event.preventDefault();
        const step = event.shiftKey ? 0.1 : 1;
        const dx =
          event.key === 'ArrowLeft'
            ? -step
            : event.key === 'ArrowRight'
              ? step
              : 0;
        const dy =
          event.key === 'ArrowUp'
            ? -step
            : event.key === 'ArrowDown'
              ? step
              : 0;
        const positions = new Map(
          selectedIds.map((id) => {
            const obj = project.objects.find((item) => item.id === id);
            return [id, { x: (obj?.x ?? 0) + dx, y: (obj?.y ?? 0) + dy }] as const;
          }),
        );
        applyPositions(selectedIds, positions);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedIds,
    project.objects,
    applyPositions,
    duplicateObjects,
    removeObjects,
    setSelectedIds,
    clearSelection,
  ]);

  const saveLabel = persistent
    ? status === 'saving'
      ? 'Saving…'
      : status === 'error'
        ? 'Not saved'
        : 'Saved'
    : 'Session only';

  return (
    <div
      data-theme={theme}
      className="flex h-screen flex-col bg-neutral-100 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100"
    >
      <Header
        projectName={project.name}
        matPreset={project.matPreset}
        unit={project.unit}
        theme={theme}
        saveLabel={saveLabel}
        onThemeToggle={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onCommitName={(name) => setProjectName(name)}
        onPreset={setMatPreset}
        onUnit={setUnit}
        onUndo={undoShear}
        onRedo={redoShear}
        canUndo={canUndo}
        canRedo={canRedo}
        onExport={() => setExportOpen(true)}
      />

      <div className="flex min-h-0 flex-1">
        <aside
          aria-label="Create tools"
          className="flex w-14 shrink-0 flex-col items-center gap-2 border-r border-neutral-300 bg-white py-2 dark:border-neutral-800 dark:bg-neutral-900"
        >
          <button
            type="button"
            aria-label="Add Rectangle"
            title="Add Rectangle (R)"
            onClick={() => addShape('rect')}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Square className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Add Circle"
            title="Add Circle (C)"
            onClick={() => addShape('circle')}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Circle className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Add Rounded Rectangle"
            title="Add Rounded Rectangle"
            onClick={() => addShape('rounded-rect')}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Shapes className="h-5 w-5" />
          </button>
        </aside>

        <main className="relative min-w-0 flex-1 overflow-hidden bg-neutral-200 dark:bg-neutral-950">
          <MatStage
            project={project}
            selectedIds={selectedIds}
            viewport={viewport}
            onSelect={setSelectedIds}
            onMove={handleMove}
            onSetViewport={setViewport}
            onCursor={(x, y) =>
              setCursor(x === null || y === null ? null : { x, y })
            }
          />
        </main>

        <aside className="flex w-72 shrink-0 flex-col border-l border-neutral-300 bg-white dark:border-neutral-800 dark:bg-neutral-900">
          <div
            role="tablist"
            aria-label="Inspector and layers"
            className="flex shrink-0 border-b border-neutral-200 dark:border-neutral-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'inspector'}
              onClick={() => setRightTab('inspector')}
              className={`flex-1 px-3 py-2 text-xs font-semibold uppercase tracking-wider ${
                rightTab === 'inspector'
                  ? 'border-b-2 border-emerald-600 text-emerald-700 dark:text-emerald-300'
                  : 'text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
            >
              Inspector
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'layers'}
              onClick={() => setRightTab('layers')}
              className={`flex-1 px-3 py-2 text-xs font-semibold uppercase tracking-wider ${
                rightTab === 'layers'
                  ? 'border-b-2 border-emerald-600 text-emerald-700 dark:text-emerald-300'
                  : 'text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
            >
              Layers
            </button>
          </div>

          <div className="flex min-h-0 flex-1">
            {rightTab === 'inspector' ? (
              <Inspector
                project={project}
                selected={selectedObjects}
                onPatch={applyPatch}
                onAlign={handleAlign}
                onDistribute={handleDistribute}
                onDuplicate={(ids) => duplicateObjects(ids)}
                onDelete={(ids) => removeObjects(ids)}
              />
            ) : (
              <LayersPanel
                project={project}
                selectedIds={selectedIds}
                onSelect={(ids, additive) =>
                  setSelectedIds(additive ? [...new Set([...selectedIds, ...ids])] : ids)
                }
                onToggleVisible={(id) =>
                  updateObject(id, {
                    visible: !project.objects.find((obj) => obj.id === id)?.visible,
                  })
                }
                onToggleLocked={(id) =>
                  updateObject(id, {
                    locked: !project.objects.find((obj) => obj.id === id)?.locked,
                  })
                }
                onReorder={reorderObject}
                onDuplicate={(ids) => duplicateObjects(ids)}
                onDelete={(ids) => removeObjects(ids)}
              />
            )}
          </div>
        </aside>
      </div>

      <StatusBar
        projectName={project.name}
        matLabel={MAT_PRESETS[project.matPreset].label}
        matWidthIn={MAT_PRESETS[project.matPreset].widthIn}
        matHeightIn={MAT_PRESETS[project.matPreset].heightIn}
        objectCount={project.objects.length}
        selectedCount={selectedObjects.length}
        viewport={viewport}
        onSetViewport={setViewport}
        saveLabel={saveLabel}
        persistent={persistent}
        cursor={cursor}
      />

      <ExportDialog
        open={exportOpen}
        selectedCount={selectedObjects.length}
        objectCount={project.objects.length}
        onClose={() => setExportOpen(false)}
                onExport={handleExport}
                onExportGcode={handleExportGcode}
              />
    </div>
  );
};

export default App;