import { describe, it, expect } from 'vitest';
import type { ShearObject } from '../types/shear';
import {
  getObjectBounds,
  getEnclosingBounds,
  isPointInBounds,
  doBoundsIntersect,
} from './bounds';

const createMockObject = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
): ShearObject => ({
  id,
  name: `Object ${id}`,
  type: 'rect',
  operation: 'cut',
  visible: true,
  locked: false,
  color: '#000000',
  pathData: 'M 0 0 Z',
  x,
  y,
  width,
  height,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  zIndex: 0,
});

describe('Geometry Bounds', () => {
  it('calculates bounding box for an unrotated object', () => {
    const obj = createMockObject('1', 2, 3, 4, 5);
    const bounds = getObjectBounds(obj);

    expect(bounds.minX).toBe(2);
    expect(bounds.minY).toBe(3);
    expect(bounds.maxX).toBe(6);
    expect(bounds.maxY).toBe(8);
    expect(bounds.width).toBe(4);
    expect(bounds.height).toBe(5);
    expect(bounds.centerX).toBe(4);
    expect(bounds.centerY).toBe(5.5);
  });

  it('calculates bounding box with scale applied', () => {
    const obj = {
      ...createMockObject('1', 2, 3, 4, 5),
      scaleX: 1.5,
      scaleY: 2,
    };
    const bounds = getObjectBounds(obj);

    expect(bounds.width).toBe(6);
    expect(bounds.height).toBe(10);
    expect(bounds.minX).toBe(2);
    expect(bounds.minY).toBe(3);
    expect(bounds.maxX).toBe(8);
    expect(bounds.maxY).toBe(13);
  });

  it('calculates enclosing bounding box for multiple objects', () => {
    const obj1 = createMockObject('1', 1, 1, 2, 2);
    const obj2 = createMockObject('2', 5, 4, 3, 2);

    const enclosing = getEnclosingBounds([obj1, obj2]);
    expect(enclosing).not.toBeNull();
    if (!enclosing) return;

    expect(enclosing.minX).toBe(1);
    expect(enclosing.minY).toBe(1);
    expect(enclosing.maxX).toBe(8);
    expect(enclosing.maxY).toBe(6);
    expect(enclosing.width).toBe(7);
    expect(enclosing.height).toBe(5);
    expect(enclosing.centerX).toBe(4.5);
    expect(enclosing.centerY).toBe(3.5);
  });

  it('returns null for empty object list', () => {
    expect(getEnclosingBounds([])).toBeNull();
  });

  it('tests whether a point is inside bounds', () => {
    const bounds = {
      minX: 1,
      minY: 1,
      maxX: 5,
      maxY: 5,
      width: 4,
      height: 4,
      centerX: 3,
      centerY: 3,
    };

    expect(isPointInBounds(3, 3, bounds)).toBe(true);
    expect(isPointInBounds(1, 1, bounds)).toBe(true);
    expect(isPointInBounds(5, 5, bounds)).toBe(true);
    expect(isPointInBounds(0.9, 3, bounds)).toBe(false);
    expect(isPointInBounds(6, 3, bounds)).toBe(false);
  });

  it('tests whether two bounding boxes intersect', () => {
    const a = { minX: 0, minY: 0, maxX: 2, maxY: 2, width: 2, height: 2, centerX: 1, centerY: 1 };
    const b = { minX: 1, minY: 1, maxX: 3, maxY: 3, width: 2, height: 2, centerX: 2, centerY: 2 };
    const c = { minX: 3, minY: 3, maxX: 5, maxY: 5, width: 2, height: 2, centerX: 4, centerY: 4 };

    expect(doBoundsIntersect(a, b)).toBe(true);
    expect(doBoundsIntersect(a, c)).toBe(false);
  });
});
