/**
 * src/features/trace/traceImage.ts
 *
 * Pure TypeScript raster-to-vector cut-path tracer (PNG/JPG/WebP -> SVG path).
 * Uses alpha-aware luminance thresholding, connected-component despeckle,
 * directed boundary-loop extraction, and Douglas-Peucker simplification.
 *
 * Conforms strictly to `TraceOptions` in `src/types/shear.ts`.
 */

import type { TraceOptions } from '../../types/shear';

export interface ImageDataLike {
  width: number;
  height: number;
  data: Uint8ClampedArray | number[];
}

export interface TraceResult {
  name: string;
  pathData: string;
  /** Normalized bounding width in canonical inches */
  width: number;
  /** Normalized bounding height in canonical inches */
  height: number;
  color: string;
  contourCount: number;
  vertexCount: number;
  warnings: string[];
}

export interface TraceImageOptions extends TraceOptions {
  /** Invert foreground/background threshold (trace light shapes on dark backgrounds) */
  invert?: boolean;
  /** Maximum width or height on mat in canonical inches (default: 3) */
  maxSizeIn?: number;
  /** Display name for the traced layer */
  name?: string;
  /** Hex color for the resulting cut layer */
  color?: string;
}

interface Point {
  x: number;
  y: number;
}

const fmt = (n: number): string => {
  const rounded = Math.round(n * 10000) / 10000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

/**
 * Converts RGBA pixels into a binary foreground mask (1 = ink/object, 0 = background).
 */
const buildBinaryMask = (
  img: ImageDataLike,
  threshold: number,
  invert: boolean,
): Uint8Array => {
  const { width, height, data } = img;
  const mask = new Uint8Array(width * height);
  const clampedThreshold = Math.max(0, Math.min(255, threshold));

  for (let i = 0; i < width * height; i += 1) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const a = data[i * 4 + 3];

    // Transparent pixels are always treated as background
    if (a < 128) {
      mask[i] = 0;
      continue;
    }

    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
    const isDark = luminance <= clampedThreshold;
    mask[i] = invert ? (isDark ? 0 : 1) : isDark ? 1 : 0;
  }

  return mask;
};

/**
 * Removes connected foreground islands smaller than `minArea` pixels.
 */
const despeckleMask = (
  mask: Uint8Array,
  width: number,
  height: number,
  minArea: number,
): number => {
  if (minArea <= 1) return 0;

  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let removedIslands = 0;

  for (let idx = 0; idx < width * height; idx += 1) {
    if (mask[idx] === 0 || visited[idx] === 1) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = idx;
    visited[idx] = 1;

    while (head < tail) {
      const cur = queue[head++];
      const x = cur % width;
      const y = (cur - x) / width;

      if (x > 0) {
        const next = cur - 1;
        if (mask[next] === 1 && visited[next] === 0) {
          visited[next] = 1;
          queue[tail++] = next;
        }
      }
      if (x + 1 < width) {
        const next = cur + 1;
        if (mask[next] === 1 && visited[next] === 0) {
          visited[next] = 1;
          queue[tail++] = next;
        }
      }
      if (y > 0) {
        const next = cur - width;
        if (mask[next] === 1 && visited[next] === 0) {
          visited[next] = 1;
          queue[tail++] = next;
        }
      }
      if (y + 1 < height) {
        const next = cur + width;
        if (mask[next] === 1 && visited[next] === 0) {
          visited[next] = 1;
          queue[tail++] = next;
        }
      }
    }

    if (tail < minArea) {
      for (let k = 0; k < tail; k += 1) {
        mask[queue[k]] = 0;
      }
      removedIslands += 1;
    }
  }

  return removedIslands;
};

/**
 * Extracts closed pixel-edge contour loops from a binary mask using directed
 * boundary edges (keeps foreground pixels strictly on the right side).
 */
const extractContourLoops = (
  mask: Uint8Array,
  width: number,
  height: number,
): Point[][] => {
  const isFilled = (x: number, y: number): boolean =>
    x >= 0 && x < width && y >= 0 && y < height && mask[y * width + x] === 1;

  // Map from vertex key "x,y" to list of outgoing directed edges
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
      // Top edge -> go right
      if (!isFilled(x, y - 1)) addEdge(x, y, x + 1, y);
      // Right edge -> go down
      if (!isFilled(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1);
      // Bottom edge -> go left
      if (!isFilled(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1);
      // Left edge -> go up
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

        // Prefer turning right (hugging outer edge cleanly) at 4-way saddle corners
        let chosen = unused[0];
        if (unused.length > 1) {
          const rightDx = -prevDy;
          const rightDy = prevDx;
          const rightTurn = unused.find(
            (e) => e.toX - curX === rightDx && e.toY - curY === rightDy,
          );
          if (rightTurn) {
            chosen = rightTurn;
          }
        }

        chosen.used = true;
        const dx = chosen.toX - curX;
        const dy = chosen.toY - curY;

        // Collapse strictly collinear pixel runs immediately
        if (dx !== prevDx || dy !== prevDy) {
          loop.push({ x: curX, y: curY });
        }

        prevDx = dx;
        prevDy = dy;
        curX = chosen.toX;
        curY = chosen.toY;
      }

      if (loop.length >= 3) {
        loops.push(loop);
      }
    }
  }

  return loops;
};

const perpendicularDistance = (p: Point, a: Point, b: Point): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(p.x - a.x, p.y - a.y);
  }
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

const simplifyClosedLoop = (loop: Point[], smoothing: number): Point[] => {
  if (loop.length <= 4 || smoothing <= 0) return loop;
  // Map smoothing slider (0..10) to a reasonable pixel tolerance (0..2.2 px)
  const epsilon = (Math.max(0, Math.min(10, smoothing)) / 10) * 2.2;
  const closed = [...loop, loop[0]];
  const simplified = douglasPeucker(closed, epsilon);
  if (simplified.length > 1) {
    simplified.pop();
  }
  return simplified.length >= 3 ? simplified : loop;
};

/**
 * Traces raster ImageData into a normalized SVG cut path in canonical inches.
 */
export const traceImageData = (
  imageData: ImageDataLike,
  options: TraceImageOptions,
): TraceResult => {
  const { width: imgW, height: imgH } = imageData;
  if (imgW <= 0 || imgH <= 0) {
    throw new Error('Image dimensions must be positive.');
  }

  const warnings: string[] = [];
  const mask = buildBinaryMask(
    imageData,
    options.threshold,
    Boolean(options.invert),
  );

  const removedIslands = despeckleMask(
    mask,
    imgW,
    imgH,
    Math.max(0, Math.floor(options.despeckle)),
  );
  if (removedIslands > 0) {
    warnings.push(`Removed ${removedIslands} tiny speck(s) below despeckle threshold.`);
  }

  const rawLoops = extractContourLoops(mask, imgW, imgH);
  if (rawLoops.length === 0) {
    throw new Error(
      'No shapes detected. Try adjusting the Threshold slider or toggling Invert.',
    );
  }

  const simplifiedLoops = rawLoops.map((loop) =>
    simplifyClosedLoop(loop, options.smoothing),
  );

  // Measure tight bounding box across traced contours
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const loop of simplifiedLoops) {
    for (const pt of loop) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  const srcW = Math.max(1, maxX - minX);
  const srcH = Math.max(1, maxY - minY);
  const maxSizeIn = Math.max(0.25, Math.min(24, options.maxSizeIn ?? 3));
  const scale = maxSizeIn / Math.max(srcW, srcH);

  const pathParts: string[] = [];
  let vertexCount = 0;

  for (const loop of simplifiedLoops) {
    const first = loop[0];
    const cmds = [
      `M ${fmt((first.x - minX) * scale)} ${fmt((first.y - minY) * scale)}`,
    ];
    for (let i = 1; i < loop.length; i += 1) {
      const pt = loop[i];
      cmds.push(
        `L ${fmt((pt.x - minX) * scale)} ${fmt((pt.y - minY) * scale)}`,
      );
    }
    cmds.push('Z');
    pathParts.push(cmds.join(' '));
    vertexCount += loop.length;
  }

  return {
    name: options.name?.trim() || 'Traced Image',
    pathData: pathParts.join(' '),
    width: Math.max(0.05, Math.round(srcW * scale * 10000) / 10000),
    height: Math.max(0.05, Math.round(srcH * scale * 10000) / 10000),
    color: options.color ?? '#1e293b',
    contourCount: simplifiedLoops.length,
    vertexCount,
    warnings,
  };
};

/**
 * Decodes a browser File (PNG/JPG/WebP) into downscaled ImageData for fast tracing.
 */
export const loadImageDataFromFile = async (
  file: File,
  maxDimension = 220,
): Promise<{ imageData: ImageData; previewUrl: string }> => {
  const previewUrl = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image file.'));
    el.src = previewUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    URL.revokeObjectURL(previewUrl);
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  ctx.drawImage(img, 0, 0, targetW, targetH);
  const imageData = ctx.getImageData(0, 0, targetW, targetH);
  return { imageData, previewUrl };
};
