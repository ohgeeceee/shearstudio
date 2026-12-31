import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { ViewportState } from '../types/shear';

interface StatusBarProps {
  projectName: string;
  matLabel: string;
  matWidthIn: number;
  matHeightIn: number;
  objectCount: number;
  selectedCount: number;
  viewport: ViewportState;
  onSetViewport: (patch: Partial<ViewportState>) => void;
  saveLabel: string;
  persistent: boolean;
  cursor: { x: number; y: number } | null;
}

export function StatusBar({
  projectName,
  matLabel,
  matWidthIn,
  matHeightIn,
  objectCount,
  selectedCount,
  viewport,
  onSetViewport,
  saveLabel,
  persistent,
  cursor,
}: StatusBarProps) {
  return (
    <footer className="flex h-9 shrink-0 flex-wrap items-center justify-between gap-2 border-t border-neutral-300 bg-white px-3 text-[11px] text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="truncate" title={`${matWidthIn}" × ${matHeightIn}"`}>
          {matLabel}
        </span>
        <span>Objects: {objectCount}</span>
        <span>Selected: {selectedCount}</span>
        <span className="hidden truncate sm:inline">{projectName}</span>
        <span className="hidden text-neutral-400 dark:text-neutral-500 md:inline">
          {cursor
            ? `X ${cursor.x.toFixed(2)} in · Y ${cursor.y.toFixed(2)} in`
            : 'X/Y —'}
        </span>
        <span
          className={persistent ? 'text-neutral-500 dark:text-neutral-400' : 'text-amber-600 dark:text-amber-400'}
        >
          {persistent ? saveLabel : 'Session only'}
        </span>
      </div>

      <div className="flex items-center gap-0.5">
        <button
          type="button"
          aria-label="Toggle grid"
          aria-pressed={viewport.showGrid}
          onClick={() => onSetViewport({ showGrid: !viewport.showGrid })}
          className={`rounded px-1.5 py-1 ${
            viewport.showGrid
              ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
              : 'hover:bg-neutral-100 dark:hover:bg-neutral-800'
          }`}
        >
          Grid
        </button>
        <button
          type="button"
          aria-label="Toggle snap to grid"
          aria-pressed={viewport.snapToGrid}
          onClick={() => onSetViewport({ snapToGrid: !viewport.snapToGrid })}
          className={`rounded px-1.5 py-1 ${
            viewport.snapToGrid
              ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
              : 'hover:bg-neutral-100 dark:hover:bg-neutral-800'
          }`}
        >
          Snap
        </button>
        <span className="mx-1 h-4 w-px bg-neutral-300 dark:bg-neutral-700" />
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => onSetViewport({ zoom: Math.max(0.25, viewport.zoom - 0.1) })}
          className="rounded p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="w-10 text-center font-mono">
          {Math.round(viewport.zoom * 100)}%
        </span>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => onSetViewport({ zoom: Math.min(4, viewport.zoom + 0.1) })}
          className="rounded p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Fit mat to view"
          title="Fit mat to view (1:1, no pan)"
          onClick={() => onSetViewport({ zoom: 1, panX: 0, panY: 0 })}
          className="ml-1 rounded p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </footer>
  );
}