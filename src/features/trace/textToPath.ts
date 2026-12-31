/**
 * src/features/trace/textToPath.ts
 *
 * Converts an editable ShearObject (`type: 'text'`) into a real vector cut path
 * (`type: 'path'`) by rasterizing the text with the browser's exact font engine
 * onto an offscreen canvas and tracing it via `traceImageData`.
 *
 * Enables Weld, Slice, Overlap, Exclude, Offset / Sticker Border, and G-code
 * export for any system/display/script font with zero external font downloads.
 */

import type { ShearObject } from '../../types/shear';
import { traceImageData } from './traceImage';

export const convertTextObjectToPath = (obj: ShearObject): ShearObject => {
  if (obj.type !== 'text' || !obj.textProps) {
    throw new Error('Selected layer is not an editable text object.');
  }

  const tp = obj.textProps;
  const textContent = tp.text.trim();
  if (!textContent) {
    throw new Error('Text layer is empty.');
  }

  const MAX_CANVAS_PX = 420;
  const targetPxPerIn = Math.min(
    110,
    MAX_CANVAS_PX / Math.max(obj.width, obj.height, 0.25),
  );
  const canvasW = Math.max(32, Math.ceil(obj.width * targetPxPerIn));
  const canvasH = Math.max(32, Math.ceil(obj.height * targetPxPerIn));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  const fontSizePx = Math.max(8, tp.fontSizeIn * targetPxPerIn);
  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = '#000000';
  ctx.font = `${fontSizePx}px ${tp.fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = tp.align;

  const lines = tp.text.split('\n');
  const lineStepPx = fontSizePx * (tp.lineHeight || 1.15);
  const startY = canvasH / 2 - ((lines.length - 1) * lineStepPx) / 2;
  const anchorX =
    tp.align === 'left'
      ? 4
      : tp.align === 'right'
        ? canvasW - 4
        : canvasW / 2;

  lines.forEach((line, idx) => {
    ctx.fillText(line, anchorX, startY + idx * lineStepPx);
  });

  const imageData = ctx.getImageData(0, 0, canvasW, canvasH);
  const traced = traceImageData(imageData, {
    threshold: 128,
    despeckle: 2,
    smoothing: 1.5,
    maxSizeIn: Math.max(obj.width, obj.height),
    name: obj.name,
    color: obj.color,
  });

  // Preserve original text layer center so conversion doesn't jump visually
  const origCenterX = obj.x + obj.width / 2;
  const origCenterY = obj.y + obj.height / 2;

  return {
    id: `path_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: obj.name,
    type: 'path',
    operation: obj.operation,
    visible: obj.visible,
    locked: obj.locked,
    color: obj.color,
    pathData: traced.pathData,
    x: Math.round((origCenterX - traced.width / 2) * 1000) / 1000,
    y: Math.round((origCenterY - traced.height / 2) * 1000) / 1000,
    width: traced.width,
    height: traced.height,
    rotation: obj.rotation,
    scaleX: obj.scaleX,
    scaleY: obj.scaleY,
    zIndex: obj.zIndex,
  };
};
