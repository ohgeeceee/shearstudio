import { describe, it, expect } from 'vitest';
import {
  inToPx,
  pxToIn,
  inToMm,
  mmToIn,
  mmToPx,
  pxToMm,
  snapToGrid,
  convertUnit,
  formatDimension,
} from './units';

describe('Geometry Units', () => {
  it('converts inches to pixels at 96 DPI', () => {
    expect(inToPx(1)).toBe(96);
    expect(inToPx(0.5)).toBe(48);
    expect(inToPx(12)).toBe(1152);
  });

  it('converts pixels to inches at 96 DPI', () => {
    expect(pxToIn(96)).toBe(1);
    expect(pxToIn(48)).toBe(0.5);
    expect(pxToIn(1152)).toBe(12);
  });

  it('converts inches to mm (25.4 mm/in)', () => {
    expect(inToMm(1)).toBeCloseTo(25.4, 5);
    expect(inToMm(2)).toBeCloseTo(50.8, 5);
  });

  it('converts mm to inches', () => {
    expect(mmToIn(25.4)).toBeCloseTo(1, 5);
    expect(mmToIn(50.8)).toBeCloseTo(2, 5);
  });

  it('converts mm to px and px to mm', () => {
    // 25.4 mm = 1 in = 96 px
    expect(mmToPx(25.4)).toBeCloseTo(96, 5);
    expect(pxToMm(96)).toBeCloseTo(25.4, 5);
  });

  it('snaps values to the nearest grid step', () => {
    expect(snapToGrid(1.02, 0.25)).toBe(1);
    expect(snapToGrid(1.15, 0.25)).toBe(1.25);
    expect(snapToGrid(1.24, 0.25)).toBe(1.25);
    expect(snapToGrid(0, 0.25)).toBe(0);
    expect(snapToGrid(-0.1, 0.25)).toBe(0);
  });

  it('converts between units correctly', () => {
    expect(convertUnit(1, 'in', 'in')).toBe(1);
    expect(convertUnit(25.4, 'mm', 'mm')).toBe(25.4);
    expect(convertUnit(1, 'in', 'mm')).toBeCloseTo(25.4, 5);
    expect(convertUnit(25.4, 'mm', 'in')).toBeCloseTo(1, 5);
  });

  it('formats dimensions with unit suffix and decimal precision', () => {
    expect(formatDimension(1.23456, 'in', 2)).toBe('1.23 in');
    expect(formatDimension(25.4, 'mm', 1)).toBe('25.4 mm');
    expect(formatDimension(3, 'in')).toBe('3.00 in');
  });
});
