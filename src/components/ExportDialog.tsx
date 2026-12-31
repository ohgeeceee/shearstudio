import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { ExportGcodeOptions, ExportSvgOptions } from '../types/shear';

interface ExportDialogProps {
  open: boolean;
  selectedCount: number;
  objectCount: number;
  onClose: () => void;
  onExport: (options: ExportSvgOptions) => void;
  onExportGcode: (options: ExportGcodeOptions, onlySelected: boolean) => void;
}

type ExportFormat = 'svg' | 'gcode';

const DEFAULT_SVG_OPTIONS: ExportSvgOptions = {
  includeWeedingBox: true,
  weedingPaddingIn: 0.25,
  groupByOperation: true,
  groupByColor: false,
  onlySelected: false,
};

const DEFAULT_GCODE_OPTIONS: ExportGcodeOptions = {
  feedRateMmMin: 600,
  travelRateMmMin: 1200,
  penDownCmd: 'M3 S90',
  penUpCmd: 'M5',
  originBottomLeft: true,
};

export function ExportDialog({
  open,
  selectedCount,
  objectCount,
  onClose,
  onExport,
  onExportGcode,
}: ExportDialogProps) {
  const [format, setFormat] = useState<ExportFormat>('svg');
  const [svgOptions, setSvgOptions] = useState<ExportSvgOptions>(DEFAULT_SVG_OPTIONS);
  const [gcodeOptions, setGcodeOptions] = useState<ExportGcodeOptions>(DEFAULT_GCODE_OPTIONS);
  const [gcodeOnlySelected, setGcodeOnlySelected] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setFormat('svg');
    setSvgOptions(DEFAULT_SVG_OPTIONS);
    setGcodeOptions(DEFAULT_GCODE_OPTIONS);
    setGcodeOnlySelected(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const patchSvg = (patch: Partial<ExportSvgOptions>) =>
    setSvgOptions((current) => ({ ...current, ...patch }));

  const patchGcode = (patch: Partial<ExportGcodeOptions>) =>
    setGcodeOptions((current) => ({ ...current, ...patch }));

  const exportNow = () => {
    if (format === 'svg') onExport(svgOptions);
    else onExportGcode(gcodeOptions, gcodeOnlySelected);
  };

  const countLabel =
    selectedCount > 0
      ? `${selectedCount} selected · ${objectCount} total`
      : `${objectCount} objects`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dialog-title"
        className="w-full max-w-md rounded-xl border border-neutral-300 bg-white p-4 shadow-xl dark:border-neutral-700 dark:bg-neutral-900"
      >
        <div className="flex items-center justify-between">
          <h2 id="export-dialog-title" className="text-sm font-semibold">
            Export
          </h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close export dialog"
            onClick={onClose}
            className="rounded p-1 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          role="group"
          aria-label="Export format"
          className="mt-3 grid grid-cols-2 gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-800"
        >
          <button
            type="button"
            aria-pressed={format === 'svg'}
            onClick={() => setFormat('svg')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              format === 'svg'
                ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-950 dark:text-neutral-100'
                : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
            }`}
          >
            SVG
          </button>
          <button
            type="button"
            aria-pressed={format === 'gcode'}
            onClick={() => setFormat('gcode')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              format === 'gcode'
                ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-950 dark:text-neutral-100'
                : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
            }`}
          >
            G-code
          </button>
        </div>

        <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
          {countLabel}.{' '}
          {format === 'svg'
            ? 'Physical size is exact inches; the page includes the artwork and any weeding padding.'
            : 'Absolute millimetres; visible artwork only, locked objects included. The origin is the mat’s bottom-left corner.'}
        </p>

        {format === 'svg' ? (
          <div className="mt-3 space-y-2 text-xs">
            <label className="flex items-center justify-between gap-3">
              <span>Include weeding box</span>
              <input
                type="checkbox"
                checked={svgOptions.includeWeedingBox}
                onChange={(event) => patchSvg({ includeWeedingBox: event.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between gap-3">
              <span>Weeding padding (in)</span>
              <input
                type="number"
                min={0}
                max={2}
                step={0.05}
                value={svgOptions.weedingPaddingIn}
                disabled={!svgOptions.includeWeedingBox}
                onChange={(event) =>
                  patchSvg({ weedingPaddingIn: Number(event.target.value) || 0 })
                }
                className="w-24 rounded border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-950"
              />
            </label>
            <label className="flex items-center justify-between gap-3">
              <span>Group by operation</span>
              <input
                type="checkbox"
                checked={svgOptions.groupByOperation}
                onChange={(event) => patchSvg({ groupByOperation: event.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between gap-3">
              <span>Group by color</span>
              <input
                type="checkbox"
                checked={svgOptions.groupByColor}
                onChange={(event) => patchSvg({ groupByColor: event.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between gap-3">
              <span>Only selected</span>
              <input
                type="checkbox"
                checked={svgOptions.onlySelected}
                disabled={selectedCount === 0}
                onChange={(event) => patchSvg({ onlySelected: event.target.checked })}
              />
            </label>
          </div>
        ) : (
          <div className="mt-3 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span>Feed (mm/min)</span>
                <input
                  type="number"
                  min={1}
                  step={50}
                  value={gcodeOptions.feedRateMmMin}
                  onChange={(event) =>
                    patchGcode({ feedRateMmMin: Number(event.target.value) || 600 })
                  }
                  className="rounded border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-950"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>Travel (mm/min)</span>
                <input
                  type="number"
                  min={1}
                  step={50}
                  value={gcodeOptions.travelRateMmMin}
                  onChange={(event) =>
                    patchGcode({ travelRateMmMin: Number(event.target.value) || 1200 })
                  }
                  className="rounded border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-950"
                />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span>Pen down command</span>
                <input
                  value={gcodeOptions.penDownCmd}
                  onChange={(event) => patchGcode({ penDownCmd: event.target.value })}
                  className="rounded border border-neutral-300 px-2 py-1 font-mono dark:border-neutral-700 dark:bg-neutral-950"
                />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span>Pen up command</span>
                <input
                  value={gcodeOptions.penUpCmd}
                  onChange={(event) => patchGcode({ penUpCmd: event.target.value })}
                  className="rounded border border-neutral-300 px-2 py-1 font-mono dark:border-neutral-700 dark:bg-neutral-950"
                />
              </label>
              <label className="flex items-center justify-between gap-3 sm:col-span-2">
                <span>Origin at mat bottom-left</span>
                <input
                  type="checkbox"
                  checked={gcodeOptions.originBottomLeft}
                  onChange={(event) =>
                    patchGcode({ originBottomLeft: event.target.checked })
                  }
                />
              </label>
              <label className="flex items-center justify-between gap-3 sm:col-span-2">
                <span>Only selected</span>
                <input
                  type="checkbox"
                  checked={gcodeOnlySelected}
                  disabled={selectedCount === 0}
                  onChange={(event) => setGcodeOnlySelected(event.target.checked)}
                />
              </label>
            </div>
            <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              Hidden objects are skipped. Arcs are sampled to polylines, so very tight
              curves may show visible facets on large cutters.
            </p>
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-neutral-300 px-3 py-1.5 text-xs hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={exportNow}
            className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            {format === 'svg' ? 'Export SVG' : 'Export G-code'}
          </button>
        </div>
      </div>
    </div>
  );
}