/**
 * src/geometry/bounds.ts
 *
 * Bounding-box and geometric extents calculation for Shear Studio objects.
 * Coordinates are canonical inches on the cutting mat.
 */

import type { ShearObject } from '../types/shear';

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

/**
 * Computes axis-aligned bounding box for a ShearObject taking scale into account.
 */
export const getObjectBounds = (obj: ShearObject): BoundingBox => {
  const effectiveWidth = Math.abs(obj.width * (obj.scaleX ?? 1));
  const effectiveHeight = Math.abs(obj.height * (obj.scaleY ?? 1));
  const minX = obj.x;
  const minY = obj.y;
  const maxX = minX + effectiveWidth;
  const maxY = minY + effectiveHeight;

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: effectiveWidth,
    height: effectiveHeight,
    centerX: minX + effectiveWidth / 2,
    centerY: minY + effectiveHeight / 2,
  };
};

/**
 * Computes enclosing bounding box for an array of ShearObjects.
 * Returns null if the array is empty.
 */
export const getEnclosingBounds = (
  objects: ShearObject[],
): BoundingBox | null => {
  if (objects.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const obj of objects) {
    const b = getObjectBounds(obj);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }

  const width = maxX - minX;
  const height = maxY - minY;

  return {
    minX,
    minY,
    maxX,
    maxY,
    width,
    height,
    centerX: minX + width / 2,
    centerY: minY + height / 2,
  };
};

/**
 * Checks if a point (x, y) falls inside or on the boundaries of a BoundingBox.
 */
export const isPointInBounds = (
  x: number,
  y: number,
  bounds: BoundingBox,
): boolean => {
  return (
    x >= bounds.minX &&
    x <= bounds.maxX &&
    y >= bounds.minY &&
    y <= bounds.maxY
  );
};

/**
 * Checks if two bounding boxes overlap or touch.
 */
export const doBoundsIntersect = (
  a: BoundingBox,
  b: BoundingBox,
): boolean => {
  return !(
    a.maxX < b.minX ||
    a.minX > b.maxX ||
    a.maxY < b.minY ||
    a.minY > b.maxY
  );
};
