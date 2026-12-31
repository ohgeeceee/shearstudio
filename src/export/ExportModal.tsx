import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Download,
  FileCode2,
  X,
} from 'lucide-react';
import type { ExportGcodeOptions, ExportSvgOptions } from '../types/shear';
import { useShearStore } from '../store/useShearStore';
import { downloadTextFile, exportProjectToSvg } from './exportSvg';
import { exportProjectToGcode } from './exportGcode';

type ExportTab = 'svg' | 'gcode';

export interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const sanitizeFilename = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'shear-project';

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
}) => {
  const project = useShearStore((state) => state.project);
  const selectedIds = useShearStore((state) => state.selectedIds);
  const theme = useShearStore((state) => state.theme);
  const isDark = theme === 'dark';

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  const [tab, setTab] = useState<ExportTab>('svg');
  const [copied, setCopied] = useState(false);

  const [svgOptions, setSvgOptions] = useState<ExportSvgOptions>({
    includeWeedingBox: false,
    weedingPaddingIn: 0.25,
    groupByOperation: true,
    groupByColor: false,
    onlySelected: false,
  });

  const [gcodeOptions, setGcodeOptions] = useState<ExportGcodeOptions>({
    feedRateMmMin: 800,
    travelRateMmMin: 3000,
    penDownCmd: 'M3 S90',
    penUpCmd: 'M5',
    originBottomLeft: true,
  });
  const [gcodeOnlySelected, setGcodeOnlySelected] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [isOpen]);

  const svgOutput = useMemo(
    () => exportProjectToSvg(project, selectedIds, svgOptions),
    [project, selectedIds, svgOptions],
  );

  const gcodeOutput = useMemo(
    () =>
      exportProjectToGcode(
        project,
        gcodeOptions,
        gcodeOnlySelected ? selectedIds : undefined,
      ),
    [project, gcodeOptions, gcodeOnlySelected, selectedIds],
  );

  const activeText = tab === 'svg' ? svgOutput.svg : gcodeOutput.gcode;
  const activeFilename = `${sanitizeFilename(project.name)}.${tab === 'svg' ? 'svg' : 'gcode'}`;

  const handleDownload = (): void => {
    downloadTextFile(
      activeFilename,
      activeText,
      tab === 'svg' ? 'image/svg+xml;charset=utf-8' : 'text/plain;charset=utf-8',
    );
  };

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const panelClass = isDark
    ? 'bg-neutral-900 text-neutral-100 border-neutral-700'
    : 'bg-white text-neutral-900 border-neutral-300';
  const subtleText = isDark ? 'text-neutral-400' : 'text-neutral-600';
  const inputClass = isDark
    ? 'bg-neutral-950 border-neutral-700 text-neutral-100 focus:border-emerald-500'
    : 'bg-neutral-50 border-neutral-300 text-neutral-900 focus:border-emerald-600';

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className={`p-0 rounded-xl border shadow-2xl w-[min(92vw,760px)] max-h-[88vh] overflow-hidden backdrop:bg-black/60 ${panelClass}`}
    >
      <div className="flex flex-col max-h-[88vh]">
        {/* Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between shrink-0 ${
            isDark ? 'border-neutral-800' : 'border-neutral-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600/20 text-emerald-400 flex items-center justify-center">
              <Download className="w-4 h-4" />
            </div>
            <div>
              <h2 id={titleId} className="text-sm font-semibold leading-tight">
                Export Cut File
              </h2>
              <p className={`text-[11px] ${subtleText}`}>
                1:1 physical scale for Cricut, Silhouette, LightBurn, and GRBL plotters
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Export Dialog"
            className={`p-1.5 rounded-lg transition-colors ${
              isDark
                ? 'hover:bg-neutral-800 text-neutral-400 hover:text-white'
                : 'hover:bg-neutral-100 text-neutral-600 hover:text-black'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Export formats"
          className={`px-5 pt-2.5 border-b flex gap-2 shrink-0 ${
            isDark ? 'border-neutral-800' : 'border-neutral-200'
          }`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'svg'}
            onClick={() => setTab('svg')}
            className={`px-3 py-2 text-xs font-medium flex items-center gap-1.5 border-b-2 transition-colors ${
              tab === 'svg'
                ? 'border-emerald-500 text-emerald-400'
                : `border-transparent ${subtleText} hover:text-emerald-400`
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5" />
            1:1 Cut SVG
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'gcode'}
            onClick={() => setTab('gcode')}
            className={`px-3 py-2 text-xs font-medium flex items-center gap-1.5 border-b-2 transition-colors ${
              tab === 'gcode'
                ? 'border-emerald-500 text-emerald-400'
                : `border-transparent ${subtleText} hover:text-emerald-400`
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            G-code (GRBL / Plotter)
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {tab === 'svg' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={svgOptions.groupByOperation}
                  onChange={(e) =>
                    setSvgOptions((prev) => ({
                      ...prev,
                      groupByOperation: e.target.checked,
                    }))
                  }
                  className="accent-emerald-500"
                />
                <span>Group layers by operation (cut / draw / score)</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={svgOptions.groupByColor}
                  onChange={(e) =>
                    setSvgOptions((prev) => ({
                      ...prev,
                      groupByColor: e.target.checked,
                    }))
                  }
                  className="accent-emerald-500"
                />
                <span>Group layers by color</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={svgOptions.includeWeedingBox}
                  onChange={(e) =>
                    setSvgOptions((prev) => ({
                      ...prev,
                      includeWeedingBox: e.target.checked,
                    }))
                  }
                  className="accent-emerald-500"
                />
                <span>Include weeding box border</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={selectedIds.length === 0}
                  checked={Boolean(svgOptions.onlySelected)}
                  onChange={(e) =>
                    setSvgOptions((prev) => ({
                      ...prev,
                      onlySelected: e.target.checked,
                    }))
                  }
                  className="accent-emerald-500"
                />
                <span>Only selected ({selectedIds.length})</span>
              </label>

              {svgOptions.includeWeedingBox && (
                <label className="space-y-1 sm:col-span-2">
                  <span className={subtleText}>Weeding box padding (in)</span>
                  <input
                    type="number"
                    min={0}
                    max={2}
                    step={0.05}
                    value={svgOptions.weedingPaddingIn}
                    onChange={(e) =>
                      setSvgOptions((prev) => ({
                        ...prev,
                        weedingPaddingIn: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className={`w-32 px-2 py-1 rounded border font-mono outline-none ${inputClass}`}
                  />
                </label>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <label className="space-y-1">
                  <span className={subtleText}>Feed (mm/min)</span>
                  <input
                    type="number"
                    min={50}
                    step={50}
                    value={gcodeOptions.feedRateMmMin}
                    onChange={(e) =>
                      setGcodeOptions((prev) => ({
                        ...prev,
                        feedRateMmMin: Math.max(50, Number(e.target.value) || 800),
                      }))
                    }
                    className={`w-full px-2 py-1 rounded border font-mono outline-none ${inputClass}`}
                  />
                </label>
                <label className="space-y-1">
                  <span className={subtleText}>Travel (mm/min)</span>
                  <input
                    type="number"
                    min={100}
                    step={100}
                    value={gcodeOptions.travelRateMmMin}
                    onChange={(e) =>
                      setGcodeOptions((prev) => ({
                        ...prev,
                        travelRateMmMin: Math.max(100, Number(e.target.value) || 3000),
                      }))
                    }
                    className={`w-full px-2 py-1 rounded border font-mono outline-none ${inputClass}`}
                  />
                </label>
                <label className="space-y-1">
                  <span className={subtleText}>Pen Down Cmd</span>
                  <input
                    type="text"
                    value={gcodeOptions.penDownCmd}
                    onChange={(e) =>
                      setGcodeOptions((prev) => ({
                        ...prev,
                        penDownCmd: e.target.value,
                      }))
                    }
                    className={`w-full px-2 py-1 rounded border font-mono outline-none ${inputClass}`}
                  />
                </label>
                <label className="space-y-1">
                  <span className={subtleText}>Pen Up Cmd</span>
                  <input
                    type="text"
                    value={gcodeOptions.penUpCmd}
                    onChange={(e) =>
                      setGcodeOptions((prev) => ({
                        ...prev,
                        penUpCmd: e.target.value,
                      }))
                    }
                    className={`w-full px-2 py-1 rounded border font-mono outline-none ${inputClass}`}
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gcodeOptions.originBottomLeft}
                    onChange={(e) =>
                      setGcodeOptions((prev) => ({
                        ...prev,
                        originBottomLeft: e.target.checked,
                      }))
                    }
                    className="accent-emerald-500"
                  />
                  <span>Bottom-left origin (standard GRBL)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={selectedIds.length === 0}
                    checked={gcodeOnlySelected}
                    onChange={(e) => setGcodeOnlySelected(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>Only selected ({selectedIds.length})</span>
                </label>
              </div>
              {gcodeOutput.warnings.length > 0 && (
                <ul
                  className={`text-[11px] list-disc pl-4 space-y-0.5 ${
                    isDark ? 'text-amber-300' : 'text-amber-700'
                  }`}
                >
                  {gcodeOutput.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Metrics Strip */}
          <div
            className={`px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono ${
              isDark
                ? 'bg-neutral-950 border-neutral-800 text-neutral-300'
                : 'bg-neutral-50 border-neutral-200 text-neutral-700'
            }`}
          >
            {tab === 'svg' ? (
              <>
                <span>
                  Size: {svgOutput.width} × {svgOutput.height} {svgOutput.unit}
                </span>
                <span>Objects: {svgOutput.objectCount}</span>
                <span>{(activeText.length / 1024).toFixed(1)} KB</span>
              </>
            ) : (
              <>
                <span>Objects: {gcodeOutput.objectCount}</span>
                <span>Segments: {gcodeOutput.segmentCount}</span>
                <span>Cut path: {gcodeOutput.totalCutLengthMm.toFixed(1)} mm</span>
              </>
            )}
          </div>

          {/* Preview Output */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-semibold uppercase tracking-wider ${subtleText}`}>
                Output Preview ({activeFilename})
              </span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="text-[11px] flex items-center gap-1 text-emerald-400 hover:underline"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre
              className={`p-3 rounded-lg border font-mono text-[10px] leading-relaxed overflow-auto max-h-52 whitespace-pre ${
                isDark
                  ? 'bg-neutral-950 border-neutral-800 text-neutral-300'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-800'
              }`}
            >
              {activeText.slice(0, 6000)}
              {activeText.length > 6000 ? '\n… (truncated in preview)' : ''}
            </pre>
          </div>
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3 border-t flex items-center justify-between gap-2 shrink-0 ${
            isDark ? 'border-neutral-800' : 'border-neutral-200'
          }`}
        >
          <span className={`text-[11px] ${subtleText}`}>
            Generated 100% locally — no uploads.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium ${
                isDark
                  ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200'
                  : 'bg-neutral-200 hover:bg-neutral-300 text-neutral-800'
              }`}
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download {tab === 'svg' ? '.svg' : '.gcode'}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
};

export default ExportModal;
