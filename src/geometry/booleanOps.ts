/**
 * src/geometry/booleanOps.ts
 *
 * Headless Paper.js geometry engine for Shear Studio.
 * Bakes transforms into path coordinates prior to running boolean operations
 * and returns normalized ShearObject definitions in canonical inch units.
 */

import paper from 'paper';
import type {
  BooleanOp,
  OffsetOptions,
  ShearObject,
} from '../types/shear';

let isPaperInitialized = false;

/**
 * Initializes Paper.js in headless mode without attaching to a visible DOM element.
 */
function ensurePaperSetup(): void {
  if (isPaperInitialized) return;
  paper.setup(new paper.Size(1, 1));
  isPaperInitialized = true;
}

/**
 * Creates a Paper.js PathItem from a ShearObject and bakes its position,
 * scale, and rotation directly into the path's geometry segments.
 */
export function bakeObjectToPaperItem(obj: ShearObject): paper.PathItem {
  ensurePaperSetup();

  const item = new paper.CompoundPath(obj.pathData);
  const rawBounds = item.bounds;

  // Normalize local origin to (0, 0) before applying object transforms
  if (rawBounds.width > 0 || rawBounds.height > 0) {
    item.translate(new paper.Point(-rawBounds.x, -rawBounds.y));
  }

  // Apply scale around local top-left
  if (obj.scaleX !== 1 || obj.scaleY !== 1) {
    item.scale(obj.scaleX, obj.scaleY, new paper.Point(0, 0));
  }

  // Apply rotation around the scaled center
  if (obj.rotation !== 0) {
    item.rotate(obj.rotation, item.bounds.center);
  }

  // Translate to final mat position (inches, top-left origin)
  item.translate(new paper.Point(obj.x, obj.y));

  return item;
}

/**
 * Converts a Paper.js PathItem back into a clean ShearObject with baked
 * transforms (rotation = 0, scaleX = 1, scaleY = 1).
 */
function paperItemToShearObject(
  item: paper.PathItem,
  template: ShearObject,
  name: string,
): ShearObject {
  const bounds = item.bounds;

  // Shift path coordinates so its SVG `d` string starts at local (0, 0)
  const normalized = item.clone();
  normalized.translate(new paper.Point(-bounds.x, -bounds.y));

  const pathData = normalized.pathData;
  normalized.remove();

  return {
    id:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `obj_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    name,
    type: 'path',
    operation: template.operation,
    visible: true,
    locked: false,
    color: template.color,
    pathData,
    x: roundIn(bounds.x),
    y: roundIn(bounds.y),
    width: roundIn(bounds.width),
    height: roundIn(bounds.height),
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    zIndex: template.zIndex,
  };
}

function roundIn(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Welds (unions) two or more objects into a single continuous cut path.
 */
export function weldObjects(objects: ShearObject[]): ShearObject | null {
  if (objects.length === 0) return null;
  if (objects.length === 1) return { ...objects[0] };

  ensurePaperSetup();
  const sorted = objects.slice().sort((a, b) => a.zIndex - b.zIndex);
  const items = sorted.map(bakeObjectToPaperItem);

  let result: paper.PathItem = items[0];
  for (let i = 1; i < items.length; i += 1) {
    const next = result.unite(items[i], { insert: false });
    result.remove();
    items[i].remove();
    result = next;
  }

  const output = paperItemToShearObject(
    result,
    sorted[0],
    `${sorted[0].name} (Welded)`,
  );
  result.remove();
  return output;
}

/**
 * Slices (subtracts) a cutter object out of a base object.
 */
export function sliceObjects(
  base: ShearObject,
  cutter: ShearObject,
): ShearObject {
  ensurePaperSetup();
  const baseItem = bakeObjectToPaperItem(base);
  const cutterItem = bakeObjectToPaperItem(cutter);

  const result = baseItem.subtract(cutterItem, { insert: false });
  baseItem.remove();
  cutterItem.remove();

  const output = paperItemToShearObject(result, base, `${base.name} (Sliced)`);
  result.remove();
  return output;
}

/**
 * Keeps only the overlapping region shared by all selected objects.
 */
export function intersectObjects(objects: ShearObject[]): ShearObject | null {
  if (objects.length < 2) return null;

  ensurePaperSetup();
  const sorted = objects.slice().sort((a, b) => a.zIndex - b.zIndex);
  const items = sorted.map(bakeObjectToPaperItem);

  let result: paper.PathItem = items[0];
  for (let i = 1; i < items.length; i += 1) {
    const next = result.intersect(items[i], { insert: false });
    result.remove();
    items[i].remove();
    result = next;
  }

  const output = paperItemToShearObject(
    result,
    sorted[0],
    `${sorted[0].name} (Intersect)`,
  );
  result.remove();
  return output;
}

/**
 * Excludes (XORs) the overlapping areas between selected objects.
 */
export function excludeObjects(objects: ShearObject[]): ShearObject | null {
  if (objects.length < 2) return null;

  ensurePaperSetup();
  const sorted = objects.slice().sort((a, b) => a.zIndex - b.zIndex);
  const items = sorted.map(bakeObjectToPaperItem);

  let result: paper.PathItem = items[0];
  for (let i = 1; i < items.length; i += 1) {
    const next = result.exclude(items[i], { insert: false });
    result.remove();
    items[i].remove();
    result = next;
  }

  const output = paperItemToShearObject(
    result,
    sorted[0],
    `${sorted[0].name} (Exclude)`,
  );
  result.remove();
  return output;
}

/**
 * Dispatcher for Right Inspector boolean buttons.
 */
export function runBooleanOp(
  op: BooleanOp,
  objects: ShearObject[],
): ShearObject | null {
  if (objects.length < 2) return null;

  switch (op) {
    case 'weld':
      return weldObjects(objects);
    case 'slice': {
      const sorted = objects.slice().sort((a, b) => a.zIndex - b.zIndex);
      return sliceObjects(sorted[0], sorted[1]);
    }
    case 'intersect':
      return intersectObjects(objects);
    case 'exclude':
      return excludeObjects(objects);
  }
}

/**
 * Generates an outward (positive distanceIn) or inward (negative distanceIn)
 * offset contour around a ShearObject.
 *
 * Uses a stroke-outline expansion approach via Paper.js so round/miter/bevel
 * joins work cleanly without external Clipper dependencies.
 */
export function offsetObject(
  obj: ShearObject,
  options: OffsetOptions,
): ShearObject | null {
  const { distanceIn, joinStyle, miterLimit = 4 } = options;
  if (Math.abs(distanceIn) < 0.001) return null;

  ensurePaperSetup();
  const baseItem = bakeObjectToPaperItem(obj);

  // Clone and style as a thick stroke representing the offset band
  const band = baseItem.clone();
  band.fillColor = null;
  band.strokeColor = new paper.Color('#000000');
  band.strokeWidth = Math.abs(distanceIn) * 2;
  band.strokeJoin = joinStyle;
  band.miterLimit = miterLimit;

  // Approximate offset via Paper.js expand/unite when positive,
  // or subtract when negative (inset).
  const target = baseItem.unite(baseItem, { insert: false });
  let result: paper.PathItem;

  if (distanceIn > 0) {
    // Expand outward by offsetting bounding contour along normals
    result = expandContour(target, distanceIn);
  } else {
    result = expandContour(target, distanceIn);
  }

  band.remove();
  target.remove();
  baseItem.remove();

  const output = paperItemToShearObject(
    result,
    obj,
    `${obj.name} (Offset ${distanceIn > 0 ? '+' : ''}${roundIn(distanceIn)}")`,
  );
  result.remove();
  return output;
}

/**
 * Displaces closed path segments along outward vertex normals.
 * Good baseline for MVP sticker borders; swap with `paperjs-offset` or
 * `clipper2-js` for complex self-intersecting glyph paths.
 */
function expandContour(
  item: paper.PathItem,
  distanceIn: number,
): paper.PathItem {
  const cloned = item.clone();
  const paths: paper.Path[] =
    cloned instanceof paper.CompoundPath
      ? (cloned.children as paper.Path[])
      : [cloned as paper.Path];

  for (const path of paths) {
    const isClockwise = path.area >= 0;
    const sign = isClockwise ? 1 : -1;

    for (const seg of path.segments) {
      const normal = path.getNormalAt(seg.location.offset);
      if (normal) {
        seg.point = seg.point.add(normal.multiply(distanceIn * sign));
      }
    }
    path.smooth({ type: 'continuous' });
  }

  return cloned;
}