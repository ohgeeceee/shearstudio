import type { MatDimensions, ShearObject } from '../types/shear';

/** Local-inch path for a rounded rectangle with its bbox at (0,0)-(w,h). */
export function roundedRectPath(width: number, height: number, radius: number): string {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  if (r === 0) return `M 0 0 H ${width} V ${height} H 0 Z`;

  return (
    `M ${r} 0 H ${width - r} ` +
    `A ${r} ${r} 0 0 1 ${width} ${r} V ${height - r} ` +
    `A ${r} ${r} 0 0 1 ${width - r} ${height} H ${r} ` +
    `A ${r} ${r} 0 0 1 0 ${height - r} V ${r} ` +
    `A ${r} ${r} 0 0 1 ${r} 0 Z`
  );
}

/**
 * Finds the first free 1-inch grid cell for a new shape, scanning from the
 * top-left. Falls back to the center of the mat when the sheet is full.
 */
export function findFreePosition(
  objects: ShearObject[],
  mat: MatDimensions,
  width: number,
  height: number,
): { x: number; y: number } {
  const margin = 1;
  const step = 1;

  for (let y = margin; y <= mat.heightIn - height - margin + 1e-6; y += step) {
    for (let x = margin; x <= mat.widthIn - width - margin + 1e-6; x += step) {
      const overlaps = objects.some((obj) => {
        const objW = Math.abs(obj.width * obj.scaleX);
        const objH = Math.abs(obj.height * obj.scaleY);
        return (
          x < obj.x + objW &&
          x + width > obj.x &&
          y < obj.y + objH &&
          y + height > obj.y
        );
      });
      if (!overlaps) return { x, y };
    }
  }

  return {
    x: Math.max(margin, (mat.widthIn - width) / 2),
    y: Math.max(margin, (mat.heightIn - height) / 2),
  };
}