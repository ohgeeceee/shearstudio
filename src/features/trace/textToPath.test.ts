import { describe, it, expect, vi } from 'vitest';
import { convertTextObjectToPath } from './textToPath';
import type { ShearObject } from '../../types/shear';
import { createShapeObject, createTextObject } from '../../geometry';

describe('convertTextObjectToPath', () => {
  it('throws an error if object is not an editable text object', () => {
    const rect: ShearObject = {
      ...createShapeObject('rect', 0, '12x12'),
      id: 'rect-id',
      zIndex: 0,
    };
    expect(() => convertTextObjectToPath(rect)).toThrow(
      'Selected layer is not an editable text object.',
    );
  });

  it('throws an error if text layer text is empty or only whitespace', () => {
    const textObj: ShearObject = {
      ...createTextObject('   ', 0, '12x12'),
      id: 'text-id',
      zIndex: 0,
    };
    expect(() => convertTextObjectToPath(textObj)).toThrow(
      'Text layer is empty.',
    );
  });

  it('converts a valid text object into a path object when canvas 2D is available', () => {
    const textObj: ShearObject = {
      ...createTextObject('HELLO', 0, '12x12'),
      id: 'text-id',
      zIndex: 0,
    };

    // Mock HTMLCanvasElement.prototype.getContext to simulate a 2D rendering context
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const mockImageData = {
      width: 100,
      height: 40,
      data: new Uint8ClampedArray(100 * 40 * 4),
    };
    // Draw a small solid 10x10 block in the mock imageData to produce a valid trace
    for (let y = 10; y < 20; y += 1) {
      for (let x = 10; x < 20; x += 1) {
        const idx = (y * 100 + x) * 4;
        mockImageData.data[idx] = 0;
        mockImageData.data[idx + 1] = 0;
        mockImageData.data[idx + 2] = 0;
        mockImageData.data[idx + 3] = 255;
      }
    }

    const mockCtx = {
      clearRect: vi.fn(),
      fillText: vi.fn(),
      getImageData: vi.fn().mockReturnValue(mockImageData),
      fillStyle: '',
      font: '',
      textBaseline: '',
      textAlign: '',
    };

    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(mockCtx) as any;

    try {
      const converted = convertTextObjectToPath(textObj);
      expect(converted.type).toBe('path');
      expect(converted.name).toBe(textObj.name);
      expect(converted.color).toBe(textObj.color);
      expect(converted.pathData.startsWith('M ')).toBe(true);
      expect(converted.width).toBeGreaterThan(0);
      expect(converted.height).toBeGreaterThan(0);
    } finally {
      HTMLCanvasElement.prototype.getContext = origGetContext;
    }
  });

  it('throws an error if canvas 2D context is unavailable', () => {
    const textObj: ShearObject = {
      ...createTextObject('TEST', 0, '12x12'),
      id: 'text-id',
      zIndex: 0,
    };
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(null) as any;

    try {
      expect(() => convertTextObjectToPath(textObj)).toThrow(
        'Canvas 2D context is unavailable in this browser.',
      );
    } finally {
      HTMLCanvasElement.prototype.getContext = origGetContext;
    }
  });
});
