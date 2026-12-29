import { describe, it, expect, beforeEach } from 'vitest';
import {
  useShearStore,
  createEmptyProject,
  undoShear,
  redoShear,
  clearShearHistory,
} from './useShearStore';

describe('useShearStore', () => {
  beforeEach(() => {
    useShearStore.setState({
      project: createEmptyProject('Unit Test Project', '12x12', 'in'),
      selectedIds: [],
      theme: 'dark',
      isBusy: false,
      busyMessage: null,
    });
    clearShearHistory();
  });

  it('creates an empty project with correct initial defaults', () => {
    const proj = createEmptyProject('My Canvas', '12x24', 'mm');
    expect(proj.name).toBe('My Canvas');
    expect(proj.matPreset).toBe('12x24');
    expect(proj.unit).toBe('mm');
    expect(proj.objects).toEqual([]);
    expect(proj.schemaVersion).toBe('1.0.0');
    expect(proj.id).toBeDefined();
  });

  it('adds an object and assigns z-index sequentially', () => {
    const store = useShearStore.getState();
    store.addObject({
      name: 'Item 1',
      type: 'rect',
      operation: 'cut',
      visible: true,
      locked: false,
      color: '#ff0000',
      pathData: 'M 0 0 L 1 0 L 1 1 L 0 1 Z',
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    });

    const state1 = useShearStore.getState();
    expect(state1.project.objects.length).toBe(1);
    expect(state1.project.objects[0].zIndex).toBe(0);
    expect(state1.selectedIds).toEqual([state1.project.objects[0].id]);

    store.addObject({
      name: 'Item 2',
      type: 'circle',
      operation: 'draw',
      visible: true,
      locked: false,
      color: '#00ff00',
      pathData: 'M 0 0 Z',
      x: 1,
      y: 1,
      width: 1,
      height: 1,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    });

    const state2 = useShearStore.getState();
    expect(state2.project.objects.length).toBe(2);
    expect(state2.project.objects[1].zIndex).toBe(1);
    expect(state2.selectedIds).toEqual([state2.project.objects[1].id]);
  });

  it('updates an object property', () => {
    const store = useShearStore.getState();
    store.addObject({
      name: 'Rect',
      type: 'rect',
      operation: 'cut',
      visible: true,
      locked: false,
      color: '#ff0000',
      pathData: 'M 0 0 Z',
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    });

    const added = useShearStore.getState().project.objects[0];
    store.updateObject(added.id, { color: '#0000ff', x: 5 });

    const updated = useShearStore.getState().project.objects[0];
    expect(updated.color).toBe('#0000ff');
    expect(updated.x).toBe(5);
  });

  it('removes objects and cleans selection', () => {
    const store = useShearStore.getState();
    store.addObject({
      name: 'Rect 1',
      type: 'rect',
      operation: 'cut',
      visible: true,
      locked: false,
      color: '#ff0000',
      pathData: 'M 0 0 Z',
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    });

    const obj1 = useShearStore.getState().project.objects[0];
    store.removeObjects([obj1.id]);

    const state = useShearStore.getState();
    expect(state.project.objects.length).toBe(0);
    expect(state.selectedIds).not.toContain(obj1.id);
  });

  it('duplicates objects with an offset and increments zIndex', () => {
    const store = useShearStore.getState();
    store.addObject({
      name: 'Original',
      type: 'rect',
      operation: 'cut',
      visible: true,
      locked: false,
      color: '#ff0000',
      pathData: 'M 0 0 Z',
      x: 1,
      y: 1,
      width: 2,
      height: 2,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    });

    const original = useShearStore.getState().project.objects[0];
    store.duplicateObjects([original.id]);

    const state = useShearStore.getState();
    expect(state.project.objects.length).toBe(2);
    const clone = state.project.objects[1];
    expect(clone.name).toBe('Original Copy');
    expect(clone.x).toBe(1.25);
    expect(clone.y).toBe(1.25);
    expect(clone.zIndex).toBe(1);
    expect(state.selectedIds).toEqual([clone.id]);
  });

  it('reorders objects up, down, front, and back', () => {
    const store = useShearStore.getState();
    store.addObjects([
      {
        name: 'A',
        type: 'rect',
        operation: 'cut',
        visible: true,
        locked: false,
        color: '#f00',
        pathData: '',
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
      },
      {
        name: 'B',
        type: 'rect',
        operation: 'cut',
        visible: true,
        locked: false,
        color: '#0f0',
        pathData: '',
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
      },
      {
        name: 'C',
        type: 'rect',
        operation: 'cut',
        visible: true,
        locked: false,
        color: '#00f',
        pathData: '',
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
      },
    ]);

    const [a, b, c] = useShearStore.getState().project.objects;
    expect([a.name, b.name, c.name]).toEqual(['A', 'B', 'C']);

    // Move A to front
    store.reorderObject(a.id, 'front');
    let names = useShearStore.getState().project.objects.map((o) => o.name);
    expect(names).toEqual(['B', 'C', 'A']);

    // Move A back down
    store.reorderObject(a.id, 'down');
    names = useShearStore.getState().project.objects.map((o) => o.name);
    expect(names).toEqual(['B', 'A', 'C']);

    // Move C to back
    const cObj = useShearStore.getState().project.objects.find((o) => o.name === 'C')!;
    store.reorderObject(cObj.id, 'back');
    names = useShearStore.getState().project.objects.map((o) => o.name);
    expect(names).toEqual(['C', 'B', 'A']);
  });

  it('supports undo and redo for project mutations', () => {
    const store = useShearStore.getState();
    expect(store.project.objects.length).toBe(0);

    store.addObject({
      name: 'Undoable',
      type: 'rect',
      operation: 'cut',
      visible: true,
      locked: false,
      color: '#ff0000',
      pathData: '',
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    });

    expect(useShearStore.getState().project.objects.length).toBe(1);

    undoShear();
    expect(useShearStore.getState().project.objects.length).toBe(0);

    redoShear();
    expect(useShearStore.getState().project.objects.length).toBe(1);
    expect(useShearStore.getState().project.objects[0].name).toBe('Undoable');
  });
});
