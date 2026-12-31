import { describe, it, expect } from 'vitest';
import { traceImageData } from './traceImage';

const makeSolidRectImage = (
  w: number,
  h: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const inside = x >= rx && x < rx + rw && y >= ry && y < ry + rh;
      const i = (y * w + x) * 4;
      const v = inside ? 0 : 255;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  return { width: w, height: h, data };
};

describe('traceImageData', () => {
  it('traces a dark square into a normalized closed SVG path', () => {
    const img = makeSolidRectImage(20, 20, 5, 5, 10, 10);
    const result = traceImageData(img, {
      threshold: 128,
      despeckle: 0,
      smoothing: 1,
      maxSizeIn: 4,
      name: 'Square Logo',
    });

    expect(result.name).toBe('Square Logo');
    expect(result.contourCount).toBe(1);
    expect(result.width).toBeCloseTo(4, 2);
    expect(result.height).toBeCloseTo(4, 2);
    expect(result.pathData.startsWith('M ')).toBe(true);
    expect(result.pathData.endsWith('Z')).toBe(true);
  });

  it('removes tiny specks below despeckle threshold', () => {
    const img = makeSolidRectImage(20, 20, 4, 4, 10, 10);
    // Add a 1-pixel stray speck
    const i = (1 * 20 + 1) * 4;
    img.data[i] = 0;
    img.data[i + 1] = 0;
    img.data[i + 2] = 0;

    const result = traceImageData(img, {
      threshold: 128,
      despeckle: 5,
      smoothing: 0,
      maxSizeIn: 2,
    });

    expect(result.contourCount).toBe(1);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('traces light shapes on dark backgrounds when invert is true', () => {
    const img = makeSolidRectImage(16, 16, 4, 4, 8, 8);
    // Flip colors so background is black and inner square is white
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = 255 - img.data[i];
      img.data[i + 1] = 255 - img.data[i + 1];
      img.data[i + 2] = 255 - img.data[i + 2];
    }
    const result = traceImageData(img, {
      threshold: 128,
      despeckle: 0,
      smoothing: 0,
      invert: true,
      maxSizeIn: 2,
    });
    expect(result.contourCount).toBe(1);
  });

  it('throws when no foreground shape exists', () => {
    const blank = makeSolidRectImage(10, 10, 0, 0, 0, 0);
    expect(() =>
      traceImageData(blank, { threshold: 128, despeckle: 0, smoothing: 0 }),
    ).toThrow(/No shapes detected/i);
  });
});
