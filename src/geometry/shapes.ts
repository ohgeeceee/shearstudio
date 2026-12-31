/**
 * src/geometry/shapes.ts
 *
 * Parametric vector shape & text object builders in canonical inches (96 DPI).
 * Conforms strictly to `src/types/shear.ts`.
 */

import {
  MAT_PRESETS,
  type MatPreset,
  type ShearObject,
} from '../types/shear';

export type BasicShapeKind =
  | 'rect'
  | 'rounded-rect'
  | 'circle'
  | 'star'
  | 'polygon';

export interface ColorSwatch {
  name: string;
  hex: string;
}

/** Curated vinyl, HTV & cardstock color swatches for quick styling */
export const CURATED_SWATCHES: ColorSwatch[] = [
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Green', hex: '#22c55e' },
  { name: 'Cyan', hex: '#06b6d4' },
  { name: 'Blue', hex: '#3b82f6' },
  { name: 'Violet', hex: '#8b5cf6' },
  { name: 'Pink', hex: '#ec4899' },
  { name: 'Rose', hex: '#f43f5e' },
  { name: 'Red', hex: '#ef4444' },
  { name: 'Orange', hex: '#f97316' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'White', hex: '#f8fafc' },
  { name: 'Charcoal', hex: '#1e293b' },
];

export const FONT_OPTIONS: Array<{ label: string; value: string }> = [
  { label: 'Sans (Inter / System)', value: 'system-ui, -apple-system, sans-serif' },
  { label: 'Serif (Georgia)', value: 'Georgia, serif' },
  { label: 'Mono (Courier)', value: '"Courier New", monospace' },
  { label: 'Display (Impact)', value: 'Impact, "Arial Black", sans-serif' },
  { label: 'Script (Brush)', value: '"Brush Script MT", cursive' },
];

const fmt = (n: number): string => {
  const rounded = Math.round(n * 10000) / 10000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

export const createRectPath = (width: number, height: number): string =>
  `M 0 0 L ${fmt(width)} 0 L ${fmt(width)} ${fmt(height)} L 0 ${fmt(height)} Z`;

export const createRoundedRectPath = (
  width: number,
  height: number,
  radius = Math.min(width, height) * 0.18,
): string => {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  if (r === 0) return createRectPath(width, height);
  return [
    `M ${fmt(r)} 0`,
    `L ${fmt(width - r)} 0`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(width)} ${fmt(r)}`,
    `L ${fmt(width)} ${fmt(height - r)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(width - r)} ${fmt(height)}`,
    `L ${fmt(r)} ${fmt(height)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 0 ${fmt(height - r)}`,
    `L 0 ${fmt(r)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(r)} 0`,
    'Z',
  ].join(' ');
};

export const createCirclePath = (width: number, height: number): string => {
  const rx = width / 2;
  const ry = height / 2;
  return `M ${fmt(rx)} 0 A ${fmt(rx)} ${fmt(ry)} 0 1 1 ${fmt(rx)} ${fmt(height)} A ${fmt(rx)} ${fmt(ry)} 0 1 1 ${fmt(rx)} 0 Z`;
};

export const createStarPath = (
  width: number,
  height: number,
  points = 5,
  innerRatio = 0.45,
): string => {
  const count = Math.max(3, Math.floor(points));
  const cx = width / 2;
  const cy = height / 2;
  const outerRx = width / 2;
  const outerRy = height / 2;
  const innerRx = outerRx * innerRatio;
  const innerRy = outerRy * innerRatio;

  const commands: string[] = [];
  for (let i = 0; i < count * 2; i += 1) {
    const angle = (i * Math.PI) / count - Math.PI / 2;
    const isOuter = i % 2 === 0;
    const x = cx + Math.cos(angle) * (isOuter ? outerRx : innerRx);
    const y = cy + Math.sin(angle) * (isOuter ? outerRy : innerRy);
    commands.push(`${i === 0 ? 'M' : 'L'} ${fmt(x)} ${fmt(y)}`);
  }
  commands.push('Z');
  return commands.join(' ');
};

export const createPolygonPath = (
  width: number,
  height: number,
  sides = 6,
): string => {
  const count = Math.max(3, Math.floor(sides));
  const cx = width / 2;
  const cy = height / 2;
  const rx = width / 2;
  const ry = height / 2;

  const commands: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (i * 2 * Math.PI) / count - Math.PI / 2;
    const x = cx + Math.cos(angle) * rx;
    const y = cy + Math.sin(angle) * ry;
    commands.push(`${i === 0 ? 'M' : 'L'} ${fmt(x)} ${fmt(y)}`);
  }
  commands.push('Z');
  return commands.join(' ');
};

const getStaggeredCenterPosition = (
  width: number,
  height: number,
  existingCount: number,
  matPreset: MatPreset,
): { x: number; y: number } => {
  const mat = MAT_PRESETS[matPreset];
  const offset = (existingCount % 5) * 0.25;
  const rawX = (mat.widthIn - width) / 2 + offset;
  const rawY = (mat.heightIn - height) / 2 + offset;
  return {
    x: Math.max(0, Math.min(mat.widthIn - width, Math.round(rawX * 100) / 100)),
    y: Math.max(0, Math.min(mat.heightIn - height, Math.round(rawY * 100) / 100)),
  };
};

export const createShapeObject = (
  kind: BasicShapeKind,
  existingCount: number,
  matPreset: MatPreset = '12x12',
): Omit<ShearObject, 'id' | 'zIndex'> => {
  const index = existingCount + 1;

  switch (kind) {
    case 'rect': {
      const width = 2;
      const height = 2;
      const pos = getStaggeredCenterPosition(width, height, existingCount, matPreset);
      return {
        name: `Rectangle ${index}`,
        type: 'rect',
        operation: 'cut',
        visible: true,
        locked: false,
        color: '#22c55e',
        pathData: createRectPath(width, height),
        x: pos.x,
        y: pos.y,
        width,
        height,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
      };
    }
    case 'rounded-rect': {
      const width = 2.5;
      const height = 1.75;
      const pos = getStaggeredCenterPosition(width, height, existingCount, matPreset);
      return {
        name: `Rounded Rect ${index}`,
        type: 'rounded-rect',
        operation: 'cut',
        visible: true,
        locked: false,
        color: '#06b6d4',
        pathData: createRoundedRectPath(width, height),
        x: pos.x,
        y: pos.y,
        width,
        height,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
      };
    }
    case 'circle': {
      const width = 2;
      const height = 2;
      const pos = getStaggeredCenterPosition(width, height, existingCount, matPreset);
      return {
        name: `Circle ${index}`,
        type: 'circle',
        operation: 'cut',
        visible: true,
        locked: false,
        color: '#3b82f6',
        pathData: createCirclePath(width, height),
        x: pos.x,
        y: pos.y,
        width,
        height,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
      };
    }
    case 'star': {
      const width = 2.25;
      const height = 2.25;
      const pos = getStaggeredCenterPosition(width, height, existingCount, matPreset);
      return {
        name: `Star ${index}`,
        type: 'star',
        operation: 'cut',
        visible: true,
        locked: false,
        color: '#f59e0b',
        pathData: createStarPath(width, height, 5, 0.45),
        x: pos.x,
        y: pos.y,
        width,
        height,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
      };
    }
    case 'polygon': {
      const width = 2.25;
      const height = 2.25;
      const pos = getStaggeredCenterPosition(width, height, existingCount, matPreset);
      return {
        name: `Hexagon ${index}`,
        type: 'polygon',
        operation: 'cut',
        visible: true,
        locked: false,
        color: '#8b5cf6',
        pathData: createPolygonPath(width, height, 6),
        x: pos.x,
        y: pos.y,
        width,
        height,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
      };
    }
  }
};

export const createTextObject = (
  text: string,
  existingCount: number,
  matPreset: MatPreset = '12x12',
): Omit<ShearObject, 'id' | 'zIndex'> => {
  const safeText = text || 'Hello Shear';
  const width = 4;
  const height = 1.25;
  const pos = getStaggeredCenterPosition(width, height, existingCount, matPreset);
  return {
    name: `Text ${existingCount + 1}`,
    type: 'text',
    operation: 'cut',
    visible: true,
    locked: false,
    color: '#ec4899',
    pathData: createRectPath(width, height),
    x: pos.x,
    y: pos.y,
    width,
    height,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    textProps: {
      text: safeText,
      fontFamily: FONT_OPTIONS[0].value,
      fontSizeIn: 0.75,
      letterSpacing: 0,
      lineHeight: 1.15,
      align: 'center',
    },
  };
};
