/**
 * src/store/useShearStore.ts
 *
 * Central Zustand store for Shear Studio with `zundo` temporal (undo/redo)
 * middleware. Strictly conforms to `src/types/shear.ts`.
 */

import { create } from 'zustand';
import { temporal } from 'zundo';
import {
  SCHEMA_VERSION,
  type MatPreset,
  type ShearObject,
  type ShearProject,
  type ShearStoreState,
  type ThemeMode,
  type Unit,
  type ViewportState,
} from '../types/shear';

const DEFAULT_VIEWPORT: ViewportState = {
  zoom: 1,
  panX: 0,
  panY: 0,
  showGrid: true,
  snapToGrid: true,
  gridStepIn: 0.25,
};

const createId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `obj_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
};

const nowIso = (): string => new Date().toISOString();

export const createEmptyProject = (
  name = 'Untitled Project',
  matPreset: MatPreset = '12x12',
  unit: Unit = 'in',
): ShearProject => {
  const timestamp = nowIso();
  return {
    id: createId(),
    schemaVersion: SCHEMA_VERSION,
    name,
    matPreset,
    unit,
    objects: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
};

const normalizeZIndices = (objects: ShearObject[]): ShearObject[] =>
  objects
    .slice()
    .sort((a, b) => a.zIndex - b.zIndex)
    .map((obj, index) => ({ ...obj, zIndex: index }));

const withUpdatedTimestamp = (
  project: ShearProject,
  patch: Partial<ShearProject>,
): ShearProject => ({
  ...project,
  ...patch,
  updatedAt: nowIso(),
});

export const useShearStore = create<ShearStoreState>()(
  temporal(
    (set, get) => ({
      project: createEmptyProject(),
      selectedIds: [],
      viewport: { ...DEFAULT_VIEWPORT },
      theme: 'dark' as ThemeMode,
      isBusy: false,
      busyMessage: null,

      // --- Project / History Actions ---

      setProject: (project) =>
        set({
          project: {
            ...project,
            objects: normalizeZIndices(project.objects),
          },
          selectedIds: [],
        }),

      setProjectName: (name) =>
        set((state) => ({
          project: withUpdatedTimestamp(state.project, { name }),
        })),

      setMatPreset: (matPreset) =>
        set((state) => ({
          project: withUpdatedTimestamp(state.project, { matPreset }),
        })),

      setUnit: (unit) =>
        set((state) => ({
          project: withUpdatedTimestamp(state.project, { unit }),
        })),

      setTheme: (theme) => set({ theme }),

      // --- Object CRUD ---

      addObject: (obj) => {
              const current = get().project.objects;
              const maxZ = current.reduce((max, item) => Math.max(max, item.zIndex), -1);
              const requestedId = obj.id ?? createId();
              const id = current.some((item) => item.id === requestedId)
                ? createId()
                : requestedId;
              const newObj: ShearObject = {
                ...obj,
                id,
                zIndex: maxZ + 1,
              };

        set((state) => ({
          project: withUpdatedTimestamp(state.project, {
            objects: [...state.project.objects, newObj],
          }),
          selectedIds: [newObj.id],
        }));
      },

      addObjects: (objs) => {
        if (objs.length === 0) return;

        set((state) => {
          let nextZ = state.project.objects.reduce(
            (max, item) => Math.max(max, item.zIndex),
            -1,
          );
          const created: ShearObject[] = objs.map((obj) => {
            nextZ += 1;
            return {
              ...obj,
              id: obj.id ?? createId(),
              zIndex: nextZ,
            };
          });

          return {
            project: withUpdatedTimestamp(state.project, {
              objects: [...state.project.objects, ...created],
            }),
            selectedIds: created.map((item) => item.id),
          };
        });
      },

      updateObject: (id, patch) =>
              set((state) => {
                // Identity and z-order are controlled by their own actions. Accepting
                // a patch here could desynchronize selection, array order, and zIndex.
                if (patch.id !== undefined || patch.zIndex !== undefined) return state;
                return {
                  project: withUpdatedTimestamp(state.project, {
                    objects: state.project.objects.map((obj) =>
                      obj.id === id ? { ...obj, ...patch } : obj,
                    ),
                  }),
                };
              }),

      replaceObjects: (removeIds, nextObjects) => {
        const removeSet = new Set(removeIds);
        set((state) => {
          const remaining = state.project.objects.filter(
            (obj) => !removeSet.has(obj.id),
          );
          const merged = normalizeZIndices([...remaining, ...nextObjects]);

          return {
            project: withUpdatedTimestamp(state.project, { objects: merged }),
            selectedIds: nextObjects.map((obj) => obj.id),
          };
        });
      },

      removeObjects: (ids) => {
              if (ids.length === 0) return;
              set((state) => {
                const locked = new Set(
                  state.project.objects.filter((obj) => obj.locked).map((obj) => obj.id),
                );
                const removable = ids.filter((id) => !locked.has(id));
                if (removable.length === 0) return state;

                const remove = new Set(removable);
                const remaining = normalizeZIndices(
                  state.project.objects.filter((obj) => !remove.has(obj.id)),
                );
                return {
                  project: withUpdatedTimestamp(state.project, { objects: remaining }),
                  // Keep locked selections intact; removable ids leave the selection.
                              selectedIds: state.selectedIds.filter((id) => locked.has(id)),
                };
              });
            },

      duplicateObjects: (ids) => {
              if (ids.length === 0) return;
              const DUPLICATE_OFFSET_IN = 0.25;

              set((state) => {
                const idSet = new Set(ids);
                const targets = state.project.objects.filter(
                  (obj) => idSet.has(obj.id) && !obj.locked,
                );
                if (targets.length === 0) return state;

          let nextZ = state.project.objects.reduce(
            (max, item) => Math.max(max, item.zIndex),
            -1,
          );

          const clones: ShearObject[] = targets.map((obj) => {
            nextZ += 1;
            return {
              ...obj,
              id: createId(),
              name: `${obj.name} Copy`,
              x: obj.x + DUPLICATE_OFFSET_IN,
              y: obj.y + DUPLICATE_OFFSET_IN,
              zIndex: nextZ,
            };
          });

          return {
            project: withUpdatedTimestamp(state.project, {
              objects: [...state.project.objects, ...clones],
            }),
            selectedIds: clones.map((obj) => obj.id),
          };
        });
      },

      reorderObject: (id, direction) =>
        set((state) => {
          const sorted = normalizeZIndices(state.project.objects);
          const index = sorted.findIndex((obj) => obj.id === id);
          if (index === -1) return state;

          const [target] = sorted.splice(index, 1);

          if (direction === 'up') {
            sorted.splice(Math.min(index + 1, sorted.length), 0, target);
          } else if (direction === 'down') {
            sorted.splice(Math.max(index - 1, 0), 0, target);
          } else if (direction === 'front') {
            sorted.push(target);
          } else if (direction === 'back') {
            sorted.unshift(target);
          }

          return {
            project: withUpdatedTimestamp(state.project, {
              objects: sorted.map((obj, idx) => ({ ...obj, zIndex: idx })),
            }),
          };
        }),

      // --- Selection & Viewport ---

      setSelectedIds: (selectedIds) => set({ selectedIds }),

      clearSelection: () => set({ selectedIds: [] }),

      setViewport: (patch) =>
        set((state) => ({
          viewport: { ...state.viewport, ...patch },
        })),

      setBusy: (isBusy, busyMessage = null) => set({ isBusy, busyMessage }),
    }),
    {
          // Only track project mutations in the undo/redo stack. Selection and
          // viewport changes are UI state, not design history; without an equality
          // check zundo would push a snapshot for every click and evict real edits.
          partialize: (state) => ({ project: state.project }),
          equality: (a, b) => a.project === b.project,
          limit: 50,
        },
  ),
);

/** Drop selection ids that no longer exist (e.g. after an undo). */
const pruneSelection = (): void => {
  const state = useShearStore.getState();
  const valid = new Set(state.project.objects.map((obj) => obj.id));
  const next = state.selectedIds.filter((id) => valid.has(id));
  if (next.length !== state.selectedIds.length) {
    useShearStore.setState({ selectedIds: next });
  }
};

/** Convenience helpers for undo/redo buttons & keyboard shortcuts */
export const undoShear = (): void => {
  useShearStore.temporal.getState().undo();
  pruneSelection();
};

export const redoShear = (): void => {
  useShearStore.temporal.getState().redo();
  pruneSelection();
};

export const clearShearHistory = (): void => {
  useShearStore.temporal.getState().clear();
};