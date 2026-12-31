import React, { useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Circle,
  Combine,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  GripVertical,
  Hexagon,
  Layers,
  Link2,
  Lock,
  PenTool,
  RotateCw,
  Scissors,
  SlidersHorizontal,
  Square,
  Star,
  Trash2,
  Type,
  Unlink2,
  Unlock,
  Wand2,
} from 'lucide-react';
import {
  type AlignMode,
  type BooleanOp,
  type DistributeAxis,
  type ObjectType,
  type OffsetJoinStyle,
  type OperationType,
  type ShearObject,
} from '../types/shear';
import { useShearStore } from '../store/useShearStore';
import {
  alignObjects,
  applyBooleanOp,
  createOffsetObject,
  CURATED_SWATCHES,
  distributeObjects,
  FONT_OPTIONS,
  inToMm,
  mmToIn,
  reorderLayersByDrop,
} from '../geometry';
import { transformPathData } from '../features/svg-import/parseSvg';
import { convertTextObjectToPath } from '../features/trace/textToPath';

const EMPTY_BOUNDS = () => ({
  minX: Infinity,
  minY: Infinity,
  maxX: -Infinity,
  maxY: -Infinity,
});

const rescalePath = (
  pathData: string,
  fromW: number,
  fromH: number,
  toW: number,
  toH: number,
): string => {
  if (fromW <= 0 || fromH <= 0 || toW <= 0 || toH <= 0) return pathData;
  const sx = toW / fromW;
  const sy = toH / fromH;
  if (Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4) return pathData;
  return transformPathData(pathData, [sx, 0, 0, sy, 0, 0], EMPTY_BOUNDS());
};

const getLayerIcon = (type: ObjectType) => {
  switch (type) {
    case 'rect':
    case 'rounded-rect':
      return Square;
    case 'circle':
      return Circle;
    case 'star':
      return Star;
    case 'polygon':
      return Hexagon;
    case 'text':
      return Type;
    case 'path':
    default:
      return PenTool;
  }
};

const round2 = (n: number): number => Math.round(n * 100) / 100;

export const StudioInspector: React.FC = () => {
  const project = useShearStore((state) => state.project);
  const selectedIds = useShearStore((state) => state.selectedIds);
  const theme = useShearStore((state) => state.theme);
  const updateObject = useShearStore((state) => state.updateObject);
  const replaceObjects = useShearStore((state) => state.replaceObjects);
  const duplicateObjects = useShearStore((state) => state.duplicateObjects);
  const removeObjects = useShearStore((state) => state.removeObjects);
  const reorderObject = useShearStore((state) => state.reorderObject);
  const setSelectedIds = useShearStore((state) => state.setSelectedIds);

  const [lockAspect, setLockAspect] = useState(true);
  const [offsetDistanceIn, setOffsetDistanceIn] = useState(0.15);
  const [offsetJoin, setOffsetJoin] = useState<OffsetJoinStyle>('round');
  const [offsetColor, setOffsetColor] = useState('#f8fafc');
  const [effectError, setEffectError] = useState<string | null>(null);
  const [draggedLayerId, setDraggedLayerId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const isDark = theme === 'dark';

  const selectedObjects = project.objects.filter((obj) =>
    selectedIds.includes(obj.id),
  );
  const unlockedSelected = selectedObjects.filter((obj) => !obj.locked);
  const vectorUnlocked = unlockedSelected.filter((obj) => obj.type !== 'text');
  const activeObj = selectedObjects.length === 1 ? selectedObjects[0] : null;
  const unit = project.unit;

  const toDisplay = (inches: number): number =>
    unit === 'mm' ? Number(inToMm(inches).toFixed(1)) : Number(inches.toFixed(2));
  const fromDisplay = (val: number): number =>
    unit === 'mm' ? mmToIn(val) : val;

  const handleConvertTextToPath = () => {
    if (!activeObj || activeObj.type !== 'text' || activeObj.locked) return;
    try {
      setEffectError(null);
      const vectorObj = convertTextObjectToPath(activeObj);
      replaceObjects([activeObj.id], [vectorObj]);
    } catch (err) {
      setEffectError(
        err instanceof Error ? err.message : 'Could not convert text to path.',
      );
    }
  };

  const handleLayerDrop = (targetId: string) => {
    if (draggedLayerId && draggedLayerId !== targetId) {
      const reordered = reorderLayersByDrop(
        project.objects,
        draggedLayerId,
        targetId,
      );
      replaceObjects(
        project.objects.map((o) => o.id),
        reordered,
      );
    }
    setDraggedLayerId(null);
    setDropTargetId(null);
  };

  const handleAlign = (mode: AlignMode) => {
    if (unlockedSelected.length === 0) return;
    setEffectError(null);
    const aligned = alignObjects(unlockedSelected, mode, project.matPreset);
    replaceObjects(
      unlockedSelected.map((o) => o.id),
      aligned,
    );
  };

  const handleDistribute = (axis: DistributeAxis) => {
    if (unlockedSelected.length < 3) return;
    setEffectError(null);
    const distributed = distributeObjects(unlockedSelected, axis);
    replaceObjects(
      unlockedSelected.map((o) => o.id),
      distributed,
    );
  };

  const handleBoolean = (op: BooleanOp) => {
    if (vectorUnlocked.length < 2) return;
    try {
      setEffectError(null);
      const result = applyBooleanOp(vectorUnlocked, op);
      replaceObjects(
        vectorUnlocked.map((o) => o.id),
        [result],
      );
    } catch (err) {
      setEffectError(
        err instanceof Error ? err.message : 'Boolean operation failed.',
      );
    }
  };

  const handleApplyOffset = () => {
    if (!activeObj || activeObj.locked || activeObj.type === 'text') return;
    try {
      setEffectError(null);
      const offsetObj = createOffsetObject(
        activeObj,
        { distanceIn: offsetDistanceIn, joinStyle: offsetJoin },
        { color: offsetColor },
      );
      replaceObjects(
        [activeObj.id],
        offsetDistanceIn > 0 ? [offsetObj, activeObj] : [activeObj, offsetObj],
      );
      setSelectedIds([offsetObj.id]);
    } catch (err) {
      setEffectError(
        err instanceof Error ? err.message : 'Offset operation failed.',
      );
    }
  };

  const handleBulkUpdate = (patch: Partial<ShearObject>) => {
    if (unlockedSelected.length === 0) return;
    const next = unlockedSelected.map((obj) => ({ ...obj, ...patch }));
    replaceObjects(
      unlockedSelected.map((o) => o.id),
      next,
    );
  };

  const handleDimensionChange = (
    obj: ShearObject,
    field: 'width' | 'height',
    rawDisplayVal: string,
  ) => {
    const parsed = Number(rawDisplayVal);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const nextVal = Math.max(0.1, round2(fromDisplay(parsed)));

    let nextW = obj.width;
    let nextH = obj.height;
    if (field === 'width') {
      nextW = nextVal;
      if (lockAspect && obj.width > 0) {
        nextH = Math.max(0.1, round2(obj.height * (nextW / obj.width)));
      }
    } else {
      nextH = nextVal;
      if (lockAspect && obj.height > 0) {
        nextW = Math.max(0.1, round2(obj.width * (nextH / obj.height)));
      }
    }

    updateObject(obj.id, {
      width: nextW,
      height: nextH,
      pathData:
        obj.type === 'text'
          ? obj.pathData
          : rescalePath(obj.pathData, obj.width, obj.height, nextW, nextH),
    });
  };

  const handlePositionChange = (
    obj: ShearObject,
    field: 'x' | 'y',
    rawDisplayVal: string,
  ) => {
    const parsed = Number(rawDisplayVal);
    if (!Number.isFinite(parsed)) return;
    updateObject(obj.id, { [field]: round2(fromDisplay(parsed)) });
  };

  const sectionBorder = isDark ? 'border-neutral-800' : 'border-neutral-200';
  const mutedText = isDark ? 'text-neutral-400' : 'text-neutral-600';
  const inputClass = isDark
    ? 'bg-neutral-950 border-neutral-700 text-neutral-100 focus:border-emerald-500'
    : 'bg-neutral-50 border-neutral-300 text-neutral-900 focus:border-emerald-600';
  const iconBtnClass = isDark
    ? 'hover:bg-neutral-800 text-neutral-300 hover:text-white disabled:opacity-30'
    : 'hover:bg-neutral-200 text-neutral-700 disabled:opacity-30';

  const alignButtons: Array<{
    mode: AlignMode;
    label: string;
    Icon: React.FC<{ className?: string }>;
  }> = [
    { mode: 'left', label: 'Align Left', Icon: AlignStartHorizontal },
    { mode: 'center-h', label: 'Align Center Horizontally', Icon: AlignCenterHorizontal },
    { mode: 'right', label: 'Align Right', Icon: AlignEndHorizontal },
    { mode: 'top', label: 'Align Top', Icon: AlignStartVertical },
    { mode: 'center-v', label: 'Align Center Vertically', Icon: AlignCenterVertical },
    { mode: 'bottom', label: 'Align Bottom', Icon: AlignEndVertical },
    { mode: 'center-mat', label: 'Center on Mat', Icon: Crosshair },
  ];

  return (
    <aside
      className={`w-72 border-l flex flex-col shrink-0 overflow-hidden ${
        isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-white border-neutral-300'
      }`}
    >
      {/* Align & Distribute Bar */}
      <div className={`px-3 py-2 border-b ${sectionBorder}`}>
        <div className="flex items-center justify-between mb-1.5">
          <span className={`text-[10px] font-semibold uppercase tracking-wider ${mutedText}`}>
            Align &amp; Distribute
          </span>
        </div>
        <div className="flex items-center justify-between gap-0.5">
          {alignButtons.map(({ mode, label, Icon }) => {
            const disabled =
              mode === 'center-mat'
                ? unlockedSelected.length < 1
                : unlockedSelected.length < 2;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => handleAlign(mode)}
                disabled={disabled}
                title={label}
                aria-label={label}
                className={`p-1.5 rounded transition-colors ${iconBtnClass}`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleDistribute('horizontal')}
            disabled={unlockedSelected.length < 3}
            title="Distribute Horizontally (3+ selected)"
            aria-label="Distribute Horizontally"
            className={`p-1.5 rounded transition-colors ${iconBtnClass}`}
          >
            <AlignHorizontalDistributeCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleDistribute('vertical')}
            disabled={unlockedSelected.length < 3}
            title="Distribute Vertically (3+ selected)"
            aria-label="Distribute Vertically"
            className={`p-1.5 rounded transition-colors ${iconBtnClass}`}
          >
            <AlignVerticalDistributeCenter className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Boolean Combine Bar */}
      <div className={`px-3 py-2 border-b ${sectionBorder}`}>
        <div className="flex items-center justify-between mb-1.5">
          <span className={`text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1 ${mutedText}`}>
            <Combine className="w-3 h-3" />
            Combine Paths
          </span>
          <span className={`text-[9px] font-mono ${mutedText}`}>
            {vectorUnlocked.length >= 2 ? `${vectorUnlocked.length} shapes` : '2+ shapes'}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { op: 'weld', label: 'Weld', title: 'Union (Weld overlapping shapes)' },
              { op: 'slice', label: 'Slice', title: 'Subtract top shape(s) from bottom' },
              { op: 'intersect', label: 'Overlap', title: 'Keep only overlapping area (Intersect)' },
              { op: 'exclude', label: 'Exclude', title: 'Remove overlapping area (XOR)' },
            ] as const
          ).map(({ op, label, title }) => (
            <button
              key={op}
              type="button"
              disabled={vectorUnlocked.length < 2}
              onClick={() => handleBoolean(op)}
              title={title}
              aria-label={`Combine ${label}`}
              className={`py-1 rounded border text-[10px] font-semibold transition-colors disabled:opacity-30 ${
                isDark
                  ? 'border-neutral-700 bg-neutral-950 text-neutral-300 hover:border-emerald-500 hover:text-emerald-300'
                  : 'border-neutral-300 bg-neutral-50 text-neutral-700 hover:border-emerald-600 hover:text-emerald-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {effectError && (
          <p
            role="alert"
            className={`mt-1.5 text-[10px] leading-snug ${
              isDark ? 'text-red-300' : 'text-red-700'
            }`}
          >
            {effectError}
          </p>
        )}
      </div>

      {/* Properties Inspector */}
      <div className={`border-b overflow-y-auto max-h-[54%] ${sectionBorder}`}>
        <div className={`px-3 py-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider ${mutedText}`}>
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Properties</span>
          </div>
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => duplicateObjects(selectedIds)}
                title="Duplicate Selected (Ctrl+D)"
                aria-label="Duplicate Selected"
                className={`p-1 rounded ${iconBtnClass}`}
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  removeObjects(unlockedSelected.map((o) => o.id))
                }
                disabled={unlockedSelected.length === 0}
                title="Delete Selected (Del)"
                aria-label="Delete Selected"
                className="p-1 rounded hover:text-red-400 disabled:opacity-30"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {activeObj ? (
          <div className="px-3 pb-3 space-y-3 text-xs">
            {/* Layer Name */}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                aria-label="Layer name"
                value={activeObj.name}
                onChange={(e) =>
                  updateObject(activeObj.id, { name: e.target.value })
                }
                className={`flex-1 px-2 py-1 rounded border text-xs outline-none ${inputClass}`}
              />
              <button
                type="button"
                onClick={() =>
                  updateObject(activeObj.id, { visible: !activeObj.visible })
                }
                title={activeObj.visible ? 'Hide layer' : 'Show layer'}
                aria-label="Toggle active layer visibility"
                className={`p-1.5 rounded border ${
                  isDark ? 'border-neutral-700' : 'border-neutral-300'
                } ${iconBtnClass}`}
              >
                {activeObj.visible ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  updateObject(activeObj.id, { locked: !activeObj.locked })
                }
                title={activeObj.locked ? 'Unlock layer' : 'Lock layer'}
                aria-label="Toggle active layer lock"
                className={`p-1.5 rounded border ${
                  isDark ? 'border-neutral-700' : 'border-neutral-300'
                } ${iconBtnClass}`}
              >
                {activeObj.locked ? (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Unlock className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {/* Position X / Y */}
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <span className={`text-[10px] ${mutedText}`}>X ({unit})</span>
                <input
                  type="number"
                  step={unit === 'mm' ? 1 : 0.1}
                  disabled={activeObj.locked}
                  value={toDisplay(activeObj.x)}
                  onChange={(e) =>
                    handlePositionChange(activeObj, 'x', e.target.value)
                  }
                  className={`w-full px-2 py-1 rounded border text-xs font-mono outline-none disabled:opacity-50 ${inputClass}`}
                />
              </label>
              <label className="space-y-0.5">
                <span className={`text-[10px] ${mutedText}`}>Y ({unit})</span>
                <input
                  type="number"
                  step={unit === 'mm' ? 1 : 0.1}
                  disabled={activeObj.locked}
                  value={toDisplay(activeObj.y)}
                  onChange={(e) =>
                    handlePositionChange(activeObj, 'y', e.target.value)
                  }
                  className={`w-full px-2 py-1 rounded border text-xs font-mono outline-none disabled:opacity-50 ${inputClass}`}
                />
              </label>
            </div>

            {/* Size W / H + Aspect Lock */}
            <div className="flex items-end gap-1.5">
              <label className="flex-1 space-y-0.5">
                <span className={`text-[10px] ${mutedText}`}>W ({unit})</span>
                <input
                  type="number"
                  step={unit === 'mm' ? 1 : 0.1}
                  min={unit === 'mm' ? 2.5 : 0.1}
                  disabled={activeObj.locked}
                  value={toDisplay(activeObj.width)}
                  onChange={(e) =>
                    handleDimensionChange(activeObj, 'width', e.target.value)
                  }
                  className={`w-full px-2 py-1 rounded border text-xs font-mono outline-none disabled:opacity-50 ${inputClass}`}
                />
              </label>
              <button
                type="button"
                onClick={() => setLockAspect((v) => !v)}
                title={lockAspect ? 'Aspect ratio locked' : 'Aspect ratio unlocked'}
                aria-label="Toggle aspect ratio lock"
                aria-pressed={lockAspect}
                className={`p-1.5 mb-0.5 rounded border ${
                  lockAspect
                    ? 'border-emerald-500/60 text-emerald-400 bg-emerald-500/10'
                    : isDark
                      ? 'border-neutral-700 text-neutral-400'
                      : 'border-neutral-300 text-neutral-600'
                }`}
              >
                {lockAspect ? (
                  <Link2 className="w-3.5 h-3.5" />
                ) : (
                  <Unlink2 className="w-3.5 h-3.5" />
                )}
              </button>
              <label className="flex-1 space-y-0.5">
                <span className={`text-[10px] ${mutedText}`}>H ({unit})</span>
                <input
                  type="number"
                  step={unit === 'mm' ? 1 : 0.1}
                  min={unit === 'mm' ? 2.5 : 0.1}
                  disabled={activeObj.locked}
                  value={toDisplay(activeObj.height)}
                  onChange={(e) =>
                    handleDimensionChange(activeObj, 'height', e.target.value)
                  }
                  className={`w-full px-2 py-1 rounded border text-xs font-mono outline-none disabled:opacity-50 ${inputClass}`}
                />
              </label>
            </div>

            {/* Rotation + Flip H/V */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-[10px] ${mutedText}`}>Rotate &amp; Flip</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={activeObj.locked}
                    onClick={() => {
                      const next = ((activeObj.rotation + 90 + 180) % 360) - 180;
                      updateObject(activeObj.id, { rotation: next });
                    }}
                    title="Rotate +90°"
                    aria-label="Rotate 90 degrees"
                    className={`p-1 rounded border ${
                      isDark ? 'border-neutral-700' : 'border-neutral-300'
                    } ${iconBtnClass}`}
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={activeObj.locked}
                    onClick={() =>
                      updateObject(activeObj.id, {
                        scaleX: activeObj.scaleX * -1,
                      })
                    }
                    title="Flip Horizontal"
                    aria-label="Flip Horizontal"
                    className={`p-1 rounded border ${
                      activeObj.scaleX < 0
                        ? 'border-emerald-500 text-emerald-400 bg-emerald-500/10'
                        : isDark
                          ? 'border-neutral-700'
                          : 'border-neutral-300'
                    } ${iconBtnClass}`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={activeObj.locked}
                    onClick={() =>
                      updateObject(activeObj.id, {
                        scaleY: activeObj.scaleY * -1,
                      })
                    }
                    title="Flip Vertical"
                    aria-label="Flip Vertical"
                    className={`p-1 rounded border ${
                      activeObj.scaleY < 0
                        ? 'border-emerald-500 text-emerald-400 bg-emerald-500/10'
                        : isDark
                          ? 'border-neutral-700'
                          : 'border-neutral-300'
                    } ${iconBtnClass}`}
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={-180}
                  max={180}
                  disabled={activeObj.locked}
                  value={activeObj.rotation}
                  aria-label="Rotation slider"
                  onChange={(e) =>
                    updateObject(activeObj.id, {
                      rotation: Number(e.target.value),
                    })
                  }
                  className="flex-1 accent-emerald-500"
                />
                <input
                  type="number"
                  min={-180}
                  max={180}
                  disabled={activeObj.locked}
                  value={activeObj.rotation}
                  aria-label="Rotation degrees"
                  onChange={(e) =>
                    updateObject(activeObj.id, {
                      rotation: Math.max(
                        -180,
                        Math.min(180, Number(e.target.value) || 0),
                      ),
                    })
                  }
                  className={`w-14 px-1.5 py-0.5 rounded border text-xs font-mono text-right outline-none disabled:opacity-50 ${inputClass}`}
                />
              </div>
            </div>

            {/* Operation */}
            <div className="space-y-1">
              <span className={`text-[10px] block ${mutedText}`}>Operation</span>
              <div
                className={`grid grid-cols-3 rounded border overflow-hidden text-[11px] font-semibold ${
                  isDark ? 'border-neutral-700' : 'border-neutral-300'
                }`}
              >
                {(['cut', 'draw', 'score'] as OperationType[]).map((op) => (
                  <button
                    key={op}
                    type="button"
                    disabled={activeObj.locked}
                    onClick={() => updateObject(activeObj.id, { operation: op })}
                    className={`py-1 uppercase transition-colors ${
                      activeObj.operation === op
                        ? 'bg-emerald-600 text-white'
                        : isDark
                          ? 'bg-neutral-950 text-neutral-400 hover:text-white'
                          : 'bg-neutral-100 text-neutral-600 hover:text-black'
                    }`}
                  >
                    {op}
                  </button>
                ))}
              </div>
            </div>

            {/* Color & Curated Vinyl Swatches */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`text-[10px] ${mutedText}`}>Color</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span className="font-mono text-[10px] uppercase">
                    {activeObj.color}
                  </span>
                  <input
                    type="color"
                    disabled={activeObj.locked}
                    aria-label="Object color"
                    value={activeObj.color}
                    onChange={(e) =>
                      updateObject(activeObj.id, { color: e.target.value })
                    }
                    className="w-6 h-5 rounded border border-neutral-600 bg-transparent cursor-pointer"
                  />
                </label>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {CURATED_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    disabled={activeObj.locked}
                    title={swatch.name}
                    aria-label={`Color ${swatch.name}`}
                    onClick={() =>
                      updateObject(activeObj.id, { color: swatch.hex })
                    }
                    style={{ backgroundColor: swatch.hex }}
                    className={`h-5 rounded border transition-transform hover:scale-105 ${
                      activeObj.color.toLowerCase() === swatch.hex
                        ? 'ring-2 ring-emerald-400 border-white'
                        : 'border-neutral-600/60'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Offset / Sticker Border (for vector layers) */}
            {activeObj.type !== 'text' && (
              <div className={`pt-2 border-t space-y-2 ${sectionBorder}`}>
                <span className={`text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1 ${mutedText}`}>
                  <Scissors className="w-3 h-3" />
                  Offset / Sticker Border
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className={`text-[10px] ${mutedText}`}>
                      Distance ({unit})
                    </span>
                    <input
                      type="number"
                      step={unit === 'mm' ? 1 : 0.05}
                      min={unit === 'mm' ? -25 : -1}
                      max={unit === 'mm' ? 50 : 2}
                      disabled={activeObj.locked}
                      aria-label="Offset distance"
                      value={toDisplay(offsetDistanceIn)}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isFinite(val)) return;
                        setOffsetDistanceIn(Math.max(-1, Math.min(2, fromDisplay(val))));
                      }}
                      className={`w-full px-2 py-1 rounded border text-xs font-mono outline-none disabled:opacity-50 ${inputClass}`}
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className={`text-[10px] ${mutedText}`}>Corner</span>
                    <select
                      disabled={activeObj.locked}
                      aria-label="Offset corner style"
                      value={offsetJoin}
                      onChange={(e) =>
                        setOffsetJoin(e.target.value as OffsetJoinStyle)
                      }
                      className={`w-full px-2 py-1 rounded border text-xs outline-none disabled:opacity-50 ${inputClass}`}
                    >
                      <option value="round">Round</option>
                      <option value="miter">Miter</option>
                      <option value="bevel">Bevel</option>
                    </select>
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="color"
                      disabled={activeObj.locked}
                      aria-label="Offset border color"
                      value={offsetColor}
                      onChange={(e) => setOffsetColor(e.target.value)}
                      className="w-6 h-6 rounded border border-neutral-600 bg-transparent cursor-pointer"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={activeObj.locked || Math.abs(offsetDistanceIn) < 0.01}
                    onClick={handleApplyOffset}
                    aria-label="Add Offset Border"
                    className="flex-1 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white transition-colors"
                  >
                    {offsetDistanceIn >= 0 ? 'Add Sticker Offset' : 'Create Inset'}
                  </button>
                </div>
              </div>
            )}

            {/* Text Properties (only for editable text layers) */}
            {activeObj.type === 'text' && activeObj.textProps && (
              <div className={`pt-2 border-t space-y-2 ${sectionBorder}`}>
                <span className={`text-[10px] font-semibold uppercase tracking-wider block ${mutedText}`}>
                  Text Style
                </span>
                <textarea
                  rows={2}
                  disabled={activeObj.locked}
                  aria-label="Text content"
                  value={activeObj.textProps.text}
                  onChange={(e) =>
                    updateObject(activeObj.id, {
                      textProps: {
                        ...activeObj.textProps!,
                        text: e.target.value,
                      },
                    })
                  }
                  className={`w-full px-2 py-1 rounded border text-xs outline-none resize-y ${inputClass}`}
                />
                <select
                  disabled={activeObj.locked}
                  aria-label="Font family"
                  value={activeObj.textProps.fontFamily}
                  onChange={(e) =>
                    updateObject(activeObj.id, {
                      textProps: {
                        ...activeObj.textProps!,
                        fontFamily: e.target.value,
                      },
                    })
                  }
                  className={`w-full px-2 py-1 rounded border text-xs outline-none ${inputClass}`}
                >
                  {FONT_OPTIONS.map((font) => (
                    <option key={font.label} value={font.value}>
                      {font.label}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className={`text-[10px] ${mutedText}`}>Size ({unit})</span>
                    <input
                      type="number"
                      step={unit === 'mm' ? 1 : 0.1}
                      min={unit === 'mm' ? 3 : 0.12}
                      disabled={activeObj.locked}
                      value={toDisplay(activeObj.textProps.fontSizeIn)}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isFinite(val) || val <= 0) return;
                        updateObject(activeObj.id, {
                          textProps: {
                            ...activeObj.textProps!,
                            fontSizeIn: Math.max(0.1, fromDisplay(val)),
                          },
                        });
                      }}
                      className={`w-full px-2 py-1 rounded border text-xs font-mono outline-none ${inputClass}`}
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className={`text-[10px] ${mutedText}`}>Tracking</span>
                    <input
                      type="number"
                      step={0.02}
                      disabled={activeObj.locked}
                      value={activeObj.textProps.letterSpacing}
                      onChange={(e) =>
                        updateObject(activeObj.id, {
                          textProps: {
                            ...activeObj.textProps!,
                            letterSpacing: Number(e.target.value) || 0,
                          },
                        })
                      }
                      className={`w-full px-2 py-1 rounded border text-xs font-mono outline-none ${inputClass}`}
                    />
                  </label>
                </div>
                <div
                  className={`grid grid-cols-3 rounded border overflow-hidden text-[10px] font-semibold ${
                    isDark ? 'border-neutral-700' : 'border-neutral-300'
                  }`}
                >
                  {(['left', 'center', 'right'] as const).map((align) => (
                    <button
                      key={align}
                      type="button"
                      disabled={activeObj.locked}
                      onClick={() =>
                        updateObject(activeObj.id, {
                          textProps: { ...activeObj.textProps!, align },
                        })
                      }
                      className={`py-1 uppercase ${
                        activeObj.textProps?.align === align
                          ? 'bg-emerald-600 text-white'
                          : isDark
                            ? 'bg-neutral-950 text-neutral-400 hover:text-white'
                            : 'bg-neutral-100 text-neutral-600'
                      }`}
                    >
                      {align}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={activeObj.locked}
                  onClick={handleConvertTextToPath}
                  aria-label="Convert Text to Vector Path"
                  title="Outline text into vector cut paths for Weld, Slice, Offset, and G-code"
                  className="w-full py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Convert Text to Path
                </button>
              </div>
            )}
          </div>
        ) : selectedObjects.length > 1 ? (
          <div className="px-3 pb-3 space-y-2.5 text-xs">
            <p className={`font-medium ${isDark ? 'text-neutral-200' : 'text-neutral-800'}`}>
              {selectedObjects.length} layers selected
            </p>
            <div className="grid grid-cols-3 rounded border overflow-hidden text-[11px] font-semibold border-neutral-700">
              {(['cut', 'draw', 'score'] as OperationType[]).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => handleBulkUpdate({ operation: op })}
                  className={`py-1 uppercase ${
                    isDark
                      ? 'bg-neutral-950 text-neutral-300 hover:bg-emerald-600 hover:text-white'
                      : 'bg-neutral-100 text-neutral-700 hover:bg-emerald-600 hover:text-white'
                  }`}
                >
                  {op}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {CURATED_SWATCHES.map((swatch) => (
                <button
                  key={swatch.hex}
                  type="button"
                  title={swatch.name}
                  onClick={() => handleBulkUpdate({ color: swatch.hex })}
                  style={{ backgroundColor: swatch.hex }}
                  className="h-5 rounded border border-neutral-600/60 hover:scale-105 transition-transform"
                />
              ))}
            </div>
          </div>
        ) : (
          <p className={`px-3 pb-3 text-[11px] ${mutedText}`}>
            Select a layer on the mat or in the Layers list to edit position, size, rotation, color, or cut operation.
          </p>
        )}
      </div>

      {/* Layers Header + Z-order Controls */}
      <div className={`px-3 py-2 border-b flex items-center justify-between ${sectionBorder}`}>
        <div className={`flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider ${mutedText}`}>
          <Layers className="w-3.5 h-3.5" />
          <span>Layers ({project.objects.length})</span>
        </div>
        {activeObj && (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => reorderObject(activeObj.id, 'back')}
              title="Send to Back"
              aria-label="Send to Back"
              className={`p-1 rounded ${iconBtnClass}`}
            >
              <ArrowDownToLine className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => reorderObject(activeObj.id, 'down')}
              title="Send Backward"
              aria-label="Send Backward"
              className={`p-1 rounded ${iconBtnClass}`}
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => reorderObject(activeObj.id, 'up')}
              title="Bring Forward"
              aria-label="Bring Forward"
              className={`p-1 rounded ${iconBtnClass}`}
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => reorderObject(activeObj.id, 'front')}
              title="Bring to Front"
              aria-label="Bring to Front"
              className={`p-1 rounded ${iconBtnClass}`}
            >
              <ArrowUpToLine className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Layers Stack */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {project.objects.length === 0 ? (
          <div className="text-center py-6 text-neutral-500 text-xs">
            No layers yet.
            <br />
            Add a shape, Text, or import an SVG.
          </div>
        ) : (
          project.objects
            .slice()
            .sort((a, b) => b.zIndex - a.zIndex)
            .map((obj) => {
              const isSelected = selectedIds.includes(obj.id);
              const isDropTarget =
                dropTargetId === obj.id && draggedLayerId !== obj.id;
              const Icon = getLayerIcon(obj.type);
              return (
                <div
                  key={obj.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggedLayerId(obj.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', obj.id);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dropTargetId !== obj.id) setDropTargetId(obj.id);
                  }}
                  onDragLeave={() => {
                    if (dropTargetId === obj.id) setDropTargetId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleLayerDrop(obj.id);
                  }}
                  onDragEnd={() => {
                    setDraggedLayerId(null);
                    setDropTargetId(null);
                  }}
                  onClick={(e) => {
                    if (e.shiftKey) {
                      setSelectedIds(
                        isSelected
                          ? selectedIds.filter((id) => id !== obj.id)
                          : [...selectedIds, obj.id],
                      );
                    } else {
                      setSelectedIds([obj.id]);
                    }
                  }}
                  className={`px-1.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
                    draggedLayerId === obj.id ? 'opacity-40' : ''
                  } ${
                    isDropTarget
                      ? 'ring-2 ring-emerald-400'
                      : isSelected
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                        : isDark
                          ? 'hover:bg-neutral-800 text-neutral-300 border border-transparent'
                          : 'hover:bg-neutral-100 text-neutral-700 border border-transparent'
                  }`}
                >
                  <GripVertical className="w-3 h-3 shrink-0 opacity-40 cursor-grab active:cursor-grabbing" />
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0 border border-black/20"
                    style={{ backgroundColor: obj.color }}
                  />
                  <Icon className="w-3 h-3 shrink-0 opacity-70" />
                  <span className="truncate flex-1">{obj.name}</span>
                  <span className={`text-[9px] uppercase font-mono shrink-0 ${mutedText}`}>
                    {obj.operation}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateObject(obj.id, { visible: !obj.visible });
                    }}
                    title={obj.visible ? 'Hide layer' : 'Show layer'}
                    aria-label={`Toggle visibility for ${obj.name}`}
                    className="p-0.5 rounded hover:text-emerald-400"
                  >
                    {obj.visible ? (
                      <Eye className="w-3 h-3 opacity-70" />
                    ) : (
                      <EyeOff className="w-3 h-3 text-amber-400" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateObject(obj.id, { locked: !obj.locked });
                    }}
                    title={obj.locked ? 'Unlock layer' : 'Lock layer'}
                    aria-label={`Toggle lock for ${obj.name}`}
                    className="p-0.5 rounded hover:text-emerald-400"
                  >
                    {obj.locked ? (
                      <Lock className="w-3 h-3 text-amber-400" />
                    ) : (
                      <Unlock className="w-3 h-3 opacity-40 hover:opacity-100" />
                    )}
                  </button>
                </div>
              );
            })
        )}
      </div>
    </aside>
  );
};

export default StudioInspector;
