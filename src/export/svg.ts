/**
 * SVG export for Shear Studio.
 *
 * Geometry is canonical inches. The exported page is the union of the visible
 * objects' bounding boxes plus optional weeding padding, with physical
 * width/height in inches so a cutter can scale 1:1. Transforms (scale/rotation)
 * are baked into each path's SVG transform using the same convention as the
 * canvas: top-left origin, scale from the local origin, rotation about the
 * local bbox center, then translate to x/y.
 */
import type { ExportSvgOptions, ShearObject, ShearProject } from '../types/shear';

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const round4 = (value: number): number => Math.round(value * 10000) / 10000;

const esc = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const unionBounds = (objects: ShearObject[]): Bounds | null => {
  if (objects.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const obj of objects) {
    const w = Math.abs(obj.width * obj.scaleX);
    const h = Math.abs(obj.height * obj.scaleY);
    const angle = (obj.rotation * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // Local bbox corners, rotated about the bbox center, then scaled and moved.
    const corners: [number, number][] = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ].map(([lx, ly]) => {
      const dx = lx - obj.width / 2;
      const dy = ly - obj.height / 2;
      const rotatedX = dx * cos - dy * sin + obj.width / 2;
      const rotatedY = dx * sin + dy * cos + obj.height / 2;
      return [
        obj.x + rotatedX * obj.scaleX,
        obj.y + rotatedY * obj.scaleY,
      ];
    });

    for (const [x, y] of corners) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  return { minX, minY, maxX, maxY };
};

const objectToSvg = (obj: ShearObject): string => {
  if (!obj.pathData) return '';

  const isDraw = obj.operation === 'draw' || obj.operation === 'score';
  const fill = isDraw ? 'none' : obj.color;
  const stroke = isDraw ? obj.color : 'none';
  const strokeWidth = isDraw ? '0.01' : 'none';
  const dash = obj.operation === 'score' ? '0.08 0.06' : 'none';

  const transform =
    `translate(${round4(obj.x)} ${round4(obj.y)}) ` +
    `scale(${round4(obj.scaleX)} ${round4(obj.scaleY)}) ` +
    `rotate(${round4(obj.rotation)} ${round4(obj.width / 2)} ${round4(obj.height / 2)})`;

  return (
    `<path d="${obj.pathData}" transform="${transform}" ` +
    `fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" ` +
    `stroke-dasharray="${dash}" data-object-id="${esc(obj.id)}" ` +
    `data-operation="${esc(obj.operation)}" data-name="${esc(obj.name)}"/>`
  );
};

export interface BuildSvgResult {
  svg: string;
  widthIn: number;
  heightIn: number;
  objectCount: number;
}

export function buildSvg(
  project: ShearProject,
  options: ExportSvgOptions,
  selectedIds: string[] = [],
): BuildSvgResult {
  const selected = new Set(selectedIds);
  const objects = project.objects.filter(
    (obj) =>
      obj.visible &&
      (!options.onlySelected || selected.has(obj.id)) &&
      Boolean(obj.pathData),
  );

  const content = unionBounds(objects) ?? {
    minX: 0,
    minY: 0,
    maxX: project.matPreset === 'joy-4.5x12' ? 4.5 : 12,
    maxY: project.matPreset === 'joy-4.5x12' ? 12 : project.matPreset === '12x24' ? 24 : 12,
  };

  const pad = options.includeWeedingBox ? options.weedingPaddingIn : 0;
  const minX = content.minX - pad;
  const minY = content.minY - pad;
  const width = Math.max(0.001, content.maxX - content.minX + pad * 2);
  const height = Math.max(0.001, content.maxY - content.minY + pad * 2);

  const groups: string[] = [];
  const emit = (list: ShearObject[]): string => list.map(objectToSvg).join('');

  if (options.groupByOperation) {
    const operations = [...new Set(objects.map((obj) => obj.operation))];
    for (const operation of operations) {
      const opObjects = objects.filter((obj) => obj.operation === operation);
      if (options.groupByColor) {
        const colors = [...new Set(opObjects.map((obj) => obj.color))];
        groups.push(
          `<g data-operation="${esc(operation)}">` +
            colors
              .map(
                (color) =>
                  `<g data-color="${esc(color)}">` +
                  emit(opObjects.filter((obj) => obj.color === color)) +
                  '</g>',
              )
              .join('') +
            '</g>',
        );
      } else {
        groups.push(`<g data-operation="${esc(operation)}">${emit(opObjects)}</g>`);
      }
    }
  } else {
    groups.push(emit(objects));
  }

  const weedingBox = options.includeWeedingBox
    ? `<rect x="${round4(content.minX)}" y="${round4(content.minY)}" ` +
      `width="${round4(content.maxX - content.minX)}" ` +
      `height="${round4(content.maxY - content.minY)}" fill="none" ` +
      `stroke="#64748b" stroke-width="0.01" stroke-dasharray="0.1 0.1" ` +
      `data-weeding-box="true"/>`
    : '';

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" ` +
    `width="${round4(width)}in" height="${round4(height)}in" ` +
    `viewBox="${round4(minX)} ${round4(minY)} ${round4(width)} ${round4(height)}" ` +
    `shape-rendering="geometricPrecision">` +
    `<title>${esc(project.name)}</title>` +
    weedingBox +
    groups.join('') +
    '</svg>';

  return { svg, widthIn: round4(width), heightIn: round4(height), objectCount: objects.length };
}

export function downloadSvg(
  project: ShearProject,
  options: ExportSvgOptions,
  selectedIds: string[] = [],
  filename?: string,
): void {
  const { svg } = buildSvg(project, options, selectedIds);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download =
    filename ??
    `${project.name.replace(/[^\w.-]+/g, '-').toLowerCase() || 'shear-project'}.svg`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}