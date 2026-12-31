import { describe, expect, it } from 'vitest';
import { buildGcode, samplePath } from './gcode';
import { createEmptyProject } from '../store/useShearStore';
import type { ShearObject } from '../types/shear';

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

const gcodeOptions = {
  feedRateMmMin: 600,
  travelRateMmMin: 1200,
  penDownCmd: 'M3 S90',
  penUpCmd: 'M5',
  originBottomLeft: false,
};

describe('G-code export', () => {
  it('samples rects and emits absolute mm moves with pen commands', () => {
    const project = createEmptyProject('Gcode Test', '12x12', 'in');
    project.objects = [obj({ id: 'rect', x: 1, y: 1 })];

    const output = buildGcode(project, gcodeOptions);

    expect(output).toContain('G21');
    expect(output).toContain('G90');
    expect(output).toContain('M3 S90');
    expect(output).toContain('M5');
    expect(output).toContain('G1 X25.4 Y25.4 F600');
    expect(output).toContain('G1 X76.2 Y25.4 F600');
    expect(output).toContain('G1 X76.2 Y76.2 F600');
    expect(output).toContain('G1 X25.4 Y76.2 F600');
  });

  it('supports a bottom-left origin in millimetres', () => {
    const project = createEmptyProject('Gcode Origin', '12x12', 'in');
    project.objects = [obj({ id: 'rect', x: 1, y: 1 })];

    const output = buildGcode(project, { ...gcodeOptions, originBottomLeft: true });

    // First point is (1,1) in a 12in mat: x=25.4mm, y=(12-1)*25.4=279.4mm.
    expect(output).toContain('G1 X25.4 Y279.4 F600');
    expect(output).toContain('G1 X76.2 Y228.6 F600');
  });

  it('skips hidden objects and includes locked ones', () => {
    const project = createEmptyProject('Gcode Select', '12x12', 'in');
    project.objects = [
      obj({ id: 'visible', x: 1, y: 1 }),
      obj({ id: 'hidden', x: 6, y: 6, visible: false }),
      obj({ id: 'locked', x: 10, y: 10, width: 1, height: 1, pathData: 'M 0 0 L 1 0 L 1 1 L 0 1 Z', locked: true }),
    ];

    const output = buildGcode(project, gcodeOptions);

    expect(output).not.toContain('X152.4 Y152.4');
    expect(output).toContain('X254 Y254');
  });

  it('samples arcs without producing non-finite coordinates', () => {
    const project = createEmptyProject('Gcode Circle', '12x12', 'in');
    project.objects = [
      obj({
        id: 'circle',
        pathData: 'M 1 0 A 1 1 0 1 1 1 2 A 1 1 0 1 1 1 0 Z',
        width: 2,
        height: 2,
      }),
    ];

    const output = buildGcode(project, gcodeOptions);
    const moveCount = (output.match(/G1 /g) ?? []).length;

    expect(moveCount).toBeGreaterThan(20);
    expect(output).not.toMatch(/NaN|Infinity/);
  });

  it('emits a safe header when there is nothing to cut', () => {
    const project = createEmptyProject('Gcode Empty', '12x12', 'in');
    const output = buildGcode(project, gcodeOptions);

    expect(output).toContain('no visible cut paths');
    expect(output).not.toMatch(/G1 /);
  });

  it('samples the arc path into a closed-ish circle', () => {
    const subpaths = samplePath('M 0 0 A 5 5 0 1 1 0 10 A 5 5 0 1 1 0 0 Z');
    expect(subpaths).toHaveLength(1);
    expect(subpaths[0].length).toBeGreaterThan(10);
    expect(subpaths[0].at(-1)).toEqual(subpaths[0][0]);
  });
});