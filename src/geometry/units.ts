/**
 * src/geometry/units.ts
 *
 * Canonical unit conversion and snapping utilities for Shear Studio.
 * Conforms to `src/types/shear.ts`:
 * - Canonical internal unit: INCHES at 96 DPI (1 in = 96 px)
 * - 1 in = 25.4 mm
 */

import { SHEAR_DPI, MM_PER_INCH, type Unit } from '../types/shear';

/** Convert inches to pixels (at 96 DPI) */
export const inToPx = (inches: number): number => inches * SHEAR_DPI;

/** Convert pixels to inches (at 96 DPI) */
export const pxToIn = (px: number): number => px / SHEAR_DPI;

/** Convert inches to millimeters */
export const inToMm = (inches: number): number => inches * MM_PER_INCH;

/** Convert millimeters to inches */
export const mmToIn = (mm: number): number => mm / MM_PER_INCH;

/** Convert millimeters to pixels */
export const mmToPx = (mm: number): number => inToPx(mmToIn(mm));

/** Convert pixels to millimeters */
export const pxToMm = (px: number): number => inToMm(pxToIn(px));

/** Snap a value to the nearest step (e.g. 0.25 inches) */
export const snapToGrid = (value: number, step: number): number => {
  if (step <= 0) return value;
  const snapped = Math.round(value / step) * step;
  return Object.is(snapped, -0) ? 0 : snapped;
};

/** Convert a numeric value between units */
export const convertUnit = (value: number, from: Unit, to: Unit): number => {
  if (from === to) return value;
  if (from === 'in' && to === 'mm') return inToMm(value);
  if (from === 'mm' && to === 'in') return mmToIn(value);
  return value;
};

/** Format a dimension value with its unit and precision */
export const formatDimension = (
  value: number,
  unit: Unit,
  decimals = 2,
): string => {
  return `${value.toFixed(decimals)} ${unit}`;
};
