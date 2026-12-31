import { describe, expect, it } from 'vitest';
import { buildSvg } from './svg';
import { createEmptyProject } from '../store/useShearStore';
import type { ExportSvgOptions, ShearObject } from '../types/shear';

const obj = (patch: Partial<ShearObject> & { id: string }): ShearObject => ({
  name: patch.id,
  type: 'rect',
  operation: 'cut',
  visible: true,
  locked: false,
  color: '#22c55e',
  pathData: 'M 0 0 L 2 0 L 2 2 L 0 2 Z',
  x: 1,
  y: 1,
  width: 2,
  height: 2,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  zIndex: 0,
  ...patch,
});

const options = (patch: Partial<ExportSvgOptions> = {}): ExportSvgOptions => ({
  includeWeedingBox: true,
  weedingPaddingIn: 0.25,
  groupByOperation: true,
  groupByColor: false,
  onlySelected: false,
  ...patch,
});

describe('SVG export', () => {
  it('exports exact physical dimensions, a weeding box, and hides invisible objects', () => {
    const project = createEmptyProject('Export Test', '12x12', 'in');
    project.objects = [
      obj({ id: 'rect', name: 'Rect', x: 1, y: 1 }),
      obj({ id: 'circle', name: 'Circle', x: 3.5, y: 1, color: '#2563eb' }),
      obj({ id: 'hidden', name: 'Hidden', x: 8, y: 8, visible: false }),
      obj({ id: 'locked', name: 'Locked', x: 6, y: 6, width: 1, height: 1, locked: true, pathData: 'M 0 0 L 1 0 L 1 1 L 0 1 Z' }),
    ];

    const result = buildSvg(project, options());

    expect(result.objectCount).toBe(3);
    expect(result.widthIn).toBe(6.5);
    expect(result.heightIn).toBe(6.5);
    expect(result.svg).toContain('width="6.5in"');
    expect(result.svg).toContain('height="6.5in"');
    expect(result.svg).toContain('viewBox="0.75 0.75 6.5 6.5"');
    expect(result.svg).toContain('data-weeding-box="true"');
    expect(result.svg).not.toContain('hidden');
    expect(result.svg).toContain('locked');
  });

  it('can export only the selection', () => {
    const project = createEmptyProject('Selection Export', '12x12', 'in');
    project.objects = [
      obj({ id: 'rect', name: 'Rect', x: 1, y: 1 }),
      obj({ id: 'other', name: 'Other', x: 6, y: 6 }),
    ];

    const result = buildSvg(project, options({ onlySelected: true }), ['rect']);

    expect(result.objectCount).toBe(1);
    expect(result.svg).toContain('id="rect"');
    expect(result.svg).not.toContain('id="other"');
    expect(result.widthIn).toBe(2.5);
    expect(result.heightIn).toBe(2.5);
  });

  it('falls back to the full mat when there is nothing to export', () => {
    const project = createEmptyProject('Empty', '12x12', 'in');
    const result = buildSvg(project, options());

    expect(result.objectCount).toBe(0);
    expect(result.widthIn).toBe(12.5);
    expect(result.heightIn).toBe(12.5);
  });
});