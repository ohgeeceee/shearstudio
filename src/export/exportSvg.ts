/**
 * src/export/exportSvg.ts
 *
 * 1:1 physical-scale SVG exporter for Cricut Design Space, Silhouette Studio,
 * Inkscape, LightBurn, and plotter workflows.
 *
 * Conforms strictly to `ExportSvgOptions` in `src/types/shear.ts`.
 */

import {
  MAT_PRESETS,
  MM_PER_INCH,
  type ExportSvgOptions,
  type ShearObject,
  type ShearProject,
} from '../types/shear';
import { getEnclosingBounds } from '../geometry/bounds';

export interface ExportSvgResult {
  svg: string;
  objectCount: number;
  width: number;
  height: number;
  unit: 'in' | 'mm';
}

const escapeXml = (str: string): string =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const fmt = (n: number): string => {
  const rounded = Math.round(n * 10000) / 10000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

const renderObjectElement = (
  obj: ShearObject,
  unitScale: number,
  indent: string,
): string => {
  const safeW = Math.max(0.01, obj.width);
  const safeH = Math.max(0.01, obj.height);
  const x = obj.x * unitScale;
  const y = obj.y * unitScale;
  const cx = (safeW / 2) * unitScale;
  const cy = (safeH / 2) * unitScale;
  const flipX = obj.scaleX < 0 ? -1 : 1;
  const flipY = obj.scaleY < 0 ? -1 : 1;

  const transforms: string[] = [`translate(${fmt(x)} ${fmt(y)})`];
  if (Math.abs(obj.rotation) > 1e-4) {
    transforms.push(`rotate(${fmt(obj.rotation)} ${fmt(cx)} ${fmt(cy)})`);
  }
  if (flipX < 0 || flipY < 0) {
    transforms.push(
      `translate(${fmt(cx)} ${fmt(cy)}) scale(${flipX} ${flipY}) translate(${fmt(-cx)} ${fmt(-cy)})`,
    );
  }
  if (unitScale !== 1) {
    transforms.push(`scale(${fmt(unitScale)} ${fmt(unitScale)})`);
  }

  const transformAttr = ` transform="${transforms.join(' ')}"`;
  const isStrokeOp = obj.operation === 'draw' || obj.operation === 'score';
  const strokeWidth = Math.max(0.01, Math.max(safeW, safeH) * 0.015);
  const safeColor = escapeXml(obj.color);
  const safeName = escapeXml(obj.name);
  const safeId = escapeXml(obj.id);

  if (obj.type === 'text' && obj.textProps) {
    const tp = obj.textProps;
    const tx =
      tp.align === 'left' ? 0 : tp.align === 'right' ? safeW : safeW / 2;
    const anchor =
      tp.align === 'left' ? 'start' : tp.align === 'right' ? 'end' : 'middle';
    const lines = tp.text.split('\n');
    const tspans = lines
      .map((line, i) => {
        const dy =
          i === 0
            ? `${-((lines.length - 1) * tp.lineHeight) / 2}em`
            : `${tp.lineHeight}em`;
        return `${indent}  <tspan x="${fmt(tx)}" dy="${dy}">${escapeXml(line || ' ')}</tspan>`;
      })
      .join('\n');

    return [
      `${indent}<text id="${safeId}" data-name="${safeName}" data-operation="${obj.operation}"${transformAttr} x="${fmt(tx)}" y="${fmt(safeH / 2)}" text-anchor="${anchor}" dominant-baseline="central" font-family="${escapeXml(tp.fontFamily)}" font-size="${fmt(tp.fontSizeIn)}" letter-spacing="${fmt(tp.letterSpacing)}" fill="${isStrokeOp ? 'none' : safeColor}" stroke="${isStrokeOp ? safeColor : 'none'}" stroke-width="${isStrokeOp ? fmt(strokeWidth) : '0'}">`,
      tspans,
      `${indent}</text>`,
    ].join('\n');
  }

  const dashAttr =
    obj.operation === 'score'
      ? ` stroke-dasharray="${fmt(strokeWidth * 4)} ${fmt(strokeWidth * 3)}"`
      : '';

  return `${indent}<path id="${safeId}" data-name="${safeName}" data-operation="${obj.operation}"${transformAttr} d="${escapeXml(obj.pathData)}" fill="${isStrokeOp ? 'none' : safeColor}" fill-rule="evenodd" stroke="${isStrokeOp ? safeColor : 'none'}" stroke-width="${isStrokeOp ? fmt(strokeWidth) : '0'}" stroke-linecap="round" stroke-linejoin="round"${dashAttr} />`;
};

/**
 * Generates a standalone 1:1 physical-dimension SVG document from a ShearProject.
 */
export const exportProjectToSvg = (
  project: ShearProject,
  selectedIds: string[],
  options: ExportSvgOptions,
): ExportSvgResult => {
  const mat = MAT_PRESETS[project.matPreset];
  const unit = project.unit;
  const unitScale = unit === 'mm' ? MM_PER_INCH : 1;
  const width = Number((mat.widthIn * unitScale).toFixed(4));
  const height = Number((mat.heightIn * unitScale).toFixed(4));

  const selectedSet = new Set(selectedIds);
  const targets = project.objects
    .filter((obj) => {
      if (!obj.visible) return false;
      if (options.onlySelected && !selectedSet.has(obj.id)) return false;
      return true;
    })
    .slice()
    .sort((a, b) => a.zIndex - b.zIndex);

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(width)}${unit}" height="${fmt(height)}${unit}" viewBox="0 0 ${fmt(width)} ${fmt(height)}" data-generator="Shear Studio">`,
    `  <title>${escapeXml(project.name)}</title>`,
  ];

  if (options.includeWeedingBox && targets.length > 0) {
    const bounds = getEnclosingBounds(targets);
    if (bounds) {
      const pad = Math.max(0, options.weedingPaddingIn);
      const bx = Math.max(0, bounds.minX - pad) * unitScale;
      const by = Math.max(0, bounds.minY - pad) * unitScale;
      const bw =
        (Math.min(mat.widthIn, bounds.maxX + pad) -
          Math.max(0, bounds.minX - pad)) *
        unitScale;
      const bh =
        (Math.min(mat.heightIn, bounds.maxY + pad) -
          Math.max(0, bounds.minY - pad)) *
        unitScale;
      lines.push(
        `  <rect id="weeding-box" data-operation="cut" x="${fmt(bx)}" y="${fmt(by)}" width="${fmt(bw)}" height="${fmt(bh)}" fill="none" stroke="#10b981" stroke-width="${fmt(0.015 * unitScale)}" />`,
      );
    }
  }

  const renderGroupedByColor = (items: ShearObject[], indent: string): void => {
    if (!options.groupByColor) {
      for (const obj of items) {
        lines.push(renderObjectElement(obj, unitScale, indent));
      }
      return;
    }

    const byColor = new Map<string, ShearObject[]>();
    for (const obj of items) {
      const key = obj.color.toLowerCase();
      const bucket = byColor.get(key) ?? [];
      bucket.push(obj);
      byColor.set(key, bucket);
    }

    for (const [color, bucket] of byColor.entries()) {
      lines.push(`${indent}<g data-color="${escapeXml(color)}">`);
      for (const obj of bucket) {
        lines.push(renderObjectElement(obj, unitScale, `${indent}  `));
      }
      lines.push(`${indent}</g>`);
    }
  };

  if (options.groupByOperation) {
    for (const op of ['cut', 'draw', 'score'] as const) {
      const bucket = targets.filter((o) => o.operation === op);
      if (bucket.length === 0) continue;
      lines.push(`  <g id="layer-${op}" data-operation="${op}">`);
      renderGroupedByColor(bucket, '    ');
      lines.push('  </g>');
    }
  } else {
    renderGroupedByColor(targets, '  ');
  }

  lines.push('</svg>');

  return {
    svg: lines.join('\n'),
    objectCount: targets.length,
    width,
    height,
    unit,
  };
};

/**
 * Triggers a client-side file download in the browser.
 */
export const downloadTextFile = (
  filename: string,
  content: string,
  mimeType: string,
): void => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
