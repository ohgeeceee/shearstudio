import { beforeEach, describe, expect, it } from 'vitest';
import type { ShearObject } from '../types/shear';
import {
  clearShearHistory,
  createEmptyProject,
  undoShear,
  useShearStore,
} from './useShearStore';

const makeObject = (name: string, patch: Partial<ShearObject> = {}): ShearObject => ({
  id: `${name.toLowerCase()}-id`,
  name,
  type: 'rect',
  operation: 'cut',
  visible: true,
  locked: false,
  color: '#22c55e',
  pathData: 'M 0 0 L 1 0 L 1 1 L 0 1 Z',
  x: 1,
  y: 1,
  width: 1,
  height: 1,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  zIndex: 0,
  ...patch,
});

describe('store history and lock semantics', () => {
  beforeEach(() => {
    useShearStore.setState({
      project: createEmptyProject('Regression', '12x12', 'in'),
      selectedIds: [],
      theme: 'dark',
      isBusy: false,
      busyMessage: null,
    });
    clearShearHistory();
  });

  it('does not record selection-only changes and prunes undo selection', () => {
    const store = useShearStore.getState();
    store.addObject(makeObject('A'));
    store.addObject(makeObject('B'));

    const a = useShearStore.getState().project.objects[0];
    const b = useShearStore.getState().project.objects[1];

    store.setSelectedIds([]);
    store.setSelectedIds([b.id]);
    store.setSelectedIds([a.id]);
    store.clearSelection();

    undoShear();
    const state = useShearStore.getState();
    expect(state.project.objects.map((obj) => obj.name)).toEqual(['A']);
    expect(state.selectedIds).not.toContain(b.id);
    expect(state.selectedIds.every((id) => state.project.objects.some((o) => o.id === id))).toBe(
      true,
    );
  });

  it('refuses to delete or duplicate locked objects', () => {
    const store = useShearStore.getState();
    store.addObject(makeObject('Locked', { locked: true }));
    store.addObject(makeObject('Free'));

    const locked = useShearStore.getState().project.objects.find(
      (obj) => obj.name === 'Locked',
    )!;
    const free = useShearStore.getState().project.objects.find(
      (obj) => obj.name === 'Free',
    )!;

    store.setSelectedIds([locked.id, free.id]);
    store.removeObjects([locked.id, free.id]);
    let state = useShearStore.getState();
    expect(state.project.objects.map((obj) => obj.name)).toEqual(['Locked']);
    expect(state.selectedIds).toContain(locked.id);

    store.duplicateObjects([locked.id]);
    state = useShearStore.getState();
    expect(state.project.objects).toHaveLength(1);
    expect(state.project.objects[0].name).toBe('Locked');
  });

  it('ignores id and zIndex patches from updateObject', () => {
    const store = useShearStore.getState();
    store.addObject(makeObject('Stable'));

    const before = useShearStore.getState().project.objects[0];
    store.updateObject(before.id, { id: 'hacked', zIndex: 99 } as Partial<ShearObject>);

    const after = useShearStore.getState().project.objects[0];
    expect(after.id).toBe(before.id);
    expect(after.zIndex).toBe(before.zIndex);
  });
});