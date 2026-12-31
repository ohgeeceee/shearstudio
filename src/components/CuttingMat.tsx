import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import {
  MAT_PRESETS,
  MM_PER_INCH,
  type ShearObject,
} from '../types/shear';
import { useShearStore } from '../store/useShearStore';
import { snapToGrid } from '../geometry/units';
import {
  doBoundsIntersect,
  getEnclosingBounds,
  getObjectBounds,
} from '../geometry/bounds';
import { computeSmartSnap, type SmartGuide } from '../geometry/smartGuides';
import { transformPathData } from '../features/svg-import/parseSvg';

type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se';

interface DragMoveState {
  mode: 'move';
  startClientX: number;
  startClientY: number;
  origins: Array<{ id: string; x: number; y: number }>;
  pxPerIn: number;
}

interface DragResizeState {
  mode: 'resize';
  corner: ResizeCorner;
  id: string;
  startClientX: number;
  startClientY: number;
  originX: number;
  originY: number;
  originW: number;
  originH: number;
  originPathData: string;
  aspectRatio: number;
  pxPerIn: number;
}

interface DragRotateState {
  mode: 'rotate';
  id: string;
  centerClientX: number;
  centerClientY: number;
}

interface DragPanState {
  mode: 'pan';
  startClientX: number;
  startClientY: number;
  originPanX: number;
  originPanY: number;
}

interface DragMarqueeState {
  mode: 'marquee';
  startClientX: number;
  startClientY: number;
  matLeftPx: number;
  matTopPx: number;
  pxPerIn: number;
  additive: boolean;
  initialSelection: string[];
}

type InteractionState =
  | DragMoveState
  | DragResizeState
  | DragRotateState
  | DragPanState
  | DragMarqueeState;

const BASE_PX_PER_IN = 42;
const RULER_SIZE_PX = 24;
const MIN_OBJECT_SIZE_IN = 0.1;

const EMPTY_BOUNDS = () => ({
  minX: Infinity,
  minY: Infinity,
  maxX: -Infinity,
  maxY: -Infinity,
});

const rescalePathData = (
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

const round2 = (n: number): number => Math.round(n * 100) / 100;

export interface CuttingMatProps {
  formattedMatDimensions?: string;
}

export const CuttingMat: React.FC<CuttingMatProps> = ({
  formattedMatDimensions,
}) => {
  const project = useShearStore((state) => state.project);
  const selectedIds = useShearStore((state) => state.selectedIds);
  const viewport = useShearStore((state) => state.viewport);
  const theme = useShearStore((state) => state.theme);
  const setSelectedIds = useShearStore((state) => state.setSelectedIds);
  const clearSelection = useShearStore((state) => state.clearSelection);
  const setViewport = useShearStore((state) => state.setViewport);
  const updateObject = useShearStore((state) => state.updateObject);
  const replaceObjects = useShearStore((state) => state.replaceObjects);

  const isDark = theme === 'dark';
  const mat = MAT_PRESETS[project.matPreset];
  const pxPerIn = BASE_PX_PER_IN;
  const screenPxPerIn = BASE_PX_PER_IN * viewport.zoom;
  const matWidthPx = mat.widthIn * pxPerIn;
  const matHeightPx = mat.heightIn * pxPerIn;
  const dimensionsLabel =
    formattedMatDimensions ?? `${mat.widthIn} in × ${mat.heightIn} in`;

  const [interaction, setInteraction] = useState<InteractionState | null>(null);
  const [liveBadge, setLiveBadge] = useState<string | null>(null);
  const [isSpaceHeld, setIsSpaceHeld] = useState(false);
  const [activeGuides, setActiveGuides] = useState<SmartGuide[]>([]);
  const [marqueeRect, setMarqueeRect] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  const matSurfaceRef = useRef<HTMLDivElement | null>(null);
  const justFinishedMarqueeRef = useRef(false);
  const interactionRef = useRef<InteractionState | null>(null);
  interactionRef.current = interaction;

  // Keep latest live preview delta without spamming undo history until pointerup
  const livePatchesRef = useRef<Map<string, Partial<ShearObject>>>(new Map());
  const [, setPreviewTick] = useState(0);
  const forcePreview = useCallback(() => setPreviewTick((t) => t + 1), []);

  // Track Spacebar for Photoshop-style hand pan
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inInput) return;
      if (e.code === 'Space') {
        setIsSpaceHeld(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpaceHeld(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Global pointermove / pointerup handlers for smooth dragging/resizing/rotating
  useEffect(() => {
    if (!interaction) return;

    const handlePointerMove = (e: PointerEvent) => {
      const current = interactionRef.current;
      if (!current) return;

      if (current.mode === 'pan') {
        const dx = e.clientX - current.startClientX;
        const dy = e.clientY - current.startClientY;
        setViewport({
          panX: current.originPanX + dx,
          panY: current.originPanY + dy,
        });
        return;
      }

      if (current.mode === 'marquee') {
        const localScale = current.pxPerIn / BASE_PX_PER_IN;
        const x1 = (current.startClientX - current.matLeftPx) / localScale;
        const y1 = (current.startClientY - current.matTopPx) / localScale;
        const x2 = (e.clientX - current.matLeftPx) / localScale;
        const y2 = (e.clientY - current.matTopPx) / localScale;
        const rx = Math.min(x1, x2);
        const ry = Math.min(y1, y2);
        const rw = Math.abs(x2 - x1);
        const rh = Math.abs(y2 - y1);
        setMarqueeRect({ x: rx, y: ry, w: rw, h: rh });

        const box = {
          minX: rx / BASE_PX_PER_IN,
          minY: ry / BASE_PX_PER_IN,
          maxX: (rx + rw) / BASE_PX_PER_IN,
          maxY: (ry + rh) / BASE_PX_PER_IN,
          width: rw / BASE_PX_PER_IN,
          height: rh / BASE_PX_PER_IN,
          centerX: (rx + rw / 2) / BASE_PX_PER_IN,
          centerY: (ry + rh / 2) / BASE_PX_PER_IN,
        };

        const hits = useShearStore
          .getState()
          .project.objects.filter(
            (obj) =>
              obj.visible &&
              !obj.locked &&
              doBoundsIntersect(box, getObjectBounds(obj)),
          )
          .map((obj) => obj.id);

        const nextSel = current.additive
          ? Array.from(new Set([...current.initialSelection, ...hits]))
          : hits;
        setSelectedIds(nextSel);
        return;
      }

      if (current.mode === 'move') {
        let dxIn = (e.clientX - current.startClientX) / current.pxPerIn;
        let dyIn = (e.clientY - current.startClientY) / current.pxPerIn;
        const first = current.origins[0];
        if (!first) return;

        const storeState = useShearStore.getState();
        const movingIds = new Set(current.origins.map((o) => o.id));
        const movedPreview = current.origins
          .map((origin) => {
            const origObj = storeState.project.objects.find((o) => o.id === origin.id);
            return origObj
              ? { ...origObj, x: origin.x + dxIn, y: origin.y + dyIn }
              : null;
          })
          .filter((o): o is ShearObject => o !== null);

        let snappedByGuideX = false;
        let snappedByGuideY = false;

        if (!e.altKey && movedPreview.length > 0) {
          const movingBounds = getEnclosingBounds(movedPreview);
          const others = storeState.project.objects.filter(
            (o) => !movingIds.has(o.id),
          );
          if (movingBounds) {
            const snap = computeSmartSnap(
              movingBounds,
              others,
              storeState.project.matPreset,
              0.14,
            );
            if (snap.guides.some((g) => g.axis === 'x')) {
              dxIn += snap.dx;
              snappedByGuideX = true;
            }
            if (snap.guides.some((g) => g.axis === 'y')) {
              dyIn += snap.dy;
              snappedByGuideY = true;
            }
            setActiveGuides(snap.guides);
          }
        } else {
          setActiveGuides([]);
        }

        if (!e.altKey && viewport.snapToGrid && viewport.gridStepIn > 0) {
          if (!snappedByGuideX) {
            dxIn = snapToGrid(first.x + dxIn, viewport.gridStepIn) - first.x;
          }
          if (!snappedByGuideY) {
            dyIn = snapToGrid(first.y + dyIn, viewport.gridStepIn) - first.y;
          }
        }

        const nextPatches = new Map<string, Partial<ShearObject>>();
        for (const origin of current.origins) {
          nextPatches.set(origin.id, {
            x: round2(origin.x + dxIn),
            y: round2(origin.y + dyIn),
          });
        }
        livePatchesRef.current = nextPatches;
        setLiveBadge(
          `X: ${round2(first.x + dxIn).toFixed(2)}"  Y: ${round2(first.y + dyIn).toFixed(2)}"`,
        );
        forcePreview();
        return;
      }

      if (current.mode === 'resize') {
        const dxIn = (e.clientX - current.startClientX) / current.pxPerIn;
        const dyIn = (e.clientY - current.startClientY) / current.pxPerIn;

        let nextX = current.originX;
        let nextY = current.originY;
        let nextW = current.originW;
        let nextH = current.originH;

        if (current.corner.includes('e')) nextW = current.originW + dxIn;
        if (current.corner.includes('w')) {
          nextW = current.originW - dxIn;
          nextX = current.originX + dxIn;
        }
        if (current.corner.includes('s')) nextH = current.originH + dyIn;
        if (current.corner.includes('n')) {
          nextH = current.originH - dyIn;
          nextY = current.originY + dyIn;
        }

        if (e.shiftKey && current.aspectRatio > 0) {
          const scaleW = nextW / current.originW;
          const scaleH = nextH / current.originH;
          const uniformScale = Math.max(
            MIN_OBJECT_SIZE_IN / Math.min(current.originW, current.originH),
            Math.abs(scaleW) > Math.abs(scaleH) ? scaleW : scaleH,
          );
          const lockedW = Math.max(MIN_OBJECT_SIZE_IN, current.originW * uniformScale);
          const lockedH = Math.max(MIN_OBJECT_SIZE_IN, current.originH * uniformScale);
          if (current.corner.includes('w')) {
            nextX = current.originX + (current.originW - lockedW);
          }
          if (current.corner.includes('n')) {
            nextY = current.originY + (current.originH - lockedH);
          }
          nextW = lockedW;
          nextH = lockedH;
        }

        if (nextW < MIN_OBJECT_SIZE_IN) {
          if (current.corner.includes('w')) {
            nextX = current.originX + (current.originW - MIN_OBJECT_SIZE_IN);
          }
          nextW = MIN_OBJECT_SIZE_IN;
        }
        if (nextH < MIN_OBJECT_SIZE_IN) {
          if (current.corner.includes('n')) {
            nextY = current.originY + (current.originH - MIN_OBJECT_SIZE_IN);
          }
          nextH = MIN_OBJECT_SIZE_IN;
        }

        if (viewport.snapToGrid && viewport.gridStepIn > 0 && !e.shiftKey) {
          nextW = Math.max(MIN_OBJECT_SIZE_IN, snapToGrid(nextW, viewport.gridStepIn));
          nextH = Math.max(MIN_OBJECT_SIZE_IN, snapToGrid(nextH, viewport.gridStepIn));
        }

        livePatchesRef.current = new Map([
          [
            current.id,
            {
              x: round2(nextX),
              y: round2(nextY),
              width: round2(nextW),
              height: round2(nextH),
            },
          ],
        ]);
        setLiveBadge(`${round2(nextW).toFixed(2)}" × ${round2(nextH).toFixed(2)}"`);
        forcePreview();
        return;
      }

      if (current.mode === 'rotate') {
        const angleRad = Math.atan2(
          e.clientY - current.centerClientY,
          e.clientX - current.centerClientX,
        );
        let deg = Math.round((angleRad * 180) / Math.PI + 90);
        if (deg > 180) deg -= 360;
        if (deg < -180) deg += 360;
        if (e.shiftKey) {
          deg = Math.round(deg / 15) * 15;
        }

        livePatchesRef.current = new Map([[current.id, { rotation: deg }]]);
        setLiveBadge(`${deg}°`);
        forcePreview();
      }
    };

    const handlePointerUp = () => {
      const current = interactionRef.current;
      const patches = livePatchesRef.current;
      livePatchesRef.current = new Map();
      setInteraction(null);
      setLiveBadge(null);
      setActiveGuides([]);
      if (current?.mode === 'marquee') {
        setMarqueeRect(null);
        justFinishedMarqueeRef.current = true;
        return;
      }

      if (!current || current.mode === 'pan' || patches.size === 0) return;

      const storeState = useShearStore.getState();

      if (current.mode === 'move') {
        const updatedObjects: ShearObject[] = [];
        const removeIds: string[] = [];
        for (const [id, patch] of patches.entries()) {
          const obj = storeState.project.objects.find((o) => o.id === id);
          if (!obj) continue;
          removeIds.push(id);
          updatedObjects.push({ ...obj, ...patch });
        }
        if (updatedObjects.length === 1) {
          updateObject(updatedObjects[0].id, patches.get(updatedObjects[0].id) ?? {});
        } else if (updatedObjects.length > 1) {
          replaceObjects(removeIds, updatedObjects);
        }
        return;
      }

      if (current.mode === 'resize') {
        const patch = patches.get(current.id);
        const obj = storeState.project.objects.find((o) => o.id === current.id);
        if (patch && obj && patch.width !== undefined && patch.height !== undefined) {
          const nextPathData =
            obj.type === 'text'
              ? obj.pathData
              : rescalePathData(
                  current.originPathData,
                  current.originW,
                  current.originH,
                  patch.width,
                  patch.height,
                );
          updateObject(current.id, {
            x: patch.x,
            y: patch.y,
            width: patch.width,
            height: patch.height,
            pathData: nextPathData,
          });
        }
        return;
      }

      if (current.mode === 'rotate') {
        const patch = patches.get(current.id);
        if (patch) {
          updateObject(current.id, patch);
        }
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [
    interaction,
    viewport.snapToGrid,
    viewport.gridStepIn,
    setViewport,
    updateObject,
    replaceObjects,
    setSelectedIds,
    forcePreview,
  ]);

  const handleWheel = (e: React.WheelEvent<HTMLElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      const nextZoom = Math.max(0.25, Math.min(4, Math.round((viewport.zoom + delta) * 100) / 100));
      setViewport({ zoom: nextZoom });
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button === 1 || isSpaceHeld) {
      e.preventDefault();
      setInteraction({
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        originPanX: viewport.panX,
        originPanY: viewport.panY,
      });
    }
  };

  const handleMatPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || isSpaceHeld) {
      handleCanvasPointerDown(e);
      return;
    }
    if (e.button !== 0 || !matSurfaceRef.current) return;
    e.stopPropagation();
    const rect = matSurfaceRef.current.getBoundingClientRect();
    setInteraction({
      mode: 'marquee',
      startClientX: e.clientX,
      startClientY: e.clientY,
      matLeftPx: rect.left,
      matTopPx: rect.top,
      pxPerIn: screenPxPerIn,
      additive: e.shiftKey,
      initialSelection: selectedIds,
    });
  };

  const handleObjectPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    obj: ShearObject,
  ) => {
    e.stopPropagation();
    if (e.button === 1 || isSpaceHeld) {
      handleCanvasPointerDown(e);
      return;
    }

    let nextSelected: string[];
    if (e.shiftKey) {
      nextSelected = selectedIds.includes(obj.id)
        ? selectedIds.filter((id) => id !== obj.id)
        : [...selectedIds, obj.id];
      setSelectedIds(nextSelected);
    } else if (!selectedIds.includes(obj.id)) {
      nextSelected = [obj.id];
      setSelectedIds(nextSelected);
    } else {
      nextSelected = selectedIds;
    }

    if (obj.locked) return;

    const movable = project.objects.filter(
      (item) => nextSelected.includes(item.id) && !item.locked && item.visible,
    );
    if (movable.length === 0) return;

    setInteraction({
      mode: 'move',
      startClientX: e.clientX,
      startClientY: e.clientY,
      origins: movable.map((item) => ({ id: item.id, x: item.x, y: item.y })),
      pxPerIn: screenPxPerIn,
    });
  };

  const handleResizePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    obj: ShearObject,
    corner: ResizeCorner,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    if (obj.locked) return;
    setInteraction({
      mode: 'resize',
      corner,
      id: obj.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: obj.x,
      originY: obj.y,
      originW: obj.width,
      originH: obj.height,
      originPathData: obj.pathData,
      aspectRatio: obj.height > 0 ? obj.width / obj.height : 1,
      pxPerIn: screenPxPerIn,
    });
  };

  const handleRotatePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    obj: ShearObject,
    elementRef: HTMLDivElement | null,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    if (obj.locked || !elementRef) return;
    const rect = elementRef.getBoundingClientRect();
    setInteraction({
      mode: 'rotate',
      id: obj.id,
      centerClientX: rect.left + rect.width / 2,
      centerClientY: rect.top + rect.height / 2,
    });
  };

  const objectRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());

  const sortedObjects = useMemo(
    () => project.objects.slice().sort((a, b) => a.zIndex - b.zIndex),
    [project.objects],
  );

  // Ruler tick arrays synced to project.unit
  const majorTicksX = useMemo(() => {
    if (project.unit === 'mm') {
      const totalMm = mat.widthIn * MM_PER_INCH;
      const ticks: Array<{ posPx: number; label: string }> = [];
      for (let mm = 0; mm <= totalMm; mm += 20) {
        ticks.push({ posPx: (mm / MM_PER_INCH) * pxPerIn, label: String(mm) });
      }
      return ticks;
    }
    return Array.from({ length: Math.floor(mat.widthIn) + 1 }, (_, i) => ({
      posPx: i * pxPerIn,
      label: String(i),
    }));
  }, [mat.widthIn, project.unit, pxPerIn]);

  const majorTicksY = useMemo(() => {
    if (project.unit === 'mm') {
      const totalMm = mat.heightIn * MM_PER_INCH;
      const ticks: Array<{ posPx: number; label: string }> = [];
      for (let mm = 0; mm <= totalMm; mm += 20) {
        ticks.push({ posPx: (mm / MM_PER_INCH) * pxPerIn, label: String(mm) });
      }
      return ticks;
    }
    return Array.from({ length: Math.floor(mat.heightIn) + 1 }, (_, i) => ({
      posPx: i * pxPerIn,
      label: String(i),
    }));
  }, [mat.heightIn, project.unit, pxPerIn]);

  const gridLinesMinor = useMemo(() => {
    const step = Math.max(0.125, viewport.gridStepIn);
    const xs: number[] = [];
    const ys: number[] = [];
    for (let x = step; x < mat.widthIn; x += step) {
      if (Math.abs(x - Math.round(x)) > 1e-4) xs.push(x * pxPerIn);
    }
    for (let y = step; y < mat.heightIn; y += step) {
      if (Math.abs(y - Math.round(y)) > 1e-4) ys.push(y * pxPerIn);
    }
    return { xs, ys };
  }, [mat.widthIn, mat.heightIn, viewport.gridStepIn, pxPerIn]);

  const gridLinesMajor = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let x = 1; x < mat.widthIn; x += 1) xs.push(x * pxPerIn);
    for (let y = 1; y < mat.heightIn; y += 1) ys.push(y * pxPerIn);
    return { xs, ys };
  }, [mat.widthIn, mat.heightIn, pxPerIn]);

  const isSingleSelected = selectedIds.length === 1;

  return (
    <main
      onClick={() => clearSelection()}
      onWheel={handleWheel}
      onPointerDown={handleCanvasPointerDown}
      className={`flex-1 relative overflow-hidden flex items-center justify-center ${
        isDark ? 'bg-neutral-950' : 'bg-neutral-200'
      } ${isSpaceHeld ? 'cursor-grab active:cursor-grabbing' : ''}`}
    >
      {/* Pan / Zoom Artboard Transform Container */}
      <div
        data-testid="mat-wrapper"
        className="relative select-none"
        style={{
          transform: `translate(${viewport.panX}px, ${viewport.panY}px) scale(${viewport.zoom})`,
          transformOrigin: 'center center',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mat Label & Physical Dimensions Bar */}
        <div
          className={`px-2 py-1 mb-1 flex items-center justify-between text-[11px] font-semibold rounded border ${
            isDark
              ? 'bg-neutral-900/90 border-neutral-800 text-neutral-300'
              : 'bg-white/90 border-neutral-300 text-neutral-700'
          }`}
        >
          <span>{mat.label}</span>
          <span data-testid="mat-dimensions" className="font-mono">
            {dimensionsLabel}
          </span>
        </div>

        {/* Corner unit badge + Top Ruler */}
        <div className="flex items-end">
          <div
            style={{ width: RULER_SIZE_PX, height: RULER_SIZE_PX }}
            className={`shrink-0 flex items-center justify-center text-[9px] font-mono uppercase border-t border-l ${
              isDark
                ? 'bg-neutral-900 border-neutral-700 text-neutral-500'
                : 'bg-neutral-100 border-neutral-300 text-neutral-500'
            }`}
          >
            {project.unit}
          </div>

          {/* Horizontal Ruler */}
          <div
            style={{ width: matWidthPx, height: RULER_SIZE_PX }}
            className={`relative border-t border-r border-l overflow-hidden shrink-0 ${
              isDark
                ? 'bg-neutral-900 border-neutral-700 text-neutral-400'
                : 'bg-neutral-100 border-neutral-300 text-neutral-600'
            }`}
          >
            {majorTicksX.map((tick) => (
              <div
                key={`rx-${tick.label}`}
                style={{ left: tick.posPx }}
                className="absolute bottom-0 flex flex-col items-start pointer-events-none"
              >
                <span className="text-[9px] font-mono pl-0.5 leading-none mb-0.5">
                  {tick.label}
                </span>
                <div
                  className={`w-px h-2 ${
                    isDark ? 'bg-neutral-600' : 'bg-neutral-400'
                  }`}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Left Ruler + Cutting Mat Surface */}
        <div className="flex">
          {/* Vertical Ruler */}
          <div
            style={{ width: RULER_SIZE_PX, height: matHeightPx }}
            className={`relative border-l border-b overflow-hidden shrink-0 ${
              isDark
                ? 'bg-neutral-900 border-neutral-700 text-neutral-400'
                : 'bg-neutral-100 border-neutral-300 text-neutral-600'
            }`}
          >
            {majorTicksY.map((tick) => (
              <div
                key={`ry-${tick.label}`}
                style={{ top: tick.posPx }}
                className="absolute right-0 flex items-center pointer-events-none"
              >
                <span className="text-[9px] font-mono pr-0.5 leading-none">
                  {tick.label}
                </span>
                <div
                  className={`h-px w-2 ${
                    isDark ? 'bg-neutral-600' : 'bg-neutral-400'
                  }`}
                />
              </div>
            ))}
          </div>

          {/* Cutting Mat Surface */}
          <div
            ref={matSurfaceRef}
            onPointerDown={handleMatPointerDown}
            onClick={() => {
              if (justFinishedMarqueeRef.current) {
                justFinishedMarqueeRef.current = false;
                return;
              }
              clearSelection();
            }}
            style={{ width: matWidthPx, height: matHeightPx }}
            className={`relative border shadow-2xl overflow-visible ${
              isDark
                ? 'bg-neutral-900 border-neutral-600'
                : 'bg-white border-neutral-400'
            }`}
          >
            {/* Smart Alignment Snap Guides */}
            {activeGuides.map((g, idx) =>
              g.axis === 'x' ? (
                <div
                  key={`sg-x-${idx}-${g.posIn}`}
                  style={{ left: g.posIn * pxPerIn }}
                  className="absolute top-0 bottom-0 w-px bg-pink-500 shadow-[0_0_4px_#ec4899] pointer-events-none z-50"
                  aria-hidden="true"
                />
              ) : (
                <div
                  key={`sg-y-${idx}-${g.posIn}`}
                  style={{ top: g.posIn * pxPerIn }}
                  className="absolute left-0 right-0 h-px bg-pink-500 shadow-[0_0_4px_#ec4899] pointer-events-none z-50"
                  aria-hidden="true"
                />
              ),
            )}

            {/* Marquee Selection Box */}
            {marqueeRect && marqueeRect.w > 2 && marqueeRect.h > 2 && (
              <div
                style={{
                  left: marqueeRect.x,
                  top: marqueeRect.y,
                  width: marqueeRect.w,
                  height: marqueeRect.h,
                }}
                className="absolute border border-emerald-400 bg-emerald-500/15 pointer-events-none z-50"
                aria-hidden="true"
              />
            )}

            {/* Grid Overlay */}
            {viewport.showGrid && (
              <svg
                width={matWidthPx}
                height={matHeightPx}
                className="absolute inset-0 pointer-events-none"
                aria-hidden="true"
              >
                {gridLinesMinor.xs.map((x) => (
                  <line
                    key={`gxm-${x}`}
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={matHeightPx}
                    stroke={isDark ? '#262626' : '#e5e7eb'}
                    strokeWidth={1}
                  />
                ))}
                {gridLinesMinor.ys.map((y) => (
                  <line
                    key={`gym-${y}`}
                    x1={0}
                    y1={y}
                    x2={matWidthPx}
                    y2={y}
                    stroke={isDark ? '#262626' : '#e5e7eb'}
                    strokeWidth={1}
                  />
                ))}
                {gridLinesMajor.xs.map((x) => (
                  <line
                    key={`gx-${x}`}
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={matHeightPx}
                    stroke={isDark ? '#3f3f46' : '#cbd5e1'}
                    strokeWidth={1}
                  />
                ))}
                {gridLinesMajor.ys.map((y) => (
                  <line
                    key={`gy-${y}`}
                    x1={0}
                    y1={y}
                    x2={matWidthPx}
                    y2={y}
                    stroke={isDark ? '#3f3f46' : '#cbd5e1'}
                    strokeWidth={1}
                  />
                ))}
              </svg>
            )}

            {/* Empty mat helper prompt */}
            {sortedObjects.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <p
                  className={`text-xs font-medium px-3 py-1.5 rounded-full border border-dashed ${
                    isDark
                      ? 'border-neutral-700 text-neutral-500 bg-neutral-950/50'
                      : 'border-neutral-300 text-neutral-400 bg-white/70'
                  }`}
                >
                  {mat.label} — Pick a shape, Text, or Import Free SVG on the left
                </p>
              </div>
            )}

            {/* Design Objects */}
            {sortedObjects.map((rawObj) => {
              const livePatch = livePatchesRef.current.get(rawObj.id);
              const obj: ShearObject = livePatch ? { ...rawObj, ...livePatch } : rawObj;
              const isSelected = selectedIds.includes(obj.id);
              const isStrokeOp =
                obj.operation === 'draw' || obj.operation === 'score';
              const safeWidth = Math.max(0.01, obj.width);
              const safeHeight = Math.max(0.01, obj.height);
              const flipX = obj.scaleX < 0 ? -1 : 1;
              const flipY = obj.scaleY < 0 ? -1 : 1;
              const bounds = getObjectBounds(obj);
              const leftPx = bounds.minX * pxPerIn;
              const topPx = bounds.minY * pxPerIn;
              const widthPx = safeWidth * pxPerIn;
              const heightPx = safeHeight * pxPerIn;
              const showHandles = isSelected && isSingleSelected && !obj.locked;

              return (
                <div
                  key={obj.id}
                  ref={(el) => {
                    objectRefs.current.set(obj.id, el);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!e.shiftKey) {
                      setSelectedIds([obj.id]);
                    }
                  }}
                  onPointerDown={(e) => handleObjectPointerDown(e, obj)}
                  title={`${obj.name} (${obj.operation})`}
                  style={{
                    left: `${leftPx}px`,
                    top: `${topPx}px`,
                    width: `${widthPx}px`,
                    height: `${heightPx}px`,
                    opacity: obj.visible ? 1 : 0.18,
                    transform: `rotate(${obj.rotation}deg)`,
                    transformOrigin: 'center center',
                    zIndex: obj.zIndex + 10,
                  }}
                  className={`absolute ${
                    obj.locked ? 'cursor-not-allowed' : 'cursor-move'
                  } ${
                    isSelected
                      ? 'ring-2 ring-emerald-500'
                      : 'hover:ring-1 hover:ring-emerald-400/50'
                  }`}
                >
                  {/* Vector / Text Content (flipped independently of selection handles) */}
                  <div
                    className="w-full h-full pointer-events-none"
                    style={{
                      transform: `scale(${flipX}, ${flipY})`,
                      transformOrigin: 'center center',
                    }}
                  >
                    {obj.type === 'text' && obj.textProps ? (
                      <svg
                        viewBox={`0 0 ${safeWidth} ${safeHeight}`}
                        preserveAspectRatio="xMidYMid meet"
                        className="w-full h-full overflow-visible block"
                        aria-hidden="true"
                      >
                        <text
                          x={
                            obj.textProps.align === 'left'
                              ? 0
                              : obj.textProps.align === 'right'
                                ? safeWidth
                                : safeWidth / 2
                          }
                          y={safeHeight / 2}
                          textAnchor={
                            obj.textProps.align === 'left'
                              ? 'start'
                              : obj.textProps.align === 'right'
                                ? 'end'
                                : 'middle'
                          }
                          dominantBaseline="central"
                          fontFamily={obj.textProps.fontFamily}
                          fontSize={obj.textProps.fontSizeIn}
                          letterSpacing={obj.textProps.letterSpacing}
                          fill={isStrokeOp ? 'none' : obj.color}
                          stroke={isStrokeOp ? obj.color : 'none'}
                          strokeWidth={
                            isStrokeOp
                              ? Math.max(0.015, obj.textProps.fontSizeIn * 0.04)
                              : 0
                          }
                          strokeDasharray={
                            obj.operation === 'score'
                              ? `${obj.textProps.fontSizeIn * 0.12} ${obj.textProps.fontSizeIn * 0.08}`
                              : undefined
                          }
                        >
                          {obj.textProps.text.split('\n').map((line, lineIdx, lines) => (
                            <tspan
                              key={`${obj.id}-l-${lineIdx}`}
                              x={
                                obj.textProps?.align === 'left'
                                  ? 0
                                  : obj.textProps?.align === 'right'
                                    ? safeWidth
                                    : safeWidth / 2
                              }
                              dy={
                                lineIdx === 0
                                  ? `${-((lines.length - 1) * (obj.textProps?.lineHeight ?? 1.15)) / 2}em`
                                  : `${obj.textProps?.lineHeight ?? 1.15}em`
                              }
                            >
                              {line || ' '}
                            </tspan>
                          ))}
                        </text>
                      </svg>
                    ) : (
                      <svg
                        viewBox={`0 0 ${safeWidth} ${safeHeight}`}
                        preserveAspectRatio="none"
                        className="w-full h-full overflow-visible block"
                        aria-hidden="true"
                      >
                        <path
                          d={obj.pathData}
                          fill={isStrokeOp ? 'none' : obj.color}
                          stroke={isStrokeOp ? obj.color : 'none'}
                          strokeWidth={
                            isStrokeOp
                              ? Math.max(safeWidth, safeHeight) * 0.04
                              : 0
                          }
                          strokeDasharray={
                            obj.operation === 'score'
                              ? `${Math.max(safeWidth, safeHeight) * 0.08} ${Math.max(safeWidth, safeHeight) * 0.05}`
                              : undefined
                          }
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </div>

                  {/* Corner Resize Handles + Rotate Handle */}
                  {showHandles && (
                    <>
                      {/* Rotation stalk + handle */}
                      <div className="absolute left-1/2 -top-7 -translate-x-1/2 flex flex-col items-center">
                        <button
                          type="button"
                          aria-label="Rotate object"
                          title="Drag to rotate (Shift snaps to 15°)"
                          onPointerDown={(e) =>
                            handleRotatePointerDown(
                              e,
                              obj,
                              objectRefs.current.get(obj.id) ?? null,
                            )
                          }
                          className="w-5 h-5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white shadow flex items-center justify-center cursor-grab active:cursor-grabbing"
                        >
                          <RotateCw className="w-3 h-3" />
                        </button>
                        <div className="w-px h-2 bg-emerald-500" />
                      </div>

                      {(
                        [
                          { corner: 'nw', pos: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                          { corner: 'ne', pos: '-top-1.5 -right-1.5 cursor-nesw-resize' },
                          { corner: 'sw', pos: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                          { corner: 'se', pos: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                        ] as const
                      ).map(({ corner, pos }) => (
                        <button
                          key={corner}
                          type="button"
                          aria-label={`Resize ${corner}`}
                          title="Drag to resize (Shift keeps aspect ratio)"
                          onPointerDown={(e) => handleResizePointerDown(e, obj, corner)}
                          className={`absolute w-3 h-3 rounded-sm bg-white border-2 border-emerald-500 shadow ${pos}`}
                        />
                      ))}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Drag / Resize / Rotate HUD Readout */}
      {liveBadge && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-neutral-900/90 border border-emerald-500/60 text-emerald-300 font-mono text-[11px] shadow-lg pointer-events-none">
          {liveBadge}
        </div>
      )}
    </main>
  );
};

export default CuttingMat;
