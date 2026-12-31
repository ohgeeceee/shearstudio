import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ImagePlus,
  Loader2,
  ScanLine,
  Upload,
  X,
} from 'lucide-react';
import { MAT_PRESETS } from '../../types/shear';
import { useShearStore } from '../../store/useShearStore';
import { inToMm, mmToIn } from '../../geometry/units';
import {
  loadImageDataFromFile,
  traceImageData,
  type ImageDataLike,
  type TraceResult,
} from './traceImage';

export interface TraceImageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TraceImageModal: React.FC<TraceImageModalProps> = ({
  isOpen,
  onClose,
}) => {
  const project = useShearStore((state) => state.project);
  const theme = useShearStore((state) => state.theme);
  const addObject = useShearStore((state) => state.addObject);
  const isDark = theme === 'dark';
  const mat = MAT_PRESETS[project.matPreset];

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();

  const [sourceImageData, setSourceImageData] = useState<ImageDataLike | null>(
    null,
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('Traced Image');
  const [draftColor, setDraftColor] = useState('#10b981');
  const [threshold, setThreshold] = useState(140);
  const [despeckle, setDespeckle] = useState(12);
  const [smoothing, setSmoothing] = useState(3);
  const [invert, setInvert] = useState(false);
  const [maxSizeIn, setMaxSizeIn] = useState(3);

  const [result, setResult] = useState<TraceResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync native <dialog>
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

  // Revoke object URL on cleanup / replacement
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Re-run trace whenever parameters change
  useEffect(() => {
    if (!sourceImageData) {
      setResult(null);
      return;
    }
    try {
      const traced = traceImageData(sourceImageData, {
        threshold,
        despeckle,
        smoothing,
        invert,
        maxSizeIn,
        name: draftName,
        color: draftColor,
      });
      setResult(traced);
      setError(null);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Tracing failed.');
    }
  }, [
    sourceImageData,
    threshold,
    despeckle,
    smoothing,
    invert,
    maxSizeIn,
    draftName,
    draftColor,
  ]);

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const loaded = await loadImageDataFromFile(file);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return loaded.previewUrl;
      });
      setSourceImageData(loaded.imageData);
      const cleanName = file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[-_]+/g, ' ')
        .trim();
      setDraftName(cleanName || 'Traced Image');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load image.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const handleAddToMat = (): void => {
    if (!result) return;
    const x = Math.max(
      0,
      Math.round(((mat.widthIn - result.width) / 2) * 100) / 100,
    );
    const y = Math.max(
      0,
      Math.round(((mat.heightIn - result.height) / 2) * 100) / 100,
    );
    addObject({
      name: draftName.trim() || result.name,
      type: 'path',
      operation: 'cut',
      visible: true,
      locked: false,
      color: draftColor,
      pathData: result.pathData,
      x,
      y,
      width: result.width,
      height: result.height,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    });
    onClose();
  };

  const displaySize =
    project.unit === 'mm'
      ? Number(inToMm(maxSizeIn).toFixed(1))
      : Number(maxSizeIn.toFixed(2));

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
              <ScanLine className="w-4 h-4" />
            </div>
            <div>
              <h2 id={titleId} className="text-sm font-semibold leading-tight">
                Trace Image to Cut Path
              </h2>
              <p className={`text-[11px] ${subtleText}`}>
                Convert PNG, JPG, or WebP silhouettes and logos into vector SVG cut paths locally
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Trace Dialog"
            className={`p-1.5 rounded-lg transition-colors ${
              isDark
                ? 'hover:bg-neutral-800 text-neutral-400 hover:text-white'
                : 'hover:bg-neutral-100 text-neutral-600 hover:text-black'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => void handleFileChange(e)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white flex items-center gap-2"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              Choose PNG / JPG / WebP
            </button>

            {sourceImageData && (
              <span className={`text-[11px] font-mono ${subtleText}`}>
                Working resolution: {sourceImageData.width} ×{' '}
                {sourceImageData.height} px
              </span>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className={`rounded-lg border px-3 py-2 text-xs flex items-center gap-2 ${
                isDark
                  ? 'bg-red-950/50 border-red-800/70 text-red-200'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {!sourceImageData ? (
            <div
              className={`py-14 rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center gap-2 ${
                isDark
                  ? 'border-neutral-800 text-neutral-500'
                  : 'border-neutral-300 text-neutral-500'
              }`}
            >
              <ImagePlus className="w-8 h-8 opacity-60" />
              <p className="text-xs font-medium">
                Upload a high-contrast logo, stamp, or silhouette to generate clean cut paths.
              </p>
              <p className="text-[11px] opacity-75">
                Everything runs 100% in your browser — images never leave your computer.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Original Preview */}
              <div className="space-y-1.5">
                <span className={`text-[11px] font-semibold uppercase tracking-wider ${subtleText}`}>
                  Original Image
                </span>
                <div
                  className={`h-52 rounded-lg border flex items-center justify-center p-3 overflow-hidden ${
                    isDark
                      ? 'bg-neutral-950 border-neutral-800'
                      : 'bg-neutral-100 border-neutral-300'
                  }`}
                >
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt="Original upload"
                      className="max-w-full max-h-full object-contain"
                    />
                  )}
                </div>
              </div>

              {/* Traced Vector Preview */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className={`text-[11px] font-semibold uppercase tracking-wider ${subtleText}`}>
                    Vector Cut Preview
                  </span>
                  {result && (
                    <span className="text-[10px] font-mono text-emerald-400">
                      {result.contourCount} paths · {result.vertexCount} pts
                    </span>
                  )}
                </div>
                <div
                  className={`h-52 rounded-lg border flex items-center justify-center p-3 overflow-hidden ${
                    isDark
                      ? 'bg-neutral-950 border-neutral-800'
                      : 'bg-neutral-100 border-neutral-300'
                  }`}
                >
                  {result ? (
                    <svg
                      viewBox={`0 0 ${result.width} ${result.height}`}
                      className="w-full h-full overflow-visible"
                      aria-label="Traced vector preview"
                    >
                      <path
                        d={result.pathData}
                        fill={draftColor}
                        fillRule="evenodd"
                      />
                    </svg>
                  ) : (
                    <span className={`text-xs ${subtleText}`}>
                      Adjust threshold to detect shapes
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Controls */}
          {sourceImageData && (
            <div
              className={`rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs ${
                isDark
                  ? 'border-neutral-800 bg-neutral-950/60'
                  : 'border-neutral-200 bg-neutral-50'
              }`}
            >
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span className={subtleText}>Threshold</span>
                  <span className="font-mono">{threshold}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={254}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between">
                  <span className={subtleText}>Smoothing</span>
                  <span className="font-mono">{smoothing}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={smoothing}
                  onChange={(e) => setSmoothing(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between">
                  <span className={subtleText}>Despeckle (min px)</span>
                  <span className="font-mono">{despeckle}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={120}
                  value={despeckle}
                  onChange={(e) => setDespeckle(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </label>

              <label className="space-y-1">
                <span className={`block ${subtleText}`}>
                  Max Size ({project.unit})
                </span>
                <input
                  type="number"
                  min={project.unit === 'mm' ? 6 : 0.25}
                  max={project.unit === 'mm' ? 600 : 24}
                  step={project.unit === 'mm' ? 5 : 0.25}
                  value={displaySize}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (!Number.isFinite(num) || num <= 0) return;
                    setMaxSizeIn(
                      Math.max(
                        0.25,
                        Math.min(24, project.unit === 'mm' ? mmToIn(num) : num),
                      ),
                    );
                  }}
                  className={`w-full px-2.5 py-1 rounded border font-mono outline-none ${inputClass}`}
                />
              </label>

              <label className="space-y-1">
                <span className={`block ${subtleText}`}>Layer Name</span>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className={`w-full px-2.5 py-1 rounded border outline-none ${inputClass}`}
                />
              </label>

              <div className="flex items-end justify-between gap-3">
                <label className="flex items-center gap-2 cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={invert}
                    onChange={(e) => setInvert(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>Invert (light on dark)</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span className={subtleText}>Color</span>
                  <input
                    type="color"
                    value={draftColor}
                    onChange={(e) => setDraftColor(e.target.value)}
                    className="w-7 h-6 rounded border border-neutral-600 bg-transparent cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3 border-t flex items-center justify-between gap-2 shrink-0 ${
            isDark ? 'border-neutral-800' : 'border-neutral-200'
          }`}
        >
          <span className={`text-[11px] ${subtleText}`}>
            Output is normalized in inches (96 DPI) with even-odd hole support.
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
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAddToMat}
              disabled={!result}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              Add Cut Path
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
};

export default TraceImageModal;
