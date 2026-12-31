import { describe, it, expect } from 'vitest';
import type { ShearObject } from '../types/shear';
import { applyBooleanOp, createOffsetObject } from './booleanOffset';

const makeSquare = (
  id: string,
  x: number,
  y: number,
  size: number,
  zIndex = 0,
): ShearObject => ({
  id,
  name: `Square ${id}`,
  type: 'rect',
  operation: 'cut',
  visible: true,
  locked: false,
  color: '#10b981',
  pathData: `M 0 0 L ${size} 0 L ${size} ${size} L 0 ${size} Z`,
  x,
  y,
  width: size,
  height: size,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  zIndex,
});

describe('applyBooleanOp', () => {
  it('welds two overlapping 2x2 squares into a ~3x2 union shape', () => {
    const a = makeSquare('a', 0, 0, 2, 0);
    const b = makeSquare('b', 1, 0, 2, 1);
    const welded = applyBooleanOp([a, b], 'weld');

    expect(welded.type).toBe('path');
    expect(welded.x).toBeCloseTo(0, 1);
    expect(welded.y).toBeCloseTo(0, 1);
    expect(welded.width).toBeCloseTo(3, 1);
    expect(welded.height).toBeCloseTo(2, 1);
  });

  it('slices top square from bottom square leaving left half (~1x2)', () => {
    const a = makeSquare('a', 0, 0, 2, 0);
    const b = makeSquare('b', 1, 0, 2, 1);
    const sliced = applyBooleanOp([a, b], 'slice');

    expect(sliced.x).toBeCloseTo(0, 1);
    expect(sliced.width).toBeCloseTo(1, 1);
    expect(sliced.height).toBeCloseTo(2, 1);
  });

  it('intersects two overlapping 2x2 squares leaving ~1x2 overlap', () => {
    const a = makeSquare('a', 0, 0, 2, 0);
    const b = makeSquare('b', 1, 0, 2, 1);
    const overlapped = applyBooleanOp([a, b], 'intersect');

    expect(overlapped.x).toBeCloseTo(1, 1);
    expect(overlapped.width).toBeCloseTo(1, 1);
    expect(overlapped.height).toBeCloseTo(2, 1);
  });

  it('excludes overlapping region producing two disjoint subpaths', () => {
    const a = makeSquare('a', 0, 0, 2, 0);
    const b = makeSquare('b', 1, 0, 2, 1);
    const excluded = applyBooleanOp([a, b], 'exclude');

    const subpathCount = (excluded.pathData.match(/M /g) ?? []).length;
    expect(subpathCount).toBe(2);
    expect(excluded.width).toBeCloseTo(3, 1);
  });
});

describe('createOffsetObject', () => {
  it('expands a 2x2 square outward by +0.25in for round, miter, and bevel joins', () => {
    const base = makeSquare('base', 2, 2, 2, 1);

    for (const joinStyle of ['round', 'miter', 'bevel'] as const) {
      const offset = createOffsetObject(base, {
        distanceIn: 0.25,
        joinStyle,
      });
      expect(offset.width).toBeCloseTo(2.5, 1);
      expect(offset.height).toBeCloseTo(2.5, 1);
      expect(offset.x).toBeCloseTo(1.75, 1);
      expect(offset.y).toBeCloseTo(1.75, 1);
      expect(offset.zIndex).toBeLessThan(base.zIndex);
    }
  });

  it('shrinks a 2x2 square inward with negative inset distance', () => {
    const base = makeSquare('base', 2, 2, 2, 1);
    const inset = createOffsetObject(base, {
      distanceIn: -0.25,
      joinStyle: 'miter',
    });
    expect(inset.width).toBeCloseTo(1.5, 1);
    expect(inset.height).toBeCloseTo(1.5, 1);
    expect(inset.x).toBeCloseTo(2.25, 1);
    expect(inset.y).toBeCloseTo(2.25, 1);
  });

  it('throws on zero offset or when inset removes the entire shape', () => {
    const base = makeSquare('base', 0, 0, 1, 0);
    expect(() =>
      createOffsetObject(base, { distanceIn: 0, joinStyle: 'round' }),
    ).toThrow(/non-zero/i);
    expect(() =>
      createOffsetObject(base, { distanceIn: -0.8, joinStyle: 'round' }),
    ).toThrow(/empty/i);
  });
});
