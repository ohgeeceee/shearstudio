import {
  Lock,
  LockOpen,
  Trash2,
  Copy,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import type { ShearProject } from '../types/shear';

interface LayersPanelProps {
  project: ShearProject;
  selectedIds: string[];
  onSelect: (ids: string[], additive: boolean) => void;
  onToggleVisible: (id: string) => void;
  onToggleLocked: (id: string) => void;
  onReorder: (id: string, direction: 'up' | 'down' | 'front' | 'back') => void;
  onDuplicate: (ids: string[]) => void;
  onDelete: (ids: string[]) => void;
}

export function LayersPanel({
  project,
  selectedIds,
  onSelect,
  onToggleVisible,
  onToggleLocked,
  onReorder,
  onDuplicate,
  onDelete,
}: LayersPanelProps) {
  // Top of the list is highest zIndex.
  const objects = [...project.objects].sort((a, b) => b.zIndex - a.zIndex);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b border-neutral-200 px-3 py-2 dark:border-neutral-800">
        <span className="text-xs font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
          Layers ({objects.length})
        </span>
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Duplicate selected"
              title="Duplicate selected"
              onClick={() => onDuplicate(selectedIds)}
              className="rounded p-1 text-neutral-600 hover:bg-neutral-100 hover:text-emerald-600 dark:text-neutral-400 dark:hover:bg-neutral-800"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Delete selected"
              title="Delete selected"
              onClick={() => onDelete(selectedIds)}
              className="rounded p-1 text-neutral-600 hover:bg-neutral-100 hover:text-red-500 dark:text-neutral-400 dark:hover:bg-neutral-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {objects.length === 0 ? (
          <div className="px-2 py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
            No objects on mat yet.
            <br />
            Add a shape from the left rail.
          </div>
        ) : (
          <ul className="space-y-1">
            {objects.map((obj) => {
              const selected = selectedIds.includes(obj.id);
              return (
                <li
                  key={obj.id}
                  className={`flex items-center gap-1 rounded border px-1 py-1 ${
                    selected
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                >
                  <button
                    type="button"
                    aria-label={`Select ${obj.name}`}
                    title={obj.name}
                    onClick={(event) =>
                      onSelect([obj.id], event.shiftKey || event.ctrlKey || event.metaKey)
                    }
                    className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-1 text-left text-xs text-neutral-800 dark:text-neutral-200"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: obj.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{obj.name}</span>
                    <span className="shrink-0 font-mono text-[10px] uppercase text-neutral-500 dark:text-neutral-400">
                      {obj.operation}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-label={`${obj.visible ? 'Hide' : 'Show'} ${obj.name}`}
                    title={obj.visible ? 'Hide' : 'Show'}
                    onClick={() => onToggleVisible(obj.id)}
                    className="rounded p-1 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                  >
                    {obj.visible ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`${obj.locked ? 'Unlock' : 'Lock'} ${obj.name}`}
                    title={obj.locked ? 'Unlock' : 'Lock'}
                    onClick={() => onToggleLocked(obj.id)}
                    className={`rounded p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
                      obj.locked
                        ? 'text-amber-500'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {obj.locked ? (
                      <Lock className="h-3.5 w-3.5" />
                    ) : (
                      <LockOpen className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Bring ${obj.name} forward`}
                    title="Bring forward"
                    onClick={() => onReorder(obj.id, 'up')}
                    className="rounded p-1 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Send ${obj.name} backward`}
                    title="Send backward"
                    onClick={() => onReorder(obj.id, 'down')}
                    className="rounded p-1 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}