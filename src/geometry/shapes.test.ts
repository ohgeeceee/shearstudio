import { describe, it, expect } from 'vitest';
import {
  createCirclePath,
  createPolygonPath,
  createRectPath,
  createRoundedRectPath,
  createShapeObject,
  createStarPath,
  createTextObject,
} from './shapes';

describe('shape path builders', () => {
  it('builds closed rectangle and rounded rectangle paths', () => {
    expect(createRectPath(2, 3)).toBe('M 0 0 L 2 0 L 2 3 L 0 3 Z');
    const rounded = createRoundedRectPath(4, 2, 0.5);
    expect(rounded).toContain('A 0.5 0.5');
    expect(rounded.endsWith('Z')).toBe(true);
  });

  it('builds closed circle, star, and polygon paths', () => {
    const circle = createCirclePath(2, 2);
    expect(circle).toContain('A 1 1');
    expect(circle.endsWith('Z')).toBe(true);

    const star = createStarPath(2, 2, 5, 0.45);
    expect(star.match(/L /g)?.length).toBe(9); // 10 vertices total: 1 M + 9 L
    expect(star.endsWith('Z')).toBe(true);

    const hex = createPolygonPath(2, 2, 6);
    expect(hex.match(/L /g)?.length).toBe(5); // 6 vertices total: 1 M + 5 L
    expect(hex.endsWith('Z')).toBe(true);
  });

  it('creates centered shape objects conforming to ShearObject', () => {
    const star = createShapeObject('star', 0, '12x12');
    expect(star.type).toBe('star');
    expect(star.operation).toBe('cut');
    expect(star.visible).toBe(true);
    expect(star.locked).toBe(false);
    expect(star.x).toBeGreaterThanOrEqual(0);
    expect(star.y).toBeGreaterThanOrEqual(0);
    expect(star.x + star.width).toBeLessThanOrEqual(12);
    expect(star.y + star.height).toBeLessThanOrEqual(12);
  });

  it('creates editable text object with textProps', () => {
    const txt = createTextObject('Craft Time', 0, '12x12');
    expect(txt.type).toBe('text');
    expect(txt.textProps?.text).toBe('Craft Time');
    expect(txt.textProps?.align).toBe('center');
    expect(txt.textProps?.fontSizeIn).toBeGreaterThan(0);
  });
});
