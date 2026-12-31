/**
 * src/features/svg-import/parseSvg.ts
 *
 * Pure, dependency-free SVG parser, sanitizer, primitive-to-path converter,
 * and canonical-inch normalizer (96 DPI) for Shear Studio.
 *
 * Never injects raw SVG markup into the live DOM: only numeric coordinates
 * and validated SVG path `d` commands are emitted.
 */

import { MM_PER_INCH, SHEAR_DPI, type OperationType } from '../../types/shear';

export const MAX_SVG_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_SVG_SHAPES = 250;
export const MAX_PATH_DATA_LENGTH = 500_000;

export interface ParseSvgOptions {
  /** Maximum width or height on the mat in canonical inches (default: 3). */
  maxSizeIn?: number;
  /** Default display name for the imported object. */
  name?: string;
  /** Fallback hex color when the source SVG has no explicit hex color. */
  defaultColor?: string;
  /** Override detected cut/draw operation. */
  operation?: OperationType;
}

export interface ParsedSvgResult {
  name: string;
  pathData: string;
  /** Normalized bounding width in canonical inches. */
  width: number;
  /** Normalized bounding height in canonical inches. */
  height: number;
  /** Suggested fill/stroke hex color. */
  color: string;
  /** Suggested operation ('draw' for stroke-only icons, 'cut' otherwise). */
  operation: OperationType;
  /** Number of vector shapes combined into `pathData`. */
  shapeCount: number;
  /** True when the source SVG appears to be stroke-only (no filled paths). */
  isStrokeOnly: boolean;
  /** Non-fatal warnings encountered during parsing (e.g. skipped elements). */
  warnings: string[];
}

export type Matrix2D = [number, number, number, number, number, number];

const IDENTITY: Matrix2D = [1, 0, 0, 1, 0, 0];

const SHAPE_TAGS = new Set([
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
]);

const CONTAINER_TAGS = new Set(['svg', 'g']);

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const NUM_TOKEN_RE =
  /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g;
const PATH_TOKEN_RE =
  /[AaCcHhLlMmQqSsTtVvZz]|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g;

const multiplyMatrix = (m1: Matrix2D, m2: Matrix2D): Matrix2D => [
  m1[0] * m2[0] + m1[2] * m2[1],
  m1[1] * m2[0] + m1[3] * m2[1],
  m1[0] * m2[2] + m1[2] * m2[3],
  m1[1] * m2[2] + m1[3] * m2[3],
  m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
  m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
];

const applyMatrix = (
  m: Matrix2D,
  x: number,
  y: number,
): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

const parseNumberList = (raw: string | null): number[] => {
  if (!raw) return [];
  const matches = raw.match(NUM_TOKEN_RE);
  if (!matches) return [];
  return matches.map(Number).filter(Number.isFinite);
};

const parseTransform = (raw: string | null): Matrix2D => {
  if (!raw) return IDENTITY;
  let result: Matrix2D = IDENTITY;
  const fnRe = /([a-zA-Z]+)\s*\(([^)]*)\)/g;
  let match: RegExpExecArray | null;

  while ((match = fnRe.exec(raw)) !== null) {
    const fn = match[1].toLowerCase();
    const args = parseNumberList(match[2]);
    let next: Matrix2D = IDENTITY;

    if (fn === 'matrix' && args.length >= 6) {
      next = [args[0], args[1], args[2], args[3], args[4], args[5]];
    } else if (fn === 'translate' && args.length >= 1) {
      next = [1, 0, 0, 1, args[0], args[1] ?? 0];
    } else if (fn === 'scale' && args.length >= 1) {
      const sx = args[0];
      const sy = args[1] ?? sx;
      next = [sx, 0, 0, sy, 0, 0];
    } else if (fn === 'rotate' && args.length >= 1) {
      const rad = (args[0] * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rot: Matrix2D = [cos, sin, -sin, cos, 0, 0];
      if (args.length >= 3) {
        const cx = args[1];
        const cy = args[2];
        next = multiplyMatrix(
          multiplyMatrix([1, 0, 0, 1, cx, cy], rot),
          [1, 0, 0, 1, -cx, -cy],
        );
      } else {
        next = rot;
      }
    } else if (fn === 'skewx' && args.length >= 1) {
      next = [1, 0, Math.tan((args[0] * Math.PI) / 180), 1, 0, 0];
    } else if (fn === 'skewy' && args.length >= 1) {
      next = [1, Math.tan((args[0] * Math.PI) / 180), 0, 1, 0, 0];
    }

    result = multiplyMatrix(result, next);
  }

  return result;
};

const parseLengthToPx = (raw: string | null): number | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(px|in|mm|cm|pt|pc|%)?$/i.exec(
    trimmed,
  );
  if (!match) return null;
  const val = Number(match[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const unit = (match[2] ?? 'px').toLowerCase();
  if (unit === '%') return null;

  switch (unit) {
    case 'in':
      return val * SHEAR_DPI;
    case 'mm':
      return (val / MM_PER_INCH) * SHEAR_DPI;
    case 'cm':
      return ((val * 10) / MM_PER_INCH) * SHEAR_DPI;
    case 'pt':
      return (val / 72) * SHEAR_DPI;
    case 'pc':
      return (val / 6) * SHEAR_DPI;
    case 'px':
    default:
      return val;
  }
};

const numAttr = (el: Element, name: string, fallback = 0): number => {
  const val = parseLengthToPx(el.getAttribute(name));
  if (val !== null) return val;
  const raw = el.getAttribute(name);
  if (!raw) return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeHexColor = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return null;
  if (trimmed.length === 4) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return trimmed.toLowerCase();
};

const parseInlineStyleProp = (el: Element, prop: string): string | null => {
  const style = el.getAttribute('style');
  if (!style) return null;
  const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'i');
  const match = re.exec(style);
  return match ? match[1].trim() : null;
};

const getEffectivePaintProp = (
  el: Element,
  prop: 'fill' | 'stroke',
): string | null => {
  let node: Element | null = el;
  while (node && node.tagName.toLowerCase() !== 'svg') {
    const inline = parseInlineStyleProp(node, prop);
    if (inline) return inline;
    const attr = node.getAttribute(prop);
    if (attr) return attr.trim();
    node = node.parentElement;
  }
  if (node) {
    const inline = parseInlineStyleProp(node, prop);
    if (inline) return inline;
    const attr = node.getAttribute(prop);
    if (attr) return attr.trim();
  }
  return null;
};

const fmt = (n: number): string => {
  const rounded = Math.round(n * 10000) / 10000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

interface BoundsTracker {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const createBoundsTracker = (): BoundsTracker => ({
  minX: Infinity,
  minY: Infinity,
  maxX: -Infinity,
  maxY: -Infinity,
});

const includePoint = (bounds: BoundsTracker, x: number, y: number): void => {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  if (x < bounds.minX) bounds.minX = x;
  if (y < bounds.minY) bounds.minY = y;
  if (x > bounds.maxX) bounds.maxX = x;
  if (y > bounds.maxY) bounds.maxY = y;
};

/**
 * Converts a basic SVG shape element into an absolute SVG path `d` string.
 */
const shapeToPathData = (el: Element): string | null => {
  const tag = el.tagName.toLowerCase();

  switch (tag) {
    case 'path': {
      const d = el.getAttribute('d')?.trim() ?? '';
      return d.length > 0 ? d : null;
    }
    case 'rect': {
      const x = numAttr(el, 'x', 0);
      const y = numAttr(el, 'y', 0);
      const w = numAttr(el, 'width', 0);
      const h = numAttr(el, 'height', 0);
      if (w <= 0 || h <= 0) return null;

      const rawRx = el.getAttribute('rx');
      const rawRy = el.getAttribute('ry');
      let rx = rawRx ? numAttr(el, 'rx', 0) : rawRy ? numAttr(el, 'ry', 0) : 0;
      let ry = rawRy ? numAttr(el, 'ry', 0) : rx;
      rx = Math.max(0, Math.min(rx, w / 2));
      ry = Math.max(0, Math.min(ry, h / 2));

      if (rx === 0 || ry === 0) {
        return `M ${fmt(x)} ${fmt(y)} L ${fmt(x + w)} ${fmt(y)} L ${fmt(x + w)} ${fmt(y + h)} L ${fmt(x)} ${fmt(y + h)} Z`;
      }

      return [
        `M ${fmt(x + rx)} ${fmt(y)}`,
        `L ${fmt(x + w - rx)} ${fmt(y)}`,
        `A ${fmt(rx)} ${fmt(ry)} 0 0 1 ${fmt(x + w)} ${fmt(y + ry)}`,
        `L ${fmt(x + w)} ${fmt(y + h - ry)}`,
        `A ${fmt(rx)} ${fmt(ry)} 0 0 1 ${fmt(x + w - rx)} ${fmt(y + h)}`,
        `L ${fmt(x + rx)} ${fmt(y + h)}`,
        `A ${fmt(rx)} ${fmt(ry)} 0 0 1 ${fmt(x)} ${fmt(y + h - ry)}`,
        `L ${fmt(x)} ${fmt(y + ry)}`,
        `A ${fmt(rx)} ${fmt(ry)} 0 0 1 ${fmt(x + rx)} ${fmt(y)}`,
        'Z',
      ].join(' ');
    }
    case 'circle': {
      const cx = numAttr(el, 'cx', 0);
      const cy = numAttr(el, 'cy', 0);
      const r = numAttr(el, 'r', 0);
      if (r <= 0) return null;
      return `M ${fmt(cx - r)} ${fmt(cy)} A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx + r)} ${fmt(cy)} A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx - r)} ${fmt(cy)} Z`;
    }
    case 'ellipse': {
      const cx = numAttr(el, 'cx', 0);
      const cy = numAttr(el, 'cy', 0);
      const rx = numAttr(el, 'rx', 0);
      const ry = numAttr(el, 'ry', 0);
      if (rx <= 0 || ry <= 0) return null;
      return `M ${fmt(cx - rx)} ${fmt(cy)} A ${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx + rx)} ${fmt(cy)} A ${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(cx - rx)} ${fmt(cy)} Z`;
    }
    case 'line': {
      const x1 = numAttr(el, 'x1', 0);
      const y1 = numAttr(el, 'y1', 0);
      const x2 = numAttr(el, 'x2', 0);
      const y2 = numAttr(el, 'y2', 0);
      return `M ${fmt(x1)} ${fmt(y1)} L ${fmt(x2)} ${fmt(y2)}`;
    }
    case 'polyline':
    case 'polygon': {
      const nums = parseNumberList(el.getAttribute('points'));
      if (nums.length < 4) return null;
      const cmds: string[] = [`M ${fmt(nums[0])} ${fmt(nums[1])}`];
      for (let i = 2; i + 1 < nums.length; i += 2) {
        cmds.push(`L ${fmt(nums[i])} ${fmt(nums[i + 1])}`);
      }
      if (tag === 'polygon') cmds.push('Z');
      return cmds.join(' ');
    }
    default:
      return null;
  }
};

const isCommand = (token: string): boolean => /^[a-zA-Z]$/.test(token);

/**
 * Transforms an SVG arc segment using a 2D affine matrix by converting it into
 * cubic Bezier curves only when rotated/skewed/non-uniformly scaled, or
 * scaling radii cleanly for uniform/axis-aligned transforms.
 */
const transformArcEndpoint = (
  x1: number,
  y1: number,
  rx: number,
  ry: number,
  xAxisRotation: number,
  largeArcFlag: number,
  sweepFlag: number,
  x2: number,
  y2: number,
  m: Matrix2D,
): string => {
  const [tx2, ty2] = applyMatrix(m, x2, y2);
  const det = m[0] * m[3] - m[1] * m[2];
  const isSkewedOrRotated = Math.abs(m[1]) > 1e-6 || Math.abs(m[2]) > 1e-6;

  if (!isSkewedOrRotated) {
    const sx = Math.abs(m[0]);
    const sy = Math.abs(m[3]);
    const flipped = det < 0 ? 1 - sweepFlag : sweepFlag;
    return `A ${fmt(Math.abs(rx) * sx)} ${fmt(Math.abs(ry) * sy)} ${fmt(xAxisRotation)} ${largeArcFlag} ${flipped} ${fmt(tx2)} ${fmt(ty2)}`;
  }

  // Approximate rotated/skewed arc with cubic Bezier segments via SVG arc parameterization
  const phi = (xAxisRotation * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinSin = Math.sin(phi);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const x1p = cosPhi * dx + sinSin * dy;
  const y1p = -sinSin * dx + cosPhi * dy;

  let arx = Math.abs(rx);
  let ary = Math.abs(ry);
  if (arx === 0 || ary === 0) {
    return `L ${fmt(tx2)} ${fmt(ty2)}`;
  }

  const lambda = (x1p * x1p) / (arx * arx) + (y1p * y1p) / (ary * ary);
  if (lambda > 1) {
    const scale = Math.sqrt(lambda);
    arx *= scale;
    ary *= scale;
  }

  const rx2 = arx * arx;
  const ry2 = ary * ary;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
  const den = rx2 * y1p2 + ry2 * x1p2;
  const sign = largeArcFlag === sweepFlag ? -1 : 1;
  const coef = den === 0 ? 0 : sign * Math.sqrt(num / den);
  const cxp = (coef * arx * y1p) / ary;
  const cyp = (coef * -ary * x1p) / arx;
  const cx = cosPhi * cxp - sinSin * cyp + (x1 + x2) / 2;
  const cy = sinSin * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const angle = (ux: number, uy: number, vx: number, vy: number): number => {
    const dot = ux * vx + uy * vy;
    const len = Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy));
    const clamped = Math.max(-1, Math.min(1, len === 0 ? 1 : dot / len));
    const a = Math.acos(clamped);
    return ux * vy - uy * vx < 0 ? -a : a;
  };

  const ux = (x1p - cxp) / arx;
  const uy = (y1p - cyp) / ary;
  const vx = (-x1p - cxp) / arx;
  const vy = (-y1p - cyp) / ary;

  const theta1 = angle(1, 0, ux, uy);
  let deltaTheta = angle(ux, uy, vx, vy);
  if (sweepFlag === 0 && deltaTheta > 0) deltaTheta -= Math.PI * 2;
  if (sweepFlag === 1 && deltaTheta < 0) deltaTheta += Math.PI * 2;

  const segments = Math.max(1, Math.ceil(Math.abs(deltaTheta) / (Math.PI / 2)));
  const step = deltaTheta / segments;
  const t = (4 / 3) * Math.tan(step / 4);
  const out: string[] = [];

  for (let i = 0; i < segments; i += 1) {
    const a1 = theta1 + i * step;
    const a2 = a1 + step;
    const cos1 = Math.cos(a1);
    const sin1 = Math.sin(a1);
    const cos2 = Math.cos(a2);
    const sin2 = Math.sin(a2);

    const p1x = arx * (cos1 - t * sin1);
    const p1y = ary * (sin1 + t * cos1);
    const p2x = arx * (cos2 + t * sin2);
    const p2y = ary * (sin2 - t * cos2);
    const ex = arx * cos2;
    const ey = ary * sin2;

    const wp1x = cosPhi * p1x - sinSin * p1y + cx;
    const wp1y = sinSin * p1x + cosPhi * p1y + cy;
    const wp2x = cosPhi * p2x - sinSin * p2y + cx;
    const wp2y = sinSin * p2x + cosPhi * p2y + cy;
    const wex = cosPhi * ex - sinSin * ey + cx;
    const wey = sinSin * ex + cosPhi * ey + cy;

    const [tc1x, tc1y] = applyMatrix(m, wp1x, wp1y);
    const [tc2x, tc2y] = applyMatrix(m, wp2x, wp2y);
    const [tex, tey] = applyMatrix(m, wex, wey);
    out.push(
      `C ${fmt(tc1x)} ${fmt(tc1y)} ${fmt(tc2x)} ${fmt(tc2y)} ${fmt(tex)} ${fmt(tey)}`,
    );
  }

  return out.join(' ');
};

/**
 * Normalizes any valid SVG path `d` string to absolute commands transformed
 * by `matrix`, and records approximate bounds into `bounds`.
 */
export const transformPathData = (
  d: string,
  matrix: Matrix2D,
  bounds: BoundsTracker,
): string => {
  const tokens = d.match(PATH_TOKEN_RE);
  if (!tokens || tokens.length === 0) return '';

  const out: string[] = [];
  let i = 0;
  let cmd = '';
  let curX = 0;
  let curY = 0;
  let startX = 0;
  let startY = 0;
  let lastCtrlX = 0;
  let lastCtrlY = 0;
  let lastCmd = '';

  const nextNum = (): number => {
    const val = Number(tokens[i]);
    i += 1;
    return Number.isFinite(val) ? val : 0;
  };

  while (i < tokens.length) {
    if (isCommand(tokens[i])) {
      cmd = tokens[i];
      i += 1;
    } else if (!cmd) {
      break;
    }

    const upper = cmd.toUpperCase();
    const rel = cmd !== upper;

    switch (upper) {
      case 'M': {
        if (i + 1 >= tokens.length) {
          i = tokens.length;
          break;
        }
        const nx = (rel ? curX : 0) + nextNum();
        const ny = (rel ? curY : 0) + nextNum();
        curX = nx;
        curY = ny;
        startX = nx;
        startY = ny;
        const [tx, ty] = applyMatrix(matrix, nx, ny);
        includePoint(bounds, tx, ty);
        out.push(`M ${fmt(tx)} ${fmt(ty)}`);
        // Subsequent coordinate pairs after M are implicit L/l
        cmd = rel ? 'l' : 'L';
        lastCmd = 'M';
        break;
      }
      case 'L': {
        if (i + 1 >= tokens.length) {
          i = tokens.length;
          break;
        }
        const nx = (rel ? curX : 0) + nextNum();
        const ny = (rel ? curY : 0) + nextNum();
        curX = nx;
        curY = ny;
        const [tx, ty] = applyMatrix(matrix, nx, ny);
        includePoint(bounds, tx, ty);
        out.push(`L ${fmt(tx)} ${fmt(ty)}`);
        lastCmd = 'L';
        break;
      }
      case 'H': {
        const nx = (rel ? curX : 0) + nextNum();
        curX = nx;
        const [tx, ty] = applyMatrix(matrix, curX, curY);
        includePoint(bounds, tx, ty);
        out.push(`L ${fmt(tx)} ${fmt(ty)}`);
        lastCmd = 'H';
        break;
      }
      case 'V': {
        const ny = (rel ? curY : 0) + nextNum();
        curY = ny;
        const [tx, ty] = applyMatrix(matrix, curX, curY);
        includePoint(bounds, tx, ty);
        out.push(`L ${fmt(tx)} ${fmt(ty)}`);
        lastCmd = 'V';
        break;
      }
      case 'C': {
        if (i + 5 >= tokens.length) {
          i = tokens.length;
          break;
        }
        const x1 = (rel ? curX : 0) + nextNum();
        const y1 = (rel ? curY : 0) + nextNum();
        const x2 = (rel ? curX : 0) + nextNum();
        const y2 = (rel ? curY : 0) + nextNum();
        const x = (rel ? curX : 0) + nextNum();
        const y = (rel ? curY : 0) + nextNum();
        lastCtrlX = x2;
        lastCtrlY = y2;
        curX = x;
        curY = y;
        const [tc1x, tc1y] = applyMatrix(matrix, x1, y1);
        const [tc2x, tc2y] = applyMatrix(matrix, x2, y2);
        const [tx, ty] = applyMatrix(matrix, x, y);
        includePoint(bounds, tc1x, tc1y);
        includePoint(bounds, tc2x, tc2y);
        includePoint(bounds, tx, ty);
        out.push(
          `C ${fmt(tc1x)} ${fmt(tc1y)} ${fmt(tc2x)} ${fmt(tc2y)} ${fmt(tx)} ${fmt(ty)}`,
        );
        lastCmd = 'C';
        break;
      }
      case 'S': {
        if (i + 3 >= tokens.length) {
          i = tokens.length;
          break;
        }
        const x1 =
          lastCmd === 'C' || lastCmd === 'S' ? 2 * curX - lastCtrlX : curX;
        const y1 =
          lastCmd === 'C' || lastCmd === 'S' ? 2 * curY - lastCtrlY : curY;
        const x2 = (rel ? curX : 0) + nextNum();
        const y2 = (rel ? curY : 0) + nextNum();
        const x = (rel ? curX : 0) + nextNum();
        const y = (rel ? curY : 0) + nextNum();
        lastCtrlX = x2;
        lastCtrlY = y2;
        curX = x;
        curY = y;
        const [tc1x, tc1y] = applyMatrix(matrix, x1, y1);
        const [tc2x, tc2y] = applyMatrix(matrix, x2, y2);
        const [tx, ty] = applyMatrix(matrix, x, y);
        includePoint(bounds, tc1x, tc1y);
        includePoint(bounds, tc2x, tc2y);
        includePoint(bounds, tx, ty);
        out.push(
          `C ${fmt(tc1x)} ${fmt(tc1y)} ${fmt(tc2x)} ${fmt(tc2y)} ${fmt(tx)} ${fmt(ty)}`,
        );
        lastCmd = 'S';
        break;
      }
      case 'Q': {
        if (i + 3 >= tokens.length) {
          i = tokens.length;
          break;
        }
        const x1 = (rel ? curX : 0) + nextNum();
        const y1 = (rel ? curY : 0) + nextNum();
        const x = (rel ? curX : 0) + nextNum();
        const y = (rel ? curY : 0) + nextNum();
        lastCtrlX = x1;
        lastCtrlY = y1;
        curX = x;
        curY = y;
        const [tc1x, tc1y] = applyMatrix(matrix, x1, y1);
        const [tx, ty] = applyMatrix(matrix, x, y);
        includePoint(bounds, tc1x, tc1y);
        includePoint(bounds, tx, ty);
        out.push(`Q ${fmt(tc1x)} ${fmt(tc1y)} ${fmt(tx)} ${fmt(ty)}`);
        lastCmd = 'Q';
        break;
      }
      case 'T': {
        if (i + 1 >= tokens.length) {
          i = tokens.length;
          break;
        }
        const x1 =
          lastCmd === 'Q' || lastCmd === 'T' ? 2 * curX - lastCtrlX : curX;
        const y1 =
          lastCmd === 'Q' || lastCmd === 'T' ? 2 * curY - lastCtrlY : curY;
        const x = (rel ? curX : 0) + nextNum();
        const y = (rel ? curY : 0) + nextNum();
        lastCtrlX = x1;
        lastCtrlY = y1;
        curX = x;
        curY = y;
        const [tc1x, tc1y] = applyMatrix(matrix, x1, y1);
        const [tx, ty] = applyMatrix(matrix, x, y);
        includePoint(bounds, tc1x, tc1y);
        includePoint(bounds, tx, ty);
        out.push(`Q ${fmt(tc1x)} ${fmt(tc1y)} ${fmt(tx)} ${fmt(ty)}`);
        lastCmd = 'T';
        break;
      }
      case 'A': {
        if (i + 6 >= tokens.length) {
          i = tokens.length;
          break;
        }
        const rx = nextNum();
        const ry = nextNum();
        const rot = nextNum();
        const largeArc = nextNum() ? 1 : 0;
        const sweep = nextNum() ? 1 : 0;
        const x = (rel ? curX : 0) + nextNum();
        const y = (rel ? curY : 0) + nextNum();
        const seg = transformArcEndpoint(
          curX,
          curY,
          rx,
          ry,
          rot,
          largeArc,
          sweep,
          x,
          y,
          matrix,
        );
        const [tsX, tsY] = applyMatrix(matrix, curX, curY);
        const [teX, teY] = applyMatrix(matrix, x, y);
        includePoint(bounds, tsX, tsY);
        includePoint(bounds, teX, teY);
        curX = x;
        curY = y;
        out.push(seg);
        lastCmd = 'A';
        break;
      }
      case 'Z': {
        curX = startX;
        curY = startY;
        out.push('Z');
        lastCmd = 'Z';
        break;
      }
      default:
        i += 1;
        break;
    }
  }

  return out.join(' ');
};

/**
 * Parses, sanitizes, and normalizes raw SVG XML into a Shear Studio-ready
 * vector object scaled in canonical inches (96 DPI).
 */
export const parseSvgToObject = (
  rawSvg: string,
  options: ParseSvgOptions = {},
): ParsedSvgResult => {
  if (!rawSvg || !rawSvg.trim()) {
    throw new Error('SVG content is empty.');
  }
  if (rawSvg.length > MAX_SVG_BYTES) {
    throw new Error('SVG exceeds the 2 MB size limit.');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('Invalid SVG XML markup.');
  }

  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg') {
    throw new Error('Root element is not an <svg> document.');
  }

  const warnings: string[] = [];
  const extractedPaths: string[] = [];
  const bounds = createBoundsTracker();
  let shapeCount = 0;
  let filledCount = 0;
  let strokedOnlyCount = 0;
  let detectedColor: string | null = null;
  let skippedUnsupported = 0;

  const walk = (el: Element, parentMatrix: Matrix2D): void => {
    const tag = el.tagName.toLowerCase();

    if (
      tag === 'script' ||
      tag === 'style' ||
      tag === 'defs' ||
      tag === 'clippath' ||
      tag === 'mask' ||
      tag === 'filter' ||
      tag === 'pattern' ||
      tag === 'marker' ||
      tag === 'symbol' ||
      tag === 'foreignobject' ||
      tag === 'title' ||
      tag === 'desc' ||
      tag === 'metadata' ||
      tag === 'image'
    ) {
      if (tag === 'image') skippedUnsupported += 1;
      return;
    }

    const display = parseInlineStyleProp(el, 'display') ?? el.getAttribute('display');
    if (display && display.trim().toLowerCase() === 'none') return;

    const currentMatrix = multiplyMatrix(
      parentMatrix,
      parseTransform(el.getAttribute('transform')),
    );

    if (SHAPE_TAGS.has(tag)) {
      if (shapeCount >= MAX_SVG_SHAPES) {
        if (!warnings.some((w) => w.includes('shape limit'))) {
          warnings.push(
            `Reached ${MAX_SVG_SHAPES}-shape limit; remaining elements were skipped.`,
          );
        }
        return;
      }

      const rawD = shapeToPathData(el);
      if (!rawD) return;

      const fill = getEffectivePaintProp(el, 'fill');
      const stroke = getEffectivePaintProp(el, 'stroke');
      const fillIsNone = fill?.toLowerCase() === 'none';
      const strokeActive = Boolean(stroke && stroke.toLowerCase() !== 'none');

      if (fillIsNone && strokeActive) {
        strokedOnlyCount += 1;
      } else {
        filledCount += 1;
      }

      if (!detectedColor) {
        detectedColor =
          normalizeHexColor(fillIsNone ? stroke : fill) ??
          normalizeHexColor(stroke);
      }

      const transformed = transformPathData(rawD, currentMatrix, bounds);
      if (transformed) {
        extractedPaths.push(transformed);
        shapeCount += 1;
      }
      return;
    }

    if (CONTAINER_TAGS.has(tag) || tag === 'a') {
      for (const child of Array.from(el.children)) {
        walk(child, currentMatrix);
      }
      return;
    }

    if (tag === 'text' || tag === 'tspan') {
      skippedUnsupported += 1;
    }
  };

  walk(root, IDENTITY);

  if (extractedPaths.length === 0) {
    throw new Error(
      'No supported vector paths or shapes were found in this SVG.',
    );
  }

  if (skippedUnsupported > 0) {
    warnings.push(
      `Skipped ${skippedUnsupported} unsupported element(s) (e.g. text or embedded raster images).`,
    );
  }

  // Prefer explicit viewBox so icons with intentional padding stay well-proportioned
  const viewBoxNums = parseNumberList(root.getAttribute('viewBox'));
  let srcMinX = bounds.minX;
  let srcMinY = bounds.minY;
  let srcW = bounds.maxX - bounds.minX;
  let srcH = bounds.maxY - bounds.minY;

  if (
    viewBoxNums.length === 4 &&
    viewBoxNums[2] > 0 &&
    viewBoxNums[3] > 0
  ) {
    srcMinX = viewBoxNums[0];
    srcMinY = viewBoxNums[1];
    srcW = viewBoxNums[2];
    srcH = viewBoxNums[3];
  } else if (srcW <= 0 || srcH <= 0) {
    const rw = parseLengthToPx(root.getAttribute('width'));
    const rh = parseLengthToPx(root.getAttribute('height'));
    if (rw && rh) {
      srcMinX = 0;
      srcMinY = 0;
      srcW = rw;
      srcH = rh;
    }
  }

  if (!Number.isFinite(srcW) || !Number.isFinite(srcH) || srcW <= 0 || srcH <= 0) {
    throw new Error('Could not determine valid dimensions for this SVG.');
  }

  const maxSizeIn = Math.max(0.25, Math.min(24, options.maxSizeIn ?? 3));
  const scale = maxSizeIn / Math.max(srcW, srcH);
  const normMatrix: Matrix2D = [
    scale,
    0,
    0,
    scale,
    -srcMinX * scale,
    -srcMinY * scale,
  ];

  const finalBounds = createBoundsTracker();
  const normalizedParts = extractedPaths
    .map((d) => transformPathData(d, normMatrix, finalBounds))
    .filter(Boolean);

  const combinedPathData = normalizedParts.join(' ');
  if (combinedPathData.length > MAX_PATH_DATA_LENGTH) {
    throw new Error(
      'Normalized SVG path data is too large to import safely.',
    );
  }

  const isStrokeOnly = strokedOnlyCount > 0 && filledCount === 0;
  const width = Math.max(0.01, Math.round(srcW * scale * 10000) / 10000);
  const height = Math.max(0.01, Math.round(srcH * scale * 10000) / 10000);

  return {
    name: options.name?.trim() || 'Imported SVG',
    pathData: combinedPathData,
    width,
    height,
    color: detectedColor ?? options.defaultColor ?? '#10b981',
    operation: options.operation ?? (isStrokeOnly ? 'draw' : 'cut'),
    shapeCount,
    isStrokeOnly,
    warnings,
  };
};
