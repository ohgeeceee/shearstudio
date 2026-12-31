/**
 * G-code export for Shear Studio.
 *
 * Paths are sampled from SVG path data (M/L/H/V/C/S/Q/T/A/Z), transformed with
 * the same convention as the SVG export, and emitted as absolute mm moves. This
 * is a compact, machine-neutral cutter/plotter program: the caller supplies the
 * pen engage/lift commands and feed rates for the target machine.
 */
import type { ExportGcodeOptions, ShearObject, ShearProject } from '../types/shear';
import { MAT_PRESETS } from '../types/shear';

interface Point {
  x: number;
  y: number;
}

interface Token {
  kind: 'cmd' | 'num';
  value: string | number;
}

const TOKEN_RE = /([MmLlHhVvCcSsQqAaZz])|(-?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?)/g;

const num = (tokens: Token[], index: { value: number }): number => {
  const token = tokens[index.value];
  if (!token || token.kind !== 'num') throw new Error('Malformed SVG path: expected number');
  index.value += 1;
  return Number(token.value);
};

const cubicPoint = (
  p0: Point,
  c1: Point,
  c2: Point,
  p3: Point,
  t: number,
): Point => {
  const mt = 1 - t;
  return {
    x: mt ** 3 * p0.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t ** 3 * p3.x,
    y: mt ** 3 * p0.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t ** 3 * p3.y,
  };
};

const quadraticPoint = (p0: Point, c: Point, p2: Point, t: number): Point => {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * c.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * c.y + t * t * p2.y,
  };
};

/** Sample an SVG arc into points (excluding the start point). */
const sampleArc = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  rotation: number,
  largeArc: boolean,
  sweep: boolean,
): Point[] => {
  if (rx === 0 || ry === 0) return [{ x: x2, y: y2 }];

  const phi = (rotation * Math.PI) / 180;
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);
  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosP * dx2 + sinP * dy2;
  const y1p = -sinP * dx2 + cosP * dy2;

  let rx2 = rx * rx;
  let ry2 = ry * ry;
  const lambda = (x1p * x1p) / rx2 + (y1p * y1p) / ry2;
  if (lambda > 1) {
    const scale = Math.sqrt(lambda);
    rx *= scale;
    ry *= scale;
    rx2 = rx * rx;
    ry2 = ry * ry;
  }

  const numFactor = rx2 * ry2 - rx2 * y1p * y1p - ry2 * x1p * x1p;
  const denFactor = rx2 * y1p * y1p + ry2 * x1p * x1p;
  let coef = denFactor === 0 ? 0 : Math.sqrt(Math.max(0, numFactor / denFactor));
  if (largeArc === sweep) coef = -coef;

  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;
  const cx = cosP * cxp - sinP * cyp + (x1 + x2) / 2;
  const cy = sinP * cxp + cosP * cyp + (y1 + y2) / 2;

  const theta1 = Math.atan2((y1p - cyp) / ry, (x1p - cxp) / rx);
  let delta = Math.atan2((-x1p - cxp) / rx, (-y1p - cyp) / ry) - theta1;
  if (!sweep && delta > 0) delta -= Math.PI * 2;
  else if (sweep && delta < 0) delta += Math.PI * 2;

  const steps = Math.max(16, Math.ceil(Math.abs(delta) / (Math.PI / 10)));
  const points: Point[] = [];
  for (let i = 1; i <= steps; i += 1) {
    const theta = theta1 + (delta * i) / steps;
    points.push({
      x: cosP * rx * Math.cos(theta) - sinP * ry * Math.sin(theta) + cx,
      y: sinP * rx * Math.cos(theta) + cosP * ry * Math.sin(theta) + cy,
    });
  }
  return points;
};

/** Sample an SVG path into subpaths. Supports the commands Shear Studio emits. */
export function samplePath(pathData: string): Point[][] {
  const tokens: Token[] = [];
  const regex = new RegExp(TOKEN_RE.source, 'g');
  for (const match of pathData.matchAll(regex)) {
    if (match[1]) tokens.push({ kind: 'cmd', value: match[1] });
    else tokens.push({ kind: 'num', value: Number(match[2]) });
  }
  if (tokens.length === 0) return [];

  const index = { value: 0 };
  const subpaths: Point[][] = [];
  let subpath: Point[] = [];
  let current: Point = { x: 0, y: 0 };
  let start: Point = { x: 0, y: 0 };
  let lastCubic: Point | null = null;
  let lastQuadratic: Point | null = null;
  let command = '';

  const push = (point: Point) => {
    subpath.push(point);
    current = point;
  };

  while (index.value < tokens.length) {
    const token = tokens[index.value];
    if (token.kind === 'cmd') {
      command = token.value as string;
      index.value += 1;
    }
    if (!command) throw new Error('Malformed SVG path: missing command');

    const upper = command.toUpperCase();
    const relative = command !== upper;

    if (upper === 'Z') {
      if (subpath.length > 1) {
        subpath.push({ ...start });
        subpaths.push(subpath);
        subpath = [];
      }
      current = { ...start };
      lastCubic = null;
      lastQuadratic = null;
      index.value += 1;
      continue;
    }

    if (upper === 'M') {
      if (subpath.length > 0) {
        subpaths.push(subpath);
        subpath = [];
      }
      let x = num(tokens, index);
      let y = num(tokens, index);
      if (relative) {
        x += current.x;
        y += current.y;
      }
      start = { x, y };
      push(start);
      command = relative ? 'l' : 'L';
      continue;
    }

    if (upper === 'L') {
      let x = num(tokens, index);
      let y = num(tokens, index);
      if (relative) {
        x += current.x;
        y += current.y;
      }
      push({ x, y });
      continue;
    }

    if (upper === 'H') {
      let x = num(tokens, index);
      if (relative) x += current.x;
      push({ x, y: current.y });
      continue;
    }

    if (upper === 'V') {
      let y = num(tokens, index);
      if (relative) y += current.y;
      push({ x: current.x, y });
      continue;
    }

    if (upper === 'C') {
      const x1 = num(tokens, index);
      const y1 = num(tokens, index);
      const x2 = num(tokens, index);
      const y2 = num(tokens, index);
      const x = num(tokens, index);
      const y = num(tokens, index);
      const c1 = relative ? { x: current.x + x1, y: current.y + y1 } : { x: x1, y: y1 };
      const c2 = relative ? { x: current.x + x2, y: current.y + y2 } : { x: x2, y: y2 };
      const end = relative ? { x: current.x + x, y: current.y + y } : { x, y };
      for (let s = 1; s <= 16; s += 1) push(cubicPoint(current, c1, c2, end, s / 16));
      lastCubic = c2;
      lastQuadratic = null;
      continue;
    }

    if (upper === 'S') {
      const x2 = num(tokens, index);
      const y2 = num(tokens, index);
      const x = num(tokens, index);
      const y = num(tokens, index);
      const c1 = lastCubic
        ? { x: current.x * 2 - lastCubic.x, y: current.y * 2 - lastCubic.y }
        : { ...current };
      const c2 = relative ? { x: current.x + x2, y: current.y + y2 } : { x: x2, y: y2 };
      const end = relative ? { x: current.x + x, y: current.y + y } : { x, y };
      for (let s = 1; s <= 16; s += 1) push(cubicPoint(current, c1, c2, end, s / 16));
      lastCubic = c2;
      lastQuadratic = null;
      continue;
    }

    if (upper === 'Q') {
      const x1 = num(tokens, index);
      const y1 = num(tokens, index);
      const x = num(tokens, index);
      const y = num(tokens, index);
      const c = relative ? { x: current.x + x1, y: current.y + y1 } : { x: x1, y: y1 };
      const end = relative ? { x: current.x + x, y: current.y + y } : { x, y };
      for (let s = 1; s <= 16; s += 1) push(quadraticPoint(current, c, end, s / 16));
      lastQuadratic = c;
      lastCubic = null;
      continue;
    }

    if (upper === 'T') {
      const x = num(tokens, index);
      const y = num(tokens, index);
      const c: Point = lastQuadratic
        ? { x: current.x * 2 - lastQuadratic.x, y: current.y * 2 - lastQuadratic.y }
        : { ...current };
      const end = relative ? { x: current.x + x, y: current.y + y } : { x, y };
      for (let s = 1; s <= 16; s += 1) push(quadraticPoint(current, c, end, s / 16));
      lastQuadratic = c;
      lastCubic = null;
      continue;
    }

    if (upper === 'A') {
      const rx = num(tokens, index);
      const ry = num(tokens, index);
      const rotation = num(tokens, index);
      const largeArc = Boolean(Number(num(tokens, index)));
      const sweep = Boolean(Number(num(tokens, index)));
      let x = num(tokens, index);
      let y = num(tokens, index);
      if (relative) {
        x += current.x;
        y += current.y;
      }
      const points = sampleArc(
        current.x,
        current.y,
        x,
        y,
        rx,
        ry,
        rotation,
        largeArc,
        sweep,
      );
      for (const point of points) push(point);
      lastCubic = null;
      lastQuadratic = null;
      continue;
    }

    throw new Error(`Unsupported SVG path command: ${command}`);
  }

  if (subpath.length > 0) subpaths.push(subpath);
  return subpaths;
}

const transformPoint = (obj: ShearObject, point: Point): Point => {
  const angle = (obj.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = point.x - obj.width / 2;
  const dy = point.y - obj.height / 2;
  const rotatedX = dx * cos - dy * sin + obj.width / 2;
  const rotatedY = dx * sin + dy * cos + obj.height / 2;
  return {
    x: obj.x + rotatedX * obj.scaleX,
    y: obj.y + rotatedY * obj.scaleY,
  };
};

const formatNumber = (value: number): string => {
  if (!Number.isFinite(value)) return '0';
  return String(Number(value.toFixed(3)));
};

const sanitizeComment = (value: string): string =>
  value.replace(/[\r\n]+/g, ' ').slice(0, 120);

export function buildGcode(
  project: ShearProject,
  options: ExportGcodeOptions,
  selectedIds: string[] = [],
  onlySelected = false,
): string {
  const selected = new Set(selectedIds);
  const mat = MAT_PRESETS[project.matPreset];
  const objects = project.objects.filter(
    (obj) =>
      obj.visible &&
      (!onlySelected || selected.has(obj.id)) &&
      Boolean(obj.pathData),
  );

  const lines = [
    '%',
    `SHEAR STUDIO GCODE`,
    `project: ${sanitizeComment(project.name)}`,
    `mat: ${mat.widthIn} x ${mat.heightIn} in`,
    'units: mm',
    'G21',
    'G90',
    options.penUpCmd,
  ];

  let cutCount = 0;

  for (const obj of objects) {
    const contours = samplePath(obj.pathData)
      .map((contour) =>
        contour
          .map((point) => transformPoint(obj, point))
          .map((point) => ({
            x: point.x * 25.4,
            y: (options.originBottomLeft ? mat.heightIn - point.y : point.y) * 25.4,
          })),
      )
      .filter((contour) => contour.length > 1);

    for (const contour of contours) {
      lines.push(`G0 X${formatNumber(contour[0].x)} Y${formatNumber(contour[0].y)} F${options.travelRateMmMin}`);
      lines.push(options.penDownCmd);
      let last = contour[0];
      for (const point of contour) {
        if (point.x === last.x && point.y === last.y) continue;
        lines.push(
          `G1 X${formatNumber(point.x)} Y${formatNumber(point.y)} F${options.feedRateMmMin}`,
        );
        last = point;
      }
      lines.push(options.penUpCmd);
      cutCount += 1;
    }
  }

  lines.push('G0 X0 Y0');
  lines.push(options.penUpCmd);
  lines.push('%');

  if (cutCount === 0) lines.splice(6, 0, '; no visible cut paths');
  return lines.join('\n') + '\n';
}

export function downloadGcode(
  project: ShearProject,
  options: ExportGcodeOptions,
  selectedIds: string[] = [],
  onlySelected = false,
  filename?: string,
): void {
  const svg = buildGcode(project, options, selectedIds, onlySelected);
  const blob = new Blob([svg], { type: 'text/gcode;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download =
    filename ??
    `${project.name.replace(/[^\w.-]+/g, '-').toLowerCase() || 'shear-project'}.gcode`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}