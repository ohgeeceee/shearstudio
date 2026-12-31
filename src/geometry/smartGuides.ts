/**
 * src/geometry/smartGuides.ts
 *
 * Photoshop-style smart alignment snap guides and drag-and-drop layer reorder
 * helpers. Zero DOM dependencies.
 */

import {
  MAT_PRESETS,
  type MatPreset,
  type ShearObject,
} from '../types/shear';
import { getObjectBounds, type BoundingBox } from './bounds';

export interface SmartGuide {
  axis: 'x' | 'y';
  /** Coordinate on the cutting mat in canonical inches */
  posIn: number;
}

export interface SmartSnapResult {
  dx: number;
  dy: number;
  guides: SmartGuide[];
}

/**
 * Given the dragged selection's bounding box, finds the closest horizontal and
 * vertical alignment matches against the cutting mat center/edges and all other
 * visible objects within `thresholdIn`.
 */
export const computeSmartSnap = (
  movingBounds: BoundingBox,
  otherObjects: ShearObject[],
  matPreset: MatPreset,
  thresholdIn = 0.14,
): SmartSnapResult => {
  const mat = MAT_PRESETS[matPreset];

  const targetXs: number[] = [0, mat.widthIn / 2, mat.widthIn];
  const targetYs: number[] = [0, mat.heightIn / 2, mat.heightIn];

  for (const obj of otherObjects) {
    if (!obj.visible) continue;
    const b = getObjectBounds(obj);
    targetXs.push(b.minX, b.centerX, b.maxX);
    targetYs.push(b.minY, b.centerY, b.maxY);
  }

  const movingXs = [movingBounds.minX, movingBounds.centerX, movingBounds.maxX];
  const movingYs = [movingBounds.minY, movingBounds.centerY, movingBounds.maxY];

  let bestDx = 0;
  let bestAbsX = thresholdIn + 1e-6;
  let guideX: number | null = null;

  for (const mx of movingXs) {
    for (const tx of targetXs) {
      const diff = tx - mx;
      const absDiff = Math.abs(diff);
      if (absDiff < bestAbsX) {
        bestAbsX = absDiff;
        bestDx = diff;
        guideX = tx;
      }
    }
  }

  let bestDy = 0;
  let bestAbsY = thresholdIn + 1e-6;
  let guideY: number | null = null;

  for (const my of movingYs) {
    for (const ty of targetYs) {
      const diff = ty - my;
      const absDiff = Math.abs(diff);
      if (absDiff < bestAbsY) {
        bestAbsY = absDiff;
        bestDy = diff;
        guideY = ty;
      }
    }
  }

  const guides: SmartGuide[] = [];
  if (guideX !== null) guides.push({ axis: 'x', posIn: guideX });
  if (guideY !== null) guides.push({ axis: 'y', posIn: guideY });

  return { dx: bestDx, dy: bestDy, guides };
};

/**
 * Reorders `objects` so `draggedId` moves to the visual slot occupied by
 * `targetId` (respecting descending zIndex layer list order), returning new
 * objects with normalized sequential `zIndex` values (0..n-1).
 */
export const reorderLayersByDrop = (
  objects: ShearObject[],
  draggedId: string,
  targetId: string,
): ShearObject[] => {
  if (draggedId === targetId || objects.length < 2) return objects;

  // Sort bottom-to-top (ascending zIndex)
  const ascending = objects.slice().sort((a, b) => a.zIndex - b.zIndex);
  const fromIdx = ascending.findIndex((o) => o.id === draggedId);
  const toIdx = ascending.findIndex((o) => o.id === targetId);
  if (fromIdx === -1 || toIdx === -1) return objects;

  const [moved] = ascending.splice(fromIdx, 1);
  ascending.splice(toIdx, 0, moved);

  return ascending.map((obj, idx) => ({ ...obj, zIndex: idx }));
};
