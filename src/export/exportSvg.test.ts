import { describe, it, expect } from 'vitest';
import type { ShearProject } from '../types/shear';
import { exportProjectToSvg } from './exportSvg';

const makeProject = (unit: 'in' | 'mm' = 'in'): ShearProject => ({
  id: 'p1',
  schemaVersion: '1.0.0',
  name: 'Vinyl <Decal> & Sign',
  matPreset: '12x12',
  unit,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  objects: [
    {
      id: 'o1',
      name: 'Box',
      type: 'rect',
      operation: 'cut',
      visible: true,
      locked: false,
      color: '#10b981',
      pathData: 'M 0 0 L 2 0 L 2 2 L 0 2 Z',
      x: 1,
      y: 1,
      width: 2,
      height: 2,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      zIndex: 0,
    },
    {
      id: 'o2',
      name: 'Hidden',
      type: 'rect',
      operation: 'draw',
      visible: false,
      locked: false,
      color: '#3b82f6',
      pathData: 'M 0 0 L 1 0 L 1 1 L 0 1 Z',
      x: 4,
      y: 4,
      width: 1,
      height: 1,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      zIndex: 1,
    },
  ],
});

describe('exportProjectToSvg', () => {
  it('exports physical inch dimensions, escapes XML, and skips hidden layers', () => {
    const res = exportProjectToSvg(makeProject('in'), [], {
      includeWeedingBox: true,
      weedingPaddingIn: 0.25,
      groupByOperation: true,
      groupByColor: true,
    });

    expect(res.objectCount).toBe(1);
    expect(res.width).toBe(12);
    expect(res.height).toBe(12);
    expect(res.svg).toContain('width="12in" height="12in"');
    expect(res.svg).toContain('Vinyl &lt;Decal&gt; &amp; Sign');
    expect(res.svg).toContain('id="weeding-box"');
    expect(res.svg).toContain('id="layer-cut"');
    expect(res.svg).toContain('data-color="#10b981"');
    expect(res.svg).not.toContain('Hidden');
  });

  it('converts dimensions to millimeters when project unit is mm', () => {
    const res = exportProjectToSvg(makeProject('mm'), ['o1'], {
      includeWeedingBox: false,
      weedingPaddingIn: 0,
      groupByOperation: false,
      groupByColor: false,
      onlySelected: true,
    });

    expect(res.unit).toBe('mm');
    expect(res.width).toBeCloseTo(304.8, 1);
    expect(res.svg).toContain('width="304.8mm"');
  });
});
