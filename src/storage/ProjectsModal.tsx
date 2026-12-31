import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  HardDrive,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useShearStore, clearShearHistory, createEmptyProject } from '../store/useShearStore';
import { downloadTextFile } from '../export/exportSvg';
import {
  deleteProject,
  isIndexedDbAvailable,
  listProjects,
  loadProject,
  parseProjectJson,
  saveProject,
  serializeProject,
  type ProjectSummary,
} from './projectStorage';

export interface ProjectsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const sanitizeFilename = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'shear-project';

const formatTimestamp = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const project = useShearStore((state) => state.project);
  const theme = useShearStore((state) => state.theme);
  const setProject = useShearStore((state) => state.setProject);
  const isDark = theme === 'dark';

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();

  const [savedList, setSavedList] = useState<ProjectSummary[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const dbSupported = isIndexedDbAvailable();

  const refreshList = useCallback(async () => {
    if (!dbSupported) return;
    setLoading(true);
    try {
      const items = await listProjects();
      setSavedList(items);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not read saved projects.',
      );
    } finally {
      setLoading(false);
    }
  }, [dbSupported]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
      setError(null);
      setStatusMessage(null);
      setConfirmDeleteId(null);
      void refreshList();
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [isOpen, refreshList]);

  const handleSaveCurrent = async (): Promise<void> => {
    setError(null);
    setStatusMessage(null);
    try {
      const next = { ...project, updatedAt: new Date().toISOString() };
      await saveProject(next);
      setProject(next);
      setStatusMessage(`Saved "${next.name}" locally.`);
      await refreshList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save project.');
    }
  };

  const handleNewProject = (): void => {
    const fresh = createEmptyProject('Untitled Project', project.matPreset, project.unit);
    setProject(fresh);
    clearShearHistory();
    setStatusMessage('Created new blank project.');
    onClose();
  };

  const handleOpen = async (id: string): Promise<void> => {
    setError(null);
    try {
      const loaded = await loadProject(id);
      if (!loaded) {
        setError('Project could not be found in local storage.');
        return;
      }
      setProject(loaded);
      clearShearHistory();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open project.');
    }
  };

  const handleDuplicate = async (id: string): Promise<void> => {
    setError(null);
    try {
      const source = await loadProject(id);
      if (!source) return;
      const now = new Date().toISOString();
      const copyId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `proj_${Date.now()}`;
      await saveProject({
        ...source,
        id: copyId,
        name: `${source.name} Copy`,
        createdAt: now,
        updatedAt: now,
      });
      setStatusMessage(`Duplicated "${source.name}".`);
      await refreshList();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not duplicate project.',
      );
    }
  };

  const handleDelete = async (id: string): Promise<void> => {
    setError(null);
    try {
      await deleteProject(id);
      setConfirmDeleteId(null);
      setStatusMessage('Deleted saved project.');
      await refreshList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete project.');
    }
  };

  const handleExportJson = (): void => {
    const filename = `${sanitizeFilename(project.name)}.shear.json`;
    downloadTextFile(filename, serializeProject(project), 'application/json;charset=utf-8');
    setStatusMessage(`Exported ${filename}.`);
  };

  const handleImportJsonFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const raw = await file.text();
      const imported = parseProjectJson(raw);
      setProject(imported);
      clearShearHistory();
      if (dbSupported) {
        await saveProject(imported);
        await refreshList();
      }
      setStatusMessage(`Imported "${imported.name}".`);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not import .shear.json file.',
      );
    } finally {
      e.target.value = '';
    }
  };

  const panelClass = isDark
    ? 'bg-neutral-900 text-neutral-100 border-neutral-700'
    : 'bg-white text-neutral-900 border-neutral-300';
  const subtleText = isDark ? 'text-neutral-400' : 'text-neutral-600';

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className={`p-0 rounded-xl border shadow-2xl w-[min(92vw,680px)] max-h-[86vh] overflow-hidden backdrop:bg-black/60 ${panelClass}`}
    >
      <div className="flex flex-col max-h-[86vh]">
        {/* Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between shrink-0 ${
            isDark ? 'border-neutral-800' : 'border-neutral-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600/20 text-emerald-400 flex items-center justify-center">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <h2 id={titleId} className="text-sm font-semibold leading-tight">
                Local Projects &amp; Backups
              </h2>
              <p className={`text-[11px] ${subtleText}`}>
                Stored privately in IndexedDB on this device — zero cloud uploads
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Projects Dialog"
            className={`p-1.5 rounded-lg transition-colors ${
              isDark
                ? 'hover:bg-neutral-800 text-neutral-400 hover:text-white'
                : 'hover:bg-neutral-100 text-neutral-600 hover:text-black'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div
          className={`px-5 py-3 border-b flex flex-wrap items-center gap-2 text-xs ${
            isDark ? 'border-neutral-800 bg-neutral-950/50' : 'border-neutral-200 bg-neutral-50'
          }`}
        >
          <button
            type="button"
            onClick={handleNewProject}
            className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 ${
              isDark
                ? 'border-neutral-700 hover:bg-neutral-800 text-neutral-200'
                : 'border-neutral-300 hover:bg-neutral-200 text-neutral-800'
            }`}
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            New
          </button>

          <button
            type="button"
            disabled={!dbSupported}
            onClick={() => void handleSaveCurrent()}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            Save Current
          </button>

          <div className="flex-1" />

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => void handleImportJsonFile(e)}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 ${
              isDark
                ? 'border-neutral-700 hover:bg-neutral-800 text-neutral-200'
                : 'border-neutral-300 hover:bg-neutral-200 text-neutral-800'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Import .shear.json
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 ${
              isDark
                ? 'border-neutral-700 hover:bg-neutral-800 text-neutral-200'
                : 'border-neutral-300 hover:bg-neutral-200 text-neutral-800'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Export Backup
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
          {error && (
            <div
              role="alert"
              className={`rounded-lg border px-3 py-2 flex items-center gap-2 ${
                isDark
                  ? 'bg-red-950/50 border-red-800/70 text-red-200'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {statusMessage && (
            <p className="text-[11px] font-medium text-emerald-400">
              {statusMessage}
            </p>
          )}

          {!dbSupported ? (
            <p className={`py-8 text-center ${subtleText}`}>
              IndexedDB is unavailable in this browser context. You can still use{' '}
              <strong>Export Backup</strong> and <strong>Import .shear.json</strong> above.
            </p>
          ) : loading ? (
            <p className={`py-8 text-center ${subtleText}`}>
              Loading saved projects…
            </p>
          ) : savedList.length === 0 ? (
            <div
              className={`py-10 rounded-xl border border-dashed text-center ${
                isDark
                  ? 'border-neutral-800 text-neutral-500'
                  : 'border-neutral-300 text-neutral-500'
              }`}
            >
              No saved projects yet.
              <br />
              Click <strong>Save Current</strong> to store &ldquo;{project.name}&rdquo; locally.
            </div>
          ) : (
            <ul className="space-y-2">
              {savedList.map((item) => {
                const isActive = item.id === project.id;
                const confirming = confirmDeleteId === item.id;
                return (
                  <li
                    key={item.id}
                    className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                      isActive
                        ? isDark
                          ? 'border-emerald-500/60 bg-emerald-950/20'
                          : 'border-emerald-500 bg-emerald-50'
                        : isDark
                          ? 'border-neutral-800 bg-neutral-950/60'
                          : 'border-neutral-200 bg-neutral-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold truncate">{item.name}</span>
                        {isActive && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-600/20 text-emerald-400 font-semibold uppercase">
                            Open
                          </span>
                        )}
                      </div>
                      <div className={`text-[11px] flex flex-wrap items-center gap-2 mt-0.5 ${subtleText}`}>
                        <span className="font-mono">{item.matPreset}</span>
                        <span>·</span>
                        <span>
                          {item.objectCount}{' '}
                          {item.objectCount === 1 ? 'layer' : 'layers'}
                        </span>
                        <span>·</span>
                        <span>Updated {formatTimestamp(item.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleOpen(item.id)}
                        className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center gap-1"
                      >
                        <FolderOpen className="w-3 h-3" />
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDuplicate(item.id)}
                        title="Duplicate project"
                        aria-label={`Duplicate ${item.name}`}
                        className={`p-1.5 rounded ${
                          isDark
                            ? 'hover:bg-neutral-800 text-neutral-300'
                            : 'hover:bg-neutral-200 text-neutral-700'
                        }`}
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {confirming ? (
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          className="px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-white text-[10px] font-semibold"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          title="Delete saved project"
                          aria-label={`Delete ${item.name}`}
                          className="p-1.5 rounded text-neutral-400 hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3 border-t flex items-center justify-between text-[11px] shrink-0 ${
            isDark ? 'border-neutral-800' : 'border-neutral-200'
          }`}
        >
          <span className={subtleText}>
            Changes auto-save to IndexedDB while you design.
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium ${
              isDark
                ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200'
                : 'bg-neutral-200 hover:bg-neutral-300 text-neutral-800'
            }`}
          >
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
};

export default ProjectsModal;
