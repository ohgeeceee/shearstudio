/**
 * src/geometry/booleanOffset.ts
 *
 * Pure TypeScript Boolean Combine (Weld, Slice, Intersect, Exclude) and
 * Sticker Offset / Contour Border generator for Shear Studio.
 *
 * Uses exact even-odd scanline polygon rasterization onto a supersampled grid,
 * morphological dilation/erosion (round / miter / bevel), directed boundary-loop
 * contour extraction, and Douglas-Peucker simplification back into canonical
 * inches (96 DPI). Zero DOM/Canvas dependencies — works identically in browser,
 * jsdom, and Node.
 *
 * Conforms strictly to `BooleanOp` and `OffsetOptions` in `src/types/shear.ts`.
 */

import type {
  BooleanOp,
  OffsetJoinStyle,
  OffsetOptions,
  ShearObject,
} from '../types/shear';
import { transformPathData } from '../features/svg-import/parseSvg';

interface Point {
  x: number;
  y: number;
}

const PATH_TOKEN_RE =
  /[AaCcHhLlMmQqSsTtVvZz]|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g;

const isCmd = (t: string): boolean => /^[a-zA-Z]$/.test(t);

const fmt = (n: number): string => {
  const rounded = Math.round(n * 10000) / 10000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

const round3 = (n: number): number => Math.round(n * 1000) / 1000;

const sampleCubic = (p0: Point, p1: Point, p2: Point, p3: Point, steps = 12): Point[] => {
  const out: Point[] = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    });
  }
  return out;
};

const sampleQuadratic = (p0: Point, p1: Point, p2: Point, steps = 10): Point[] => {
  const out: Point[] = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    out.push({
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    });
  }
  return out;
};

const sampleArc = (
  x1: number,
  y1: number,
  rx: number,
  ry: number,
  rotDeg: number,
  largeArc: number,
  sweep: number,
  x2: number,
  y2: number,
  steps = 20,
): Point[] => {
  const arx0 = Math.abs(rx);
  const ary0 = Math.abs(ry);
  if (arx0 === 0 || ary0 === 0) return [{ x: x2, y: y2 }];

  const phi = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const x1p = cos * dx + sin * dy;
  const y1p = -sin * dx + cos * dy;

  let arx = arx0;
  let ary = ary0;
  const lambda = (x1p * x1p) / (arx * arx) + (y1p * y1p) / (ary * ary);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    arx *= s;
    ary *= s;
  }

  const rx2 = arx * arx;
  const ry2 = ary * ary;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
  const den = rx2 * y1p2 + ry2 * x1p2;
  const sign = largeArc === sweep ? -1 : 1;
  const coef = den === 0 ? 0 : sign * Math.sqrt(num / den);
  const cxp = (coef * arx * y1p) / ary;
  const cyp = (coef * -ary * x1p) / arx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;

  const angle = (ux: number, uy: number, vx: number, vy: number): number => {
    const dot = ux * vx + uy * vy;
    const len = Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy));
    const clamped = Math.max(-1, Math.min(1, len === 0 ? 1 : dot / len));
    const a = Math.acos(clamped);
    return ux * vy - uy * vx < 0 ? -a : a;
  };

  const theta1 = angle(1, 0, (x1p - cxp) / arx, (y1p - cyp) / ary);
  let delta = angle(
    (x1p - cxp) / arx,
    (y1p - cyp) / ary,
    (-x1p - cxp) / arx,
    (-y1p - cyp) / ary,
  );
  if (sweep === 0 && delta > 0) delta -= Math.PI * 2;
  if (sweep === 1 && delta < 0) delta += Math.PI * 2;

  const out: Point[] = [];
  for (let i = 1; i <= steps; i += 1) {
    const a = theta1 + (delta * i) / steps;
    const px = arx * Math.cos(a);
    const py = ary * Math.sin(a);
    out.push({
      x: cos * px - sin * py + cx,
      y: sin * px + cos * py + cy,
    });
  }
  return out;
};

/**
 * Flattens a ShearObject's SVG pathData into closed world-coordinate polygons
 * (applying flip, rotation around object center, and mat position).
 */
export const flattenObjectToWorldPolygons = (obj: ShearObject): Point[][] => {
  if (obj.type === 'text') {
    throw new Error(
      `Text layer "${obj.name}" must be a vector shape/path for Boolean or Offset operations.`,
    );
  }

  const normalized = transformPathData(
    obj.pathData,
    [1, 0, 0, 1, 0, 0],
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );
  const tokens = normalized.match(PATH_TOKEN_RE);
  if (!tokens) return [];

  const localPolys: Point[][] = [];
  let current: Point[] = [];
  let i = 0;
  let cmd = '';
  let cur: Point = { x: 0, y: 0 };
  let start: Point = { x: 0, y: 0 };

  const num = (): number => {
    const v = Number(tokens[i++]);
    return Number.isFinite(v) ? v : 0;
  };

  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i++];
    } else if (!cmd) {
      break;
    }

    const upper = cmd.toUpperCase();
    switch (upper) {
      case 'M': {
        if (current.length >= 3) localPolys.push(current);
        cur = { x: num(), y: num() };
        start = { ...cur };
        current = [{ ...cur }];
        cmd = 'L';
        break;
      }
      case 'L': {
        cur = { x: num(), y: num() };
        current.push({ ...cur });
        break;
      }
      case 'C': {
        const p1 = { x: num(), y: num() };
        const p2 = { x: num(), y: num() };
        const p3 = { x: num(), y: num() };
        current.push(...sampleCubic(cur, p1, p2, p3));
        cur = p3;
        break;
      }
      case 'Q': {
        const p1 = { x: num(), y: num() };
        const p2 = { x: num(), y: num() };
        current.push(...sampleQuadratic(cur, p1, p2));
        cur = p2;
        break;
      }
      case 'A': {
        const rx = num();
        const ry = num();
        const rot = num();
        const largeArc = num() ? 1 : 0;
        const sweep = num() ? 1 : 0;
        const p2 = { x: num(), y: num() };
        current.push(...sampleArc(cur.x, cur.y, rx, ry, rot, largeArc, sweep, p2.x, p2.y));
        cur = p2;
        break;
      }
      case 'Z': {
        if (current.length >= 3) {
          localPolys.push(current);
        }
        current = [];
        cur = { ...start };
        break;
      }
      default:
        i += 1;
        break;
    }
  }
  if (current.length >= 3) localPolys.push(current);

  const cx = obj.width / 2;
  const cy = obj.height / 2;
  const flipX = obj.scaleX < 0 ? -1 : 1;
  const flipY = obj.scaleY < 0 ? -1 : 1;
  const rad = (obj.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return localPolys.map((poly) =>
    poly.map((pt) => {
      let x = (pt.x - cx) * flipX;
      let y = (pt.y - cy) * flipY;
      if (Math.abs(obj.rotation) > 1e-4) {
        const rx = x * cos - y * sin;
        const ry = x * sin + y * cos;
        x = rx;
        y = ry;
      }
      return { x: x + cx + obj.x, y: y + cy + obj.y };
    }),
  );
};

interface WorldBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const getPolysBounds = (polySets: Point[][][]): WorldBounds => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const set of polySets) {
    for (const poly of set) {
      for (const pt of poly) {
        if (pt.x < minX) minX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y > maxY) maxY = pt.y;
      }
    }
  }

  return { minX, minY, maxX, maxY };
};

/**
 * Even-odd scanline rasterizer: fills a set of closed polygons into a binary mask.
 */
const rasterizePolygons = (
  polygons: Point[][],
  minX: number,
  minY: number,
  scale: number,
  gridW: number,
  gridH: number,
): Uint8Array => {
  const mask = new Uint8Array(gridW * gridH);
  const intersections: number[] = [];

  for (let row = 0; row < gridH; row += 1) {
    const wy = minY + (row + 0.5) / scale;
    intersections.length = 0;

    for (const poly of polygons) {
      const n = poly.length;
      for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
        const a = poly[j];
        const b = poly[i];
        if ((a.y > wy) !== (b.y > wy)) {
          const ix = a.x + ((wy - a.y) * (b.x - a.x)) / (b.y - a.y);
          intersections.push(ix);
        }
      }
    }

    if (intersections.length < 2) continue;
    intersections.sort((a, b) => a - b);

    for (let k = 0; k + 1 < intersections.length; k += 2) {
      const xStart = Math.max(0, Math.floor((intersections[k] - minX) * scale));
      const xEnd = Math.min(
        gridW - 1,
        Math.ceil((intersections[k + 1] - minX) * scale) - 1,
      );
      const rowOffset = row * gridW;
      for (let col = xStart; col <= xEnd; col += 1) {
        mask[rowOffset + col] = 1;
      }
    }
  }

  return mask;
};

/**
 * Builds relative pixel offsets matching the requested join style kernel.
 */
const buildKernelOffsets = (
  radiusPx: number,
  joinStyle: OffsetJoinStyle,
): Array<[number, number]> => {
  const r = Math.max(1, Math.round(radiusPx));
  const offsets: Array<[number, number]> = [];
  const rSq = radiusPx * radiusPx;
  const bevelLimit = radiusPx * 1.38;

  for (let dy = -r; dy <= r; dy += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      if (joinStyle === 'miter') {
        offsets.push([dx, dy]);
      } else if (joinStyle === 'bevel') {
        if (Math.abs(dx) + Math.abs(dy) <= bevelLimit) {
          offsets.push([dx, dy]);
        }
      } else if (dx * dx + dy * dy <= rSq + 0.25) {
        offsets.push([dx, dy]);
      }
    }
  }
  return offsets;
};

const morphMask = (
  mask: Uint8Array,
  width: number,
  height: number,
  radiusPx: number,
  joinStyle: OffsetJoinStyle,
  mode: 'dilate' | 'erode',
): Uint8Array => {
  const kernel = buildKernelOffsets(radiusPx, joinStyle);
  const out = new Uint8Array(width * height);

  if (mode === 'dilate') {
    for (let y = 0; y < height; y += 1) {
      const rowOffset = y * width;
      for (let x = 0; x < width; x += 1) {
        if (mask[rowOffset + x] === 0) continue;
        // Skip interior pixels (all 4 neighbors filled) for huge speedup
        if (
          x > 0 &&
          x + 1 < width &&
          y > 0 &&
          y + 1 < height &&
          mask[rowOffset + x - 1] === 1 &&
          mask[rowOffset + x + 1] === 1 &&
          mask[rowOffset - width + x] === 1 &&
          mask[rowOffset + width + x] === 1
        ) {
          out[rowOffset + x] = 1;
          continue;
        }
        for (let k = 0; k < kernel.length; k += 1) {
          const nx = x + kernel[k][0];
          const ny = y + kernel[k][1];
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            out[ny * width + nx] = 1;
          }
        }
      }
    }
    return out;
  }

  // Erode: fill with 1 where original is 1 and all kernel neighbors are 1
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      if (mask[rowOffset + x] === 0) continue;
      let keep = true;
      for (let k = 0; k < kernel.length; k += 1) {
        const nx = x + kernel[k][0];
        const ny = y + kernel[k][1];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height || mask[ny * width + nx] === 0) {
          keep = false;
          break;
        }
      }
      if (keep) out[rowOffset + x] = 1;
    }
  }
  return out;
};

const perpendicularDistance = (p: Point, a: Point, b: Point): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

const douglasPeucker = (points: Point[], epsilon: number): Point[] => {
  if (points.length <= 2 || epsilon <= 0) return points;
  let maxDist = 0;
  let splitIdx = 0;
  const first = points[0];
  const last = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i += 1) {
    const d = perpendicularDistance(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      splitIdx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = douglasPeucker(points.slice(0, splitIdx + 1), epsilon);
    const right = douglasPeucker(points.slice(splitIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
};

const maskToSvgPath = (
  mask: Uint8Array,
  width: number,
  height: number,
  originX: number,
  originY: number,
  scale: number,
  simplifyEpsilonPx: number,
): { pathData: string; x: number; y: number; width: number; height: number } => {
  const isFilled = (x: number, y: number): boolean =>
    x >= 0 && x < width && y >= 0 && y < height && mask[y * width + x] === 1;

  const outgoing = new Map<string, Array<{ toX: number; toY: number; used: boolean }>>();
  const addEdge = (x1: number, y1: number, x2: number, y2: number): void => {
    const key = `${x1},${y1}`;
    let list = outgoing.get(key);
    if (!list) {
      list = [];
      outgoing.set(key, list);
    }
    list.push({ toX: x2, toY: y2, used: false });
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isFilled(x, y)) continue;
      if (!isFilled(x, y - 1)) addEdge(x, y, x + 1, y);
      if (!isFilled(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1);
      if (!isFilled(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1);
      if (!isFilled(x - 1, y)) addEdge(x, y + 1, x, y);
    }
  }

  const loops: Point[][] = [];
  for (const [startKey, edges] of outgoing.entries()) {
    for (const startEdge of edges) {
      if (startEdge.used) continue;
      const [sxStr, syStr] = startKey.split(',');
      const startX = Number(sxStr);
      const startY = Number(syStr);
      const loop: Point[] = [{ x: startX, y: startY }];
      let curX = startEdge.toX;
      let curY = startEdge.toY;
      startEdge.used = true;
      let prevDx = curX - startX;
      let prevDy = curY - startY;
      let guard = 0;
      const maxSteps = (width + height) * 8 + 64;

      while ((curX !== startX || curY !== startY) && guard < maxSteps) {
        guard += 1;
        const candidates = outgoing.get(`${curX},${curY}`);
        if (!candidates) break;
        const unused = candidates.filter((e) => !e.used);
        if (unused.length === 0) break;

        let chosen = unused[0];
        if (unused.length > 1) {
          const rightDx = -prevDy;
          const rightDy = prevDx;
          const rightTurn = unused.find(
            (e) => e.toX - curX === rightDx && e.toY - curY === rightDy,
          );
          if (rightTurn) chosen = rightTurn;
        }
        chosen.used = true;
        const dx = chosen.toX - curX;
        const dy = chosen.toY - curY;
        if (dx !== prevDx || dy !== prevDy) {
          loop.push({ x: curX, y: curY });
        }
        prevDx = dx;
        prevDy = dy;
        curX = chosen.toX;
        curY = chosen.toY;
      }

      if (loop.length >= 3) {
        if (simplifyEpsilonPx > 0 && loop.length > 4) {
          const closed = [...loop, loop[0]];
          const simp = douglasPeucker(closed, simplifyEpsilonPx);
          if (simp.length > 1) simp.pop();
          loops.push(simp.length >= 3 ? simp : loop);
        } else {
          loops.push(loop);
        }
      }
    }
  }

  if (loops.length === 0) {
    throw new Error('The operation resulted in an empty shape.');
  }

  let minPxX = Infinity;
  let minPxY = Infinity;
  let maxPxX = -Infinity;
  let maxPxY = -Infinity;
  for (const loop of loops) {
    for (const pt of loop) {
      if (pt.x < minPxX) minPxX = pt.x;
      if (pt.y < minPxY) minPxY = pt.y;
      if (pt.x > maxPxX) maxPxX = pt.x;
      if (pt.y > maxPxY) maxPxY = pt.y;
    }
  }

  const worldX = originX + minPxX / scale;
  const worldY = originY + minPxY / scale;
  const worldW = Math.max(0.05, (maxPxX - minPxX) / scale);
  const worldH = Math.max(0.05, (maxPxY - minPxY) / scale);

  const parts = loops.map((loop) => {
    const first = loop[0];
    const cmds = [
      `M ${fmt((first.x - minPxX) / scale)} ${fmt((first.y - minPxY) / scale)}`,
    ];
    for (let i = 1; i < loop.length; i += 1) {
      cmds.push(
        `L ${fmt((loop[i].x - minPxX) / scale)} ${fmt((loop[i].y - minPxY) / scale)}`,
      );
    }
    cmds.push('Z');
    return cmds.join(' ');
  });

  return {
    pathData: parts.join(' '),
    x: round3(worldX),
    y: round3(worldY),
    width: round3(worldW),
    height: round3(worldH),
  };
};

const OP_LABELS: Record<BooleanOp, string> = {
  weld: 'Welded',
  slice: 'Sliced',
  intersect: 'Intersected',
  exclude: 'Excluded',
};

/**
 * Performs a Boolean Combine operation (`weld`, `slice`, `intersect`, `exclude`)
 * across two or more vector ShearObjects (sorted back-to-front by zIndex).
 */
export const applyBooleanOp = (
  objects: ShearObject[],
  op: BooleanOp,
): ShearObject => {
  if (objects.length < 2) {
    throw new Error('Select at least 2 vector layers to combine.');
  }

  const sorted = objects.slice().sort((a, b) => a.zIndex - b.zIndex);
  const polySets = sorted.map(flattenObjectToWorldPolygons);
  const bounds = getPolysBounds(polySets);
  const spanW = Math.max(0.01, bounds.maxX - bounds.minX);
  const spanH = Math.max(0.01, bounds.maxY - bounds.minY);
  const padIn = Math.max(spanW, spanH) * 0.02;
  const originX = bounds.minX - padIn;
  const originY = bounds.minY - padIn;
  const totalW = spanW + padIn * 2;
  const totalH = spanH + padIn * 2;

  const MAX_GRID = 240;
  const scale = MAX_GRID / Math.max(totalW, totalH);
  const gridW = Math.max(16, Math.ceil(totalW * scale));
  const gridH = Math.max(16, Math.ceil(totalH * scale));

  const masks = polySets.map((set) =>
    rasterizePolygons(set, originX, originY, scale, gridW, gridH),
  );

  const resultMask = new Uint8Array(gridW * gridH);
  for (let i = 0; i < resultMask.length; i += 1) {
    let val = masks[0][i];
    for (let m = 1; m < masks.length; m += 1) {
      const next = masks[m][i];
      if (op === 'weld') val = val | next;
      else if (op === 'slice') val = val & (1 - next);
      else if (op === 'intersect') val = val & next;
      else if (op === 'exclude') val = val ^ next;
    }
    resultMask[i] = val;
  }

  const shape = maskToSvgPath(resultMask, gridW, gridH, originX, originY, scale, 0.55);
  const base = sorted[0];

  return {
    id: `${op}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: `${OP_LABELS[op]} ${base.name}`,
    type: 'path',
    operation: base.operation,
    visible: true,
    locked: false,
    color: base.color,
    pathData: shape.pathData,
    x: shape.x,
    y: shape.y,
    width: shape.width,
    height: shape.height,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    zIndex: Math.max(...sorted.map((o) => o.zIndex)),
  };
};

/**
 * Generates an outward sticker border (`distanceIn > 0`) or inset (`distanceIn < 0`)
 * from a vector ShearObject.
 */
export const createOffsetObject = (
  source: ShearObject,
  options: OffsetOptions,
  extra: { color?: string; name?: string } = {},
): ShearObject => {
  const dist = options.distanceIn;
  if (!Number.isFinite(dist) || Math.abs(dist) < 0.01) {
    throw new Error('Offset distance must be non-zero (at least 0.01 in).');
  }

  const polys = flattenObjectToWorldPolygons(source);
  const bounds = getPolysBounds([polys]);
  const absDist = Math.abs(dist);
  const padIn = dist > 0 ? absDist + 0.08 : 0.08;
  const originX = bounds.minX - padIn;
  const originY = bounds.minY - padIn;
  const totalW = Math.max(0.05, bounds.maxX - bounds.minX) + padIn * 2;
  const totalH = Math.max(0.05, bounds.maxY - bounds.minY) + padIn * 2;

  const MAX_GRID = 220;
  const scale = MAX_GRID / Math.max(totalW, totalH);
  const gridW = Math.max(16, Math.ceil(totalW * scale));
  const gridH = Math.max(16, Math.ceil(totalH * scale));
  const radiusPx = Math.max(1, absDist * scale);

  const baseMask = rasterizePolygons(polys, originX, originY, scale, gridW, gridH);
  const offsetMask = morphMask(
    baseMask,
    gridW,
    gridH,
    radiusPx,
    options.joinStyle,
    dist > 0 ? 'dilate' : 'erode',
  );

  const shape = maskToSvgPath(offsetMask, gridW, gridH, originX, originY, scale, 0.75);

  return {
    id: `offset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: extra.name?.trim() || `${source.name} Offset`,
    type: 'path',
    operation: source.operation,
    visible: true,
    locked: false,
    color: extra.color ?? (dist > 0 ? '#f8fafc' : source.color),
    pathData: shape.pathData,
    x: shape.x,
    y: shape.y,
    width: shape.width,
    height: shape.height,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    zIndex: dist > 0 ? Math.max(0, source.zIndex - 0.5) : source.zIndex + 1,
  };
};
