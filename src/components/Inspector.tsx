import type {
  AlignMode,
  DistributeAxis,
  ShearObject,
  ShearProject,
} from '../types/shear';
import { convertUnit } from '../geometry/units';

interface InspectorProps {
  project: ShearProject;
  selected: ShearObject[];
  onPatch: (patch: Partial<ShearObject>) => void;
  onAlign: (mode: AlignMode) => void;
  onDistribute: (axis: DistributeAxis) => void;
  onDuplicate: (ids: string[]) => void;
  onDelete: (ids: string[]) => void;
}

const ALIGN_MODES: { mode: AlignMode; label: string }[] = [
  { mode: 'left', label: 'Left' },
  { mode: 'center-h', label: 'Center H' },
  { mode: 'right', label: 'Right' },
  { mode: 'top', label: 'Top' },
  { mode: 'center-v', label: 'Center V' },
  { mode: 'bottom', label: 'Bottom' },
];

export function Inspector({
  project,
  selected,
  onPatch,
  onAlign,
  onDistribute,
  onDuplicate,
  onDelete,
}: InspectorProps) {
  const unit = project.unit;
  const unitLabel = unit === 'mm' ? 'mm' : 'in';
  const toUnit = (value: number): number =>
    Number(convertUnit(value, 'in', unit).toFixed(unit === 'mm' ? 2 : 3));
  const toInches = (value: number): number => convertUnit(value, unit, 'in');
  const single = selected.length === 1 ? selected[0] : null;

  if (selected.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto p-3 text-xs text-neutral-500 dark:text-neutral-400">
        Select an object to edit its position, size, rotation, color, and
        operation. Shift-click or Ctrl-click to select multiple objects.
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 text-xs">
      <div className="mb-3 rounded border border-neutral-200 bg-neutral-50 px-2 py-1.5 dark:border-neutral-800 dark:bg-neutral-900/50">
        <strong>{single ? single.name : `${selected.length} objects selected`}</strong>
        <div className="mt-0.5 text-neutral-500 dark:text-neutral-400">
          {single
            ? 'Edit the properties below.'
            : 'Shared properties apply to every selected object.'}
        </div>
      </div>

      <label className="block">
        <span className="mb-1 block text-neutral-600 dark:text-neutral-400">Name</span>
        <input
          aria-label="Object name"
          value={single ? single.name : ''}
          onChange={(event) => onPatch({ name: event.target.value })}
          disabled={!single}
          placeholder={single ? undefined : `Rename all ${selected.length} objects`}
          className="w-full rounded border border-neutral-300 bg-white px-2 py-1.5 text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
        />
      </label>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="block">
          <span className="mb-1 block text-neutral-600 dark:text-neutral-400">Operation</span>
          <select
            aria-label="Operation"
            value={single ? single.operation : ''}
            onChange={(event) =>
              onPatch({ operation: event.target.value as ShearObject['operation'] })
            }
            disabled={!single}
            className="w-full rounded border border-neutral-300 bg-white px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
          >
            {!single && <option value="">Apply to all</option>}
            <option value="cut">Cut</option>
            <option value="draw">Draw</option>
            <option value="score">Score</option>
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-neutral-600 dark:text-neutral-400">Color</span>
          <input
            aria-label="Color"
            type="color"
            value={single && single.color.startsWith('#') ? single.color : '#000000'}
            onChange={(event) => onPatch({ color: event.target.value })}
            disabled={!single}
            className="h-[30px] w-full rounded border border-neutral-300 dark:border-neutral-700"
          />
        </label>
      </div>

      {single ? (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-neutral-600 dark:text-neutral-400">
                X ({unitLabel})
              </span>
              <input
                aria-label="X position"
                type="number"
                step={unit === 'mm' ? 1 : 0.25}
                value={toUnit(single.x)}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isFinite(value)) onPatch({ x: toInches(value) });
                }}
                className="w-full rounded border border-neutral-300 bg-white px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-neutral-600 dark:text-neutral-400">
                Y ({unitLabel})
              </span>
              <input
                aria-label="Y position"
                type="number"
                step={unit === 'mm' ? 1 : 0.25}
                value={toUnit(single.y)}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isFinite(value)) onPatch({ y: toInches(value) });
                }}
                className="w-full rounded border border-neutral-300 bg-white px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-neutral-600 dark:text-neutral-400">
                Rotation (deg)
              </span>
              <input
                aria-label="Rotation"
                type="number"
                step={1}
                value={single.rotation}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isFinite(value)) onPatch({ rotation: value });
                }}
                className="w-full rounded border border-neutral-300 bg-white px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-neutral-600 dark:text-neutral-400">
                Scale X
              </span>
              <input
                aria-label="Scale X"
                type="number"
                step={0.1}
                min={0.05}
                value={Number(single.scaleX.toFixed(2))}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isFinite(value) && value > 0) onPatch({ scaleX: value });
                }}
                className="w-full rounded border border-neutral-300 bg-white px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-neutral-600 dark:text-neutral-400">
                Scale Y
              </span>
              <input
                aria-label="Scale Y"
                type="number"
                step={0.1}
                min={0.05}
                value={Number(single.scaleY.toFixed(2))}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isFinite(value) && value > 0) onPatch({ scaleY: value });
                }}
                className="w-full rounded border border-neutral-300 bg-white px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </label>
            <div className="rounded border border-neutral-200 px-2 py-1.5 dark:border-neutral-800">
              <div className="text-neutral-600 dark:text-neutral-400">Size</div>
              <div>
                {toUnit(single.width * Math.abs(single.scaleX))} ×{' '}
                {toUnit(single.height * Math.abs(single.scaleY))} {unitLabel}
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-4">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                aria-label="Locked"
                checked={single.locked}
                onChange={(event) => onPatch({ locked: event.target.checked })}
              />
              Lock
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                aria-label="Visible"
                checked={single.visible}
                onChange={(event) => onPatch({ visible: event.target.checked })}
              />
              Visible
            </label>
          </div>
        </>
      ) : (
        <div className="mt-3 flex items-center gap-4">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              aria-label="Locked all selected"
              checked={selected.every((obj) => obj.locked)}
              onChange={(event) => onPatch({ locked: event.target.checked })}
            />
            Lock all
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              aria-label="Visible all selected"
              checked={selected.every((obj) => obj.visible)}
              onChange={(event) => onPatch({ visible: event.target.checked })}
            />
            Visible all
          </label>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => onDuplicate(selected.map((obj) => obj.id))}
          className="rounded border border-neutral-300 px-2 py-1 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
        >
          Duplicate
        </button>
        <button
          type="button"
          onClick={() => onDelete(selected.map((obj) => obj.id))}
          className="rounded border border-neutral-300 px-2 py-1 hover:bg-red-50 hover:text-red-600 dark:border-neutral-700 dark:hover:bg-red-500/10"
        >
          Delete
        </button>
      </div>

      <section className="mt-4 border-t border-neutral-200 pt-3 dark:border-neutral-800">
        <div className="mb-2 font-semibold text-neutral-700 dark:text-neutral-300">
          Align / distribute
        </div>
        <div className="flex flex-wrap gap-1">
          {selected.length > 1 &&
            ALIGN_MODES.map(({ mode, label }) => (
              <button
                key={mode}
                type="button"
                onClick={() => onAlign(mode)}
                className="rounded border border-neutral-300 px-2 py-1 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
              >
                {label}
              </button>
            ))}
          <button
            type="button"
            onClick={() => onAlign('center-mat')}
            className="rounded border border-neutral-300 px-2 py-1 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
          >
            Center on mat
          </button>
          {selected.length > 2 && (
            <>
              <button
                type="button"
                onClick={() => onDistribute('horizontal')}
                className="rounded border border-neutral-300 px-2 py-1 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
              >
                Distribute H
              </button>
              <button
                type="button"
                onClick={() => onDistribute('vertical')}
                className="rounded border border-neutral-300 px-2 py-1 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
              >
                Distribute V
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}