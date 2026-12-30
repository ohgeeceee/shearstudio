import { describe, it, expect } from 'vitest';
import type { ShearObject } from '../types/shear';
import { alignObjects, distributeObjects } from './align';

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
  pathData: '',
  x,
  y,
  width,
  height,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  zIndex: 0,
});

describe('Geometry Alignment & Distribution', () => {
  it('aligns objects left', () => {
    const o1 = createMockObject('1', 2, 1, 2, 2);
    const o2 = createMockObject('2', 5, 3, 1, 1);

    const aligned = alignObjects([o1, o2], 'left');
    expect(aligned[0].x).toBe(2);
    expect(aligned[1].x).toBe(2);
    // Y coordinates should not change
    expect(aligned[0].y).toBe(1);
    expect(aligned[1].y).toBe(3);
  });

  it('aligns objects center-h (horizontal center)', () => {
    // o1: x=0..2 (center 1), o2: x=4..6 (center 5). Enclosing: 0..6 (center 3)
    const o1 = createMockObject('1', 0, 0, 2, 2);
    const o2 = createMockObject('2', 4, 0, 2, 2);

    const aligned = alignObjects([o1, o2], 'center-h');
    // Each object center should be at 3. Since width is 2, x should be 2.
    expect(aligned[0].x).toBe(2);
    expect(aligned[1].x).toBe(2);
  });

  it('aligns objects right', () => {
    // o1: width 2, o2: width 1 at x=5 (maxX=6)
    const o1 = createMockObject('1', 1, 0, 2, 2);
    const o2 = createMockObject('2', 5, 0, 1, 1);

    const aligned = alignObjects([o1, o2], 'right');
    expect(aligned[0].x).toBe(4); // 6 - 2 = 4
    expect(aligned[1].x).toBe(5); // 6 - 1 = 5
  });

  it('aligns objects top', () => {
    const o1 = createMockObject('1', 0, 2, 2, 2);
    const o2 = createMockObject('2', 0, 5, 2, 1);

    const aligned = alignObjects([o1, o2], 'top');
    expect(aligned[0].y).toBe(2);
    expect(aligned[1].y).toBe(2);
  });

  it('aligns objects center-v (vertical center)', () => {
    // o1: y=0..2 (center 1), o2: y=4..6 (center 5). Enclosing: 0..6 (center 3)
    const o1 = createMockObject('1', 0, 0, 2, 2);
    const o2 = createMockObject('2', 0, 4, 2, 2);

    const aligned = alignObjects([o1, o2], 'center-v');
    expect(aligned[0].y).toBe(2);
    expect(aligned[1].y).toBe(2);
  });

  it('aligns objects bottom', () => {
    const o1 = createMockObject('1', 0, 1, 2, 2); // maxY = 3
    const o2 = createMockObject('2', 0, 5, 2, 1); // maxY = 6

    const aligned = alignObjects([o1, o2], 'bottom');
    expect(aligned[0].y).toBe(4); // 6 - 2 = 4
    expect(aligned[1].y).toBe(5); // 6 - 1 = 5
  });

  it('centers objects on mat preset', () => {
    // 12x12 mat -> center is at (6, 6)
    // Object: width 4, height 2 -> centered at x = 6 - 2 = 4, y = 6 - 1 = 5
    const o1 = createMockObject('1', 0, 0, 4, 2);

    const aligned = alignObjects([o1], 'center-mat', '12x12');
    expect(aligned[0].x).toBe(4);
    expect(aligned[0].y).toBe(5);
  });

  it('distributes objects horizontally with equal spacing', () => {
    // 3 objects of width 1. Total span 0 to 6.
    // 3 items take width 3, leaving 3 of total gap -> 2 gaps of 1.5 each
    const o1 = createMockObject('1', 0, 0, 1, 1);
    const o2 = createMockObject('2', 1, 0, 1, 1);
    const o3 = createMockObject('3', 5, 0, 1, 1);

    const distributed = distributeObjects([o1, o2, o3], 'horizontal');
    expect(distributed[0].x).toBe(0);
    expect(distributed[1].x).toBe(2.5); // 0 + 1 + 1.5
    expect(distributed[2].x).toBe(5);   // 2.5 + 1 + 1.5
  });

  it('distributes objects vertically with equal spacing', () => {
    const o1 = createMockObject('1', 0, 0, 1, 1);
    const o2 = createMockObject('2', 0, 2, 1, 1);
    const o3 = createMockObject('3', 0, 8, 1, 1);

    const distributed = distributeObjects([o1, o2, o3], 'vertical');
    expect(distributed[0].y).toBe(0);
    expect(distributed[1].y).toBe(4); // total gaps = (8+1 - 0) - 3 = 6. 2 gaps of 3. 0 + 1 + 3 = 4
    expect(distributed[2].y).toBe(8);
  });

  it('returns unchanged objects if fewer than 2 items distributed', () => {
    const o1 = createMockObject('1', 5, 5, 1, 1);
    expect(distributeObjects([o1], 'horizontal')).toEqual([o1]);
  });
});
