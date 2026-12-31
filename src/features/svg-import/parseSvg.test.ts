import { describe, it, expect } from 'vitest';
import {
  MAX_SVG_BYTES,
  parseSvgToObject,
  transformPathData,
} from './parseSvg';

describe('parseSvgToObject', () => {
  it('parses basic SVG path and scales to maxSizeIn', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <path d="M 0 0 L 100 0 L 100 50 L 0 50 Z" fill="#ff5500" />
      </svg>
    `;
    const result = parseSvgToObject(svg, { maxSizeIn: 4, name: 'Banner' });

    expect(result.name).toBe('Banner');
    expect(result.width).toBeCloseTo(4, 3);
    expect(result.height).toBeCloseTo(2, 3);
    expect(result.color).toBe('#ff5500');
    expect(result.operation).toBe('cut');
    expect(result.shapeCount).toBe(1);
    expect(result.isStrokeOnly).toBe(false);
    expect(result.pathData).toContain('M 0 0');
    expect(result.pathData).toContain('L 4 2');
  });

  it('converts rect, rounded rect, circle, ellipse, line, polyline, and polygon', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
        <rect x="10" y="10" width="40" height="20" />
        <rect x="60" y="10" width="40" height="20" rx="5" ry="5" />
        <circle cx="30" cy="80" r="15" />
        <ellipse cx="90" cy="80" rx="20" ry="10" />
        <line x1="10" y1="120" x2="100" y2="120" />
        <polyline points="10,140 50,160 90,140" />
        <polygon points="10,170 50,190 90,170" />
      </svg>
    `;
    const result = parseSvgToObject(svg, { maxSizeIn: 2 });

    expect(result.shapeCount).toBe(7);
    expect(result.width).toBeCloseTo(2, 3);
    expect(result.height).toBeCloseTo(2, 3);
    expect(result.pathData).toContain('A ');
    expect(result.pathData).toContain('Z');
  });

  it('detects stroke-only icons and defaults operation to draw', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" stroke-width="2">
        <path d="M12 2 l3 7 h7 l-5.5 4 l2 7 l-6.5 -4.5 l-6.5 4.5 l2 -7 l-5.5 -4 h7 z" />
      </svg>
    `;
    const result = parseSvgToObject(svg, { maxSizeIn: 3 });

    expect(result.isStrokeOnly).toBe(true);
    expect(result.operation).toBe('draw');
    expect(result.color).toBe('#3b82f6');
  });

  it('strips script, style, foreignObject, and image elements safely', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="alert(1)">
        <script>alert('xss')</script>
        <style>.x { fill: red; }</style>
        <foreignObject width="50" height="50"><div /></foreignObject>
        <image href="https://example.com/pixel.png" width="10" height="10" />
        <rect x="0" y="0" width="100" height="100" onclick="evil()" fill="#0f0" />
      </svg>
    `;
    const result = parseSvgToObject(svg, { maxSizeIn: 2 });

    expect(result.shapeCount).toBe(1);
    expect(result.color).toBe('#00ff00');
    expect(result.pathData).not.toMatch(/script|alert|onclick|onload|foreignObject/i);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('applies nested group transform matrices', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <g transform="translate(10, 20)">
          <g transform="scale(2)">
            <path d="M 5 5 L 15 5" />
          </g>
        </g>
      </svg>
    `;
    const result = parseSvgToObject(svg, { maxSizeIn: 10 });
    // Expected absolute coordinates before viewBox normalization: (20, 30) -> (40, 30)
    // Scaled by 10/100 = 0.1 -> (2, 3) -> (4, 3)
    expect(result.pathData).toContain('M 2 3 L 4 3');
  });

  it('throws on empty, invalid, oversized, or non-SVG content', () => {
    expect(() => parseSvgToObject('')).toThrow(/empty/i);
    expect(() => parseSvgToObject('<html><body>nope</body></html>')).toThrow();
    expect(() => parseSvgToObject('<svg viewBox="0 0 10 10"></svg>')).toThrow(
      /No supported vector/,
    );
    expect(() => parseSvgToObject('a'.repeat(MAX_SVG_BYTES + 1))).toThrow(
      /2 MB/,
    );
  });
});

describe('transformPathData', () => {
  it('converts relative commands to absolute and tracks bounds', () => {
    const bounds = {
      minX: Infinity,
      minY: Infinity,
      maxX: -Infinity,
      maxY: -Infinity,
    };
    const out = transformPathData('m 10 10 h 20 v 30 h -20 z', [1, 0, 0, 1, 0, 0], bounds);
    expect(out).toBe('M 10 10 L 30 10 L 30 40 L 10 40 Z');
    expect(bounds.minX).toBe(10);
    expect(bounds.minY).toBe(10);
    expect(bounds.maxX).toBe(30);
    expect(bounds.maxY).toBe(40);
  });
});
