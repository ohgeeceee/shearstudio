/**
 * src/geometry/align.ts
 *
 * Alignment and distribution math for Shear Studio objects.
 * Conforms strictly to AlignMode, DistributeAxis, and MatPreset from `src/types/shear.ts`.
 */

import {
  MAT_PRESETS,
  type AlignMode,
  type DistributeAxis,
  type MatPreset,
  type ShearObject,
} from '../types/shear';
import { getEnclosingBounds, getObjectBounds } from './bounds';

/**
 * Aligns a collection of ShearObjects along the specified mode.
 * Returns new object instances with updated x and/or y positions.
 */
export const alignObjects = (
  objects: ShearObject[],
  mode: AlignMode,
  matPreset: MatPreset = '12x12',
): ShearObject[] => {
  if (objects.length === 0) return [];

  const enclosing = getEnclosingBounds(objects);
  if (!enclosing) return objects;

  if (mode === 'center-mat') {
    const mat = MAT_PRESETS[matPreset];
    const matCenterX = mat.widthIn / 2;
    const matCenterY = mat.heightIn / 2;
    const deltaX = matCenterX - enclosing.centerX;
    const deltaY = matCenterY - enclosing.centerY;

    return objects.map((obj) => ({
      ...obj,
      x: obj.x + deltaX,
      y: obj.y + deltaY,
    }));
  }

  return objects.map((obj) => {
    const b = getObjectBounds(obj);

    switch (mode) {
      case 'left':
        return { ...obj, x: enclosing.minX };
      case 'center-h':
        return { ...obj, x: enclosing.centerX - b.width / 2 };
      case 'right':
        return { ...obj, x: enclosing.maxX - b.width };
      case 'top':
        return { ...obj, y: enclosing.minY };
      case 'center-v':
        return { ...obj, y: enclosing.centerY - b.height / 2 };
      case 'bottom':
        return { ...obj, y: enclosing.maxY - b.height };
      default:
        return obj;
    }
  });
};

/**
 * Distributes three or more ShearObjects along an axis with equal gaps.
 */
export const distributeObjects = (
  objects: ShearObject[],
  axis: DistributeAxis,
): ShearObject[] => {
  if (objects.length < 3) return objects;

  // Clone objects list to avoid mutating input array order
  const sorted = [...objects];

  if (axis === 'horizontal') {
    sorted.sort((a, b) => getObjectBounds(a).minX - getObjectBounds(b).minX);
    const firstBounds = getObjectBounds(sorted[0]);
    const lastBounds = getObjectBounds(sorted[sorted.length - 1]);

    const totalSpan = lastBounds.maxX - firstBounds.minX;
    const totalObjectWidth = sorted.reduce(
      (sum, obj) => sum + getObjectBounds(obj).width,
      0,
    );
    const availableGap = totalSpan - totalObjectWidth;
    const gapPerItem = availableGap / (sorted.length - 1);

    let currentX = firstBounds.minX;
    return sorted.map((obj, index) => {
      const b = getObjectBounds(obj);
      if (index === 0) {
        currentX += b.width + gapPerItem;
        return obj;
      }
      if (index === sorted.length - 1) {
        return { ...obj, x: lastBounds.maxX - b.width };
      }
      const newX = currentX;
      currentX += b.width + gapPerItem;
      return { ...obj, x: newX };
    });
  } else {
    sorted.sort((a, b) => getObjectBounds(a).minY - getObjectBounds(b).minY);
    const firstBounds = getObjectBounds(sorted[0]);
    const lastBounds = getObjectBounds(sorted[sorted.length - 1]);

    const totalSpan = lastBounds.maxY - firstBounds.minY;
    const totalObjectHeight = sorted.reduce(
      (sum, obj) => sum + getObjectBounds(obj).height,
      0,
    );
    const availableGap = totalSpan - totalObjectHeight;
    const gapPerItem = availableGap / (sorted.length - 1);

    let currentY = firstBounds.minY;
    return sorted.map((obj, index) => {
      const b = getObjectBounds(obj);
      if (index === 0) {
        currentY += b.height + gapPerItem;
        return obj;
      }
      if (index === sorted.length - 1) {
        return { ...obj, y: lastBounds.maxY - b.height };
      }
      const newY = currentY;
      currentY += b.height + gapPerItem;
      return { ...obj, y: newY };
    });
  }
};
