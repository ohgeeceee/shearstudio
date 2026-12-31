import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type {
  ShearProject,
  ViewportState,
} from '../types/shear';
import { snapToGrid } from '../geometry/units';
import { ObjectRenderer } from './ObjectRenderer';

interface MatStageProps {
  project: ShearProject;
  selectedIds: string[];
  viewport: ViewportState;
  onSelect: (ids: string[]) => void;
  onMove: (ids: string[], positions: Map<string, { x: number; y: number }>) => void;
  onSetViewport: (patch: Partial<ViewportState>) => void;
  onCursor: (x: number | null, y: number | null) => void;
}

type DragKind = 'move' | 'pan';

interface MoveDrag {
  ids: string[];
  orig: Map<string, { x: number; y: number }>;
  startInch: { x: number; y: number };
  dx: number;
  dy: number;
  moved: boolean;
}

export function MatStage({
  project,
  selectedIds,
  viewport,
  onSelect,
  onMove,
  onSetViewport,
  onCursor,
}: MatStageProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const moveRef = useRef<MoveDrag | null>(null);
  const panRef = useRef<{
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    pxPerInch: number;
  } | null>(null);
  const [dragActive, setDragActive] = useState<DragKind | null>(null);
  const [dragOffset, setDragOffset] = useState({ dx: 0, dy: 0, moved: false });

  const mat = project.matPreset === 'joy-4.5x12'
    ? { widthIn: 4.5, heightIn: 12 }
    : project.matPreset === '12x24'
      ? { widthIn: 12, heightIn: 24 }
      : { widthIn: 12, heightIn: 12 };
  const step = viewport.snapToGrid ? viewport.gridStepIn : 0;

  const toInches = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const point = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: point.x, y: point.y };
  };

  useEffect(() => {
    if (!dragActive) return;

    const handlePointerMove = (event: MouseEvent) => {
      if (dragActive === 'move') {
        const drag = moveRef.current;
        if (!drag) return;
        const point = toInches(event.clientX, event.clientY);
        if (!point) return;
        let dx = point.x - drag.startInch.x;
        let dy = point.y - drag.startInch.y;
        if (step > 0) {
          dx = snapToGrid(dx, step);
          dy = snapToGrid(dy, step);
        }
        drag.dx = dx;
        drag.dy = dy;
        drag.moved = Math.hypot(dx, dy) > 1e-4;
        setDragOffset({ dx, dy, moved: drag.moved });
        return;
      }

      const pan = panRef.current;
      if (!pan) return;
      onSetViewport({
        panX: pan.startPanX + (event.clientX - pan.startClientX) / pan.pxPerInch,
        panY: pan.startPanY + (event.clientY - pan.startClientY) / pan.pxPerInch,
      });
    };

    const finish = () => {
      if (dragActive === 'move') {
        const drag = moveRef.current;
        if (drag?.moved) {
          const positions = new Map<string, { x: number; y: number }>();
          for (const [id, origin] of drag.orig) {
            positions.set(id, { x: origin.x + drag.dx, y: origin.y + drag.dy });
          }
          onMove(drag.ids, positions);
        }
        moveRef.current = null;
      }
      panRef.current = null;
      setDragActive(null);
      setDragOffset({ dx: 0, dy: 0, moved: false });
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
  }, [dragActive, step, onMove, onSetViewport]);

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button === 1) {
      // Middle-mouse pan.
      event.preventDefault();
      const svg = svgRef.current;
      const ctm = svg?.getScreenCTM();
      if (!ctm) return;
      panRef.current = {
        startClientX: event.clientX,
        startClientY: event.clientY,
        startPanX: viewport.panX,
        startPanY: viewport.panY,
        pxPerInch: ctm.a || 1,
      };
      setDragActive('pan');
      return;
    }

    const target = (event.target as Element | null)?.closest<HTMLElement>(
      '[data-object-id]',
    );
    const id = target?.dataset.objectId;

    if (!id) {
      onSelect([]);
      return;
    }

    const obj = project.objects.find((item) => item.id === id);
    if (!obj) return;

    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    const nextIds = additive
      ? selectedIds.includes(id)
        ? selectedIds.filter((selected) => selected !== id)
        : [...selectedIds, id]
      : selectedIds.includes(id)
        ? selectedIds
        : [id];

    onSelect(nextIds);

    if (obj.locked) return;

    const dragIds = nextIds.filter(
      (selectedId) => !project.objects.some((item) => item.id === selectedId && item.locked),
    );
    if (dragIds.length === 0) return;

    const start = toInches(event.clientX, event.clientY);
    if (!start) return;

    const orig = new Map(dragIds.map((selectedId) => {
      const item = project.objects.find((objItem) => objItem.id === selectedId);
      return [selectedId, { x: item?.x ?? 0, y: item?.y ?? 0 }] as const;
    }));

    moveRef.current = {
      ids: dragIds,
      orig,
      startInch: start,
      dx: 0,
      dy: 0,
      moved: false,
    };
    setDragOffset({ dx: 0, dy: 0, moved: false });
    setDragActive('move');
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragActive) return;
    const point = toInches(event.clientX, event.clientY);
    onCursor(point ? point.x : null, point ? point.y : null);
  };

  const handlePointerLeave = () => {
    if (!dragActive) onCursor(null, null);
  };

  const gridId = 'shear-grid';

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${mat.widthIn} ${mat.heightIn}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 h-full w-full cursor-default touch-none select-none"
      style={{
        transform: `translate(${viewport.panX * 40}px, ${viewport.panY * 40}px) scale(${viewport.zoom})`,
        transformOrigin: 'center',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <defs>
        <pattern
          id={gridId}
          width={viewport.gridStepIn}
          height={viewport.gridStepIn}
          patternUnits="userSpaceOnUse"
        >
          <path
            className="grid-line"
            d={`M ${viewport.gridStepIn} 0 L 0 0 0 ${viewport.gridStepIn}`}
            fill="none"
            strokeWidth={0.004}
          />
        </pattern>
      </defs>

      <g
        transform={`translate(${mat.widthIn / 2 + viewport.panX} ${mat.heightIn / 2 + viewport.panY}) scale(${viewport.zoom}) translate(${
          -mat.widthIn / 2
        } ${-mat.heightIn / 2})`}
      >
        <rect
          className="mat-surface"
          x={0}
          y={0}
          width={mat.widthIn}
          height={mat.heightIn}
        />

        {viewport.showGrid && (
          <rect
            x={0}
            y={0}
            width={mat.widthIn}
            height={mat.heightIn}
            fill={`url(#${gridId})`}
          />
        )}

        {project.objects.map((obj) => {
          const isDragged =
            dragActive === 'move' &&
            dragOffset.moved &&
            moveRef.current?.ids.includes(obj.id);
          return (
            <ObjectRenderer
              key={obj.id}
              obj={obj}
              selected={selectedIds.includes(obj.id)}
              dx={isDragged ? dragOffset.dx : 0}
              dy={isDragged ? dragOffset.dy : 0}
            />
          );
        })}
      </g>
    </svg>
  );
}