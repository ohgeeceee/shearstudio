/**
 * src/export/exportGcode.ts
 *
 * GRBL / pen-plotter G-code exporter converting canonical inch ShearObjects
 * into millimeter toolpaths with rapid travel and feed moves.
 *
 * Conforms strictly to `ExportGcodeOptions` in `src/types/shear.ts`.
 */

import {
  MAT_PRESETS,
  MM_PER_INCH,
  type ExportGcodeOptions,
  type ShearObject,
  type ShearProject,
} from '../types/shear';
import { transformPathData } from '../features/svg-import/parseSvg';

export interface ExportGcodeResult {
  gcode: string;
  objectCount: number;
  segmentCount: number;
  totalCutLengthMm: number;
  warnings: string[];
}

interface Pt {
  x: number;
  y: number;
}

const PATH_TOKEN_RE =
  /[AaCcHhLlMmQqSsTtVvZz]|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g;

const isCmd = (t: string): boolean => /^[a-zA-Z]$/.test(t);
const fmtMm = (n: number): string => n.toFixed(3);

const sampleCubic = (
  p0: Pt,
  p1: Pt,
  p2: Pt,
  p3: Pt,
  steps = 12,
): Pt[] => {
  const out: Pt[] = [];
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

const sampleQuadratic = (p0: Pt, p1: Pt, p2: Pt, steps = 10): Pt[] => {
  const out: Pt[] = [];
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
  steps = 16,
): Pt[] => {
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

  const out: Pt[] = [];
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
 * Flattens an absolute SVG path `d` string into polyline subpaths.
 */
const flattenPathToPolylines = (d: string): Pt[][] => {
  const tokens = d.match(PATH_TOKEN_RE);
  if (!tokens) return [];

  const polylines: Pt[][] = [];
  let current: Pt[] = [];
  let i = 0;
  let cmd = '';
  let cur: Pt = { x: 0, y: 0 };
  let start: Pt = { x: 0, y: 0 };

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
        if (current.length > 1) polylines.push(current);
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
        if (current.length > 0) {
          current.push({ ...start });
          polylines.push(current);
          current = [];
        }
        cur = { ...start };
        break;
      }
      default:
        i += 1;
        break;
    }
  }

  if (current.length > 1) polylines.push(current);
  return polylines;
};

const transformPointForObject = (
  pt: Pt,
  obj: ShearObject,
  matHeightIn: number,
  originBottomLeft: boolean,
): Pt => {
  const cx = obj.width / 2;
  const cy = obj.height / 2;
  let x = pt.x - cx;
  let y = pt.y - cy;

  // Flip
  x *= obj.scaleX < 0 ? -1 : 1;
  y *= obj.scaleY < 0 ? -1 : 1;

  // Rotate around center
  if (Math.abs(obj.rotation) > 1e-4) {
    const rad = (obj.rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rx = x * cos - y * sin;
    const ry = x * sin + y * cos;
    x = rx;
    y = ry;
  }

  const worldXIn = x + cx + obj.x;
  const worldYIn = y + cy + obj.y;
  const finalYIn = originBottomLeft ? matHeightIn - worldYIn : worldYIn;

  return {
    x: worldXIn * MM_PER_INCH,
    y: finalYIn * MM_PER_INCH,
  };
};

/**
 * Generates GRBL-compatible G-code in millimeters for all visible vector layers.
 */
export const exportProjectToGcode = (
  project: ShearProject,
  options: ExportGcodeOptions,
  onlySelectedIds?: string[],
): ExportGcodeResult => {
  const mat = MAT_PRESETS[project.matPreset];
  const selectedSet = onlySelectedIds ? new Set(onlySelectedIds) : null;
  const targets = project.objects
    .filter((o) => o.visible && (!selectedSet || selectedSet.has(o.id)))
    .slice()
    .sort((a, b) => a.zIndex - b.zIndex);

  const warnings: string[] = [];
  const lines: string[] = [
    `; Shear Studio G-code Export`,
    `; Project: ${project.name}`,
    `; Mat: ${mat.label} (${fmtMm(mat.widthIn * MM_PER_INCH)} x ${fmtMm(mat.heightIn * MM_PER_INCH)} mm)`,
    `; Origin: ${options.originBottomLeft ? 'Bottom-Left' : 'Top-Left'}`,
    'G21 ; Millimeters',
    'G90 ; Absolute positioning',
    options.penUpCmd,
  ];

  let exportedCount = 0;
  let segmentCount = 0;
  let totalCutLengthMm = 0;

  for (const obj of targets) {
    if (obj.type === 'text') {
      warnings.push(`Skipped text layer "${obj.name}" (convert to vector path for G-code).`);
      continue;
    }

    const normalized = transformPathData(
      obj.pathData,
      [1, 0, 0, 1, 0, 0],
      { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
    );
    const polylines = flattenPathToPolylines(normalized);
    if (polylines.length === 0) continue;

    lines.push(`; --- ${obj.name} (${obj.operation.toUpperCase()}) ---`);
    exportedCount += 1;

    for (const poly of polylines) {
      if (poly.length < 2) continue;
      const startPt = transformPointForObject(
        poly[0],
        obj,
        mat.heightIn,
        options.originBottomLeft,
      );
      lines.push(
        `G0 X${fmtMm(startPt.x)} Y${fmtMm(startPt.y)} F${Math.round(options.travelRateMmMin)}`,
      );
      lines.push(options.penDownCmd);

      let prev = startPt;
      for (let i = 1; i < poly.length; i += 1) {
        const nextPt = transformPointForObject(
          poly[i],
          obj,
          mat.heightIn,
          options.originBottomLeft,
        );
        totalCutLengthMm += Math.hypot(nextPt.x - prev.x, nextPt.y - prev.y);
        segmentCount += 1;
        lines.push(
          `G1 X${fmtMm(nextPt.x)} Y${fmtMm(nextPt.y)} F${Math.round(options.feedRateMmMin)}`,
        );
        prev = nextPt;
      }

      lines.push(options.penUpCmd);
    }
  }

  lines.push('; --- End of job ---');
  lines.push(options.penUpCmd);
  lines.push(`G0 X0.000 Y0.000 F${Math.round(options.travelRateMmMin)}`);
  lines.push('M2 ; Program end');

  return {
    gcode: lines.join('\n'),
    objectCount: exportedCount,
    segmentCount,
    totalCutLengthMm: Number(totalCutLengthMm.toFixed(2)),
    warnings,
  };
};
