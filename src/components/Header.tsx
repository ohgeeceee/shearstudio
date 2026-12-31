import { useEffect, useState } from 'react';
import { Download, Moon, Redo2, Sun, Undo2 } from 'lucide-react';
import type { MatPreset, ThemeMode, Unit } from '../types/shear';

interface HeaderProps {
  projectName: string;
  matPreset: MatPreset;
  unit: Unit;
  theme: ThemeMode;
  saveLabel: string;
  onThemeToggle: () => void;
  onCommitName: (name: string) => void;
  onPreset: (preset: MatPreset) => void;
  onUnit: (unit: Unit) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onExport: () => void;
}

const PRESETS: { preset: MatPreset; label: string; full: string }[] = [
  { preset: '12x12', label: '12×12', full: '12 × 12 inch' },
  { preset: '12x24', label: '12×24', full: '12 × 24 inch' },
  { preset: 'joy-4.5x12', label: 'Joy 4.5×12', full: 'Joy 4.5 × 12 inch' },
];

export function Header({
  projectName,
  matPreset,
  unit,
  theme,
  saveLabel,
  onThemeToggle,
  onCommitName,
  onPreset,
  onUnit,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onExport,
}: HeaderProps) {
  const [draft, setDraft] = useState(projectName);

  useEffect(() => setDraft(projectName), [projectName]);

  const commitName = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      setDraft(projectName);
      return;
    }
    if (trimmed !== projectName) onCommitName(trimmed);
  };

  return (
    <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b border-neutral-300 bg-white px-3 py-2 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
          <span aria-hidden="true">✂</span>
        </div>
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-sm font-bold leading-tight tracking-tight">
            Shear Studio
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
              v0.1.0
            </span>
          </h1>
          <input
            aria-label="Project name"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              if (event.key === 'Escape') {
                setDraft(projectName);
                event.currentTarget.blur();
              }
            }}
            className="block w-40 truncate rounded border border-transparent bg-transparent text-xs text-neutral-600 hover:border-neutral-300 focus:border-emerald-500 focus:bg-white focus:outline-none dark:text-neutral-300 dark:hover:border-neutral-700"
          />
        </div>
      </div>

      <span
        role="status"
        className={`hidden text-xs lg:inline ${
          saveLabel === 'Not saved'
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-neutral-500 dark:text-neutral-400'
        }`}
      >
        {saveLabel}
      </span>

      <div className="flex flex-wrap items-center gap-1.5">
        <div
          className="flex items-center gap-1 rounded-lg border border-neutral-300 p-0.5 dark:border-neutral-700"
          role="group"
          aria-label="Mat preset"
        >
          {PRESETS.map(({ preset, label, full }) => (
            <button
              key={preset}
              type="button"
              data-preset={preset}
              aria-label={`Mat preset: ${full}`}
              aria-pressed={matPreset === preset}
              onClick={() => onPreset(preset)}
              className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                matPreset === preset
                  ? 'bg-emerald-700 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          className="flex overflow-hidden rounded-lg border border-neutral-300 dark:border-neutral-700"
          role="group"
          aria-label="Unit"
        >
          {(['in', 'mm'] as Unit[]).map((option) => (
            <button
              key={option}
              type="button"
              aria-label={`Unit ${option === 'in' ? 'inches' : 'millimeters'}`}
              aria-pressed={unit === option}
              onClick={() => onUnit(option)}
              className={`min-h-8 px-2 py-1 text-xs font-semibold ${
                unit === option
                  ? 'bg-neutral-700 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
              }`}
            >
              {option.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Undo"
            title="Undo (Ctrl/Cmd+Z)"
            onClick={onUndo}
            disabled={!canUndo}
            className="min-h-9 min-w-9 rounded p-2 text-neutral-700 hover:bg-neutral-100 disabled:opacity-30 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Redo"
            title="Redo (Ctrl/Cmd+Shift+Z)"
            onClick={onRedo}
            disabled={!canRedo}
            className="min-h-9 min-w-9 rounded p-2 text-neutral-700 hover:bg-neutral-100 disabled:opacity-30 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          aria-label="Toggle theme"
          title="Toggle theme"
          onClick={onThemeToggle}
          className="min-h-9 min-w-9 rounded p-2 text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          aria-label="Export SVG"
          title="Export SVG"
          onClick={onExport}
          className="ml-1 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Export SVG</span>
        </button>
      </div>
    </header>
  );
}