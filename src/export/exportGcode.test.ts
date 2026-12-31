import { describe, it, expect } from 'vitest';
import type { ShearProject } from '../types/shear';
import { exportProjectToGcode } from './exportGcode';

const project: ShearProject = {
  id: 'g1',
  schemaVersion: '1.0.0',
  name: 'Plotter Test',
  matPreset: '12x12',
  unit: 'in',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  objects: [
    {
      id: 'sq',
      name: 'Square',
      type: 'rect',
      operation: 'cut',
      visible: true,
      locked: false,
      color: '#10b981',
      pathData: 'M 0 0 L 1 0 L 1 1 L 0 1 Z',
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      zIndex: 0,
    },
    {
      id: 'txt',
      name: 'Label',
      type: 'text',
      operation: 'draw',
      visible: true,
      locked: false,
      color: '#ec4899',
      pathData: 'M 0 0 L 2 0 L 2 1 L 0 1 Z',
      x: 2,
      y: 2,
      width: 2,
      height: 1,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      zIndex: 1,
      textProps: {
        text: 'Hi',
        fontFamily: 'sans-serif',
        fontSizeIn: 0.5,
        letterSpacing: 0,
        lineHeight: 1.1,
        align: 'left',
      },
    },
  ],
};

describe('exportProjectToGcode', () => {
  it('generates millimeter GRBL G-code with exact perimeter length', () => {
    const res = exportProjectToGcode(project, {
      feedRateMmMin: 800,
      travelRateMmMin: 3000,
      penDownCmd: 'M3 S90',
      penUpCmd: 'M5',
      originBottomLeft: false,
    });

    expect(res.objectCount).toBe(1);
    expect(res.segmentCount).toBe(4);
    // 1" x 1" square perimeter = 4 inches = 101.6 mm
    expect(res.totalCutLengthMm).toBeCloseTo(101.6, 1);
    expect(res.gcode).toContain('G21');
    expect(res.gcode).toContain('G90');
    expect(res.gcode).toContain('M3 S90');
    expect(res.gcode).toContain('M5');
    expect(res.gcode).toContain('M2');
    expect(res.warnings).toHaveLength(1);
  });
});
