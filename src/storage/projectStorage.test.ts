import { describe, it, expect } from 'vitest';
import { SCHEMA_VERSION, type ShearProject } from '../types/shear';
import { parseProjectJson, serializeProject } from './projectStorage';

const sampleProject: ShearProject = {
  id: 'proj-1',
  schemaVersion: SCHEMA_VERSION,
  name: 'Birthday Stickers',
  matPreset: '12x12',
  unit: 'in',
  createdAt: '2026-12-30T10:00:00.000Z',
  updatedAt: '2026-12-30T12:00:00.000Z',
  objects: [
    {
      id: 'obj-1',
      name: 'Star',
      type: 'star',
      operation: 'cut',
      visible: true,
      locked: false,
      color: '#f59e0b',
      pathData: 'M 1 0 L 2 2 L 0 2 Z',
      x: 2,
      y: 3,
      width: 2,
      height: 2,
      rotation: 15,
      scaleX: 1,
      scaleY: -1,
      zIndex: 0,
    },
    {
      id: 'obj-2',
      name: 'Title',
      type: 'text',
      operation: 'draw',
      visible: true,
      locked: false,
      color: '#ec4899',
      pathData: 'M 0 0 L 4 0 L 4 1 L 0 1 Z',
      x: 4,
      y: 1,
      width: 4,
      height: 1,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      zIndex: 1,
      textProps: {
        text: 'Happy Day',
        fontFamily: 'Georgia, serif',
        fontSizeIn: 0.75,
        letterSpacing: 0.05,
        lineHeight: 1.2,
        align: 'center',
      },
    },
  ],
};

describe('projectStorage serialization & validation', () => {
  it('round-trips a ShearProject cleanly through JSON', () => {
    const json = serializeProject(sampleProject);
    const restored = parseProjectJson(json);

    expect(restored).toEqual(sampleProject);
    expect(restored.schemaVersion).toBe(SCHEMA_VERSION);
    expect(restored.objects[1].textProps?.text).toBe('Happy Day');
  });

  it('rejects empty, malformed, or invalid schema backups', () => {
    expect(() => parseProjectJson('')).toThrow(/empty/i);
    expect(() => parseProjectJson('{bad json')).toThrow(/not valid JSON/i);
    expect(() => parseProjectJson('[]')).toThrow(/JSON object/i);
    expect(() =>
      parseProjectJson(
        JSON.stringify({
          id: 'p1',
          name: 'Bad Mat',
          matPreset: '99x99',
          unit: 'in',
          objects: [],
        }),
      ),
    ).toThrow(/mat preset/i);
    expect(() =>
      parseProjectJson(
        JSON.stringify({
          id: 'p1',
          name: 'Bad Unit',
          matPreset: '12x12',
          unit: 'cm',
          objects: [],
        }),
      ),
    ).toThrow(/unit/i);
    expect(() =>
      parseProjectJson(
        JSON.stringify({
          id: 'p1',
          name: 'Bad Object',
          matPreset: '12x12',
          unit: 'in',
          objects: [{ id: 'o1', name: 'Oops', type: 'triangle' }],
        }),
      ),
    ).toThrow(/unsupported type/i);
  });
});
