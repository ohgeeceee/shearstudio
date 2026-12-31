import { describe, it, expect } from 'vitest';
import type { ShearObject } from '../types/shear';
import { getObjectBounds } from './bounds';
import { computeSmartSnap, reorderLayersByDrop } from './smartGuides';

const makeObj = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  zIndex: number,
  visible = true,
): ShearObject => ({
  id,
  name: `Obj ${id}`,
  type: 'rect',
  operation: 'cut',
  visible,
  locked: false,
  color: '#10b981',
  pathData: `M 0 0 L ${width} 0 L ${width} ${height} L 0 ${height} Z`,
  x,
  y,
  width,
  height,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  zIndex,
});

describe('computeSmartSnap', () => {
  it('snaps moving object center to cutting mat center', () => {
    // 12x12 mat center is (6, 6); object center is (5.92, 6.08)
    const moving = makeObj('m', 4.92, 5.08, 2, 2, 1);
    const snap = computeSmartSnap(getObjectBounds(moving), [], '12x12', 0.14);

    expect(snap.dx).toBeCloseTo(0.08, 4);
    expect(snap.dy).toBeCloseTo(-0.08, 4);
    expect(snap.guides).toEqual([
      { axis: 'x', posIn: 6 },
      { axis: 'y', posIn: 6 },
    ]);
  });

  it('snaps moving object edge to another visible object edge', () => {
    const other = makeObj('other', 3, 2, 2, 2, 0);
    const moving = makeObj('m', 3.09, 5, 2, 2, 1);
    const snap = computeSmartSnap(
      getObjectBounds(moving),
      [other],
      '12x12',
      0.14,
    );

    expect(snap.dx).toBeCloseTo(-0.09, 4);
    expect(snap.guides.some((g) => g.axis === 'x' && g.posIn === 3)).toBe(true);
  });

  it('ignores hidden objects and returns no guides when out of range', () => {
    const hidden = makeObj('h', 3, 2, 2, 2, 0, false);
    const moving = makeObj('m', 3.05, 1.5, 2, 2, 1);
    const snap = computeSmartSnap(
      getObjectBounds(moving),
      [hidden],
      '12x12',
      0.1,
    );

    expect(snap.dx).toBe(0);
    expect(snap.dy).toBe(0);
    expect(snap.guides).toHaveLength(0);
  });
});

describe('reorderLayersByDrop', () => {
  it('moves dragged layer to target slot and normalizes zIndex values', () => {
    const objs = [
      makeObj('a', 0, 0, 1, 1, 0),
      makeObj('b', 0, 0, 1, 1, 1),
      makeObj('c', 0, 0, 1, 1, 2),
    ];

    const reordered = reorderLayersByDrop(objs, 'a', 'c');
    expect(reordered.map((o) => o.id)).toEqual(['b', 'c', 'a']);
    expect(reordered.map((o) => o.zIndex)).toEqual([0, 1, 2]);
  });
});
