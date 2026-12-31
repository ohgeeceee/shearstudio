/**
 * Restores the most recent project and autosaves on change.
 *
 * The hook keeps persistence out of the store so the store remains a pure,
 * testable state container. If IndexedDB is unavailable (for example jsdom or
 * a private-mode quarantine), the app still runs in session-only mode and the
 * UI reports that instead of pretending work is saved.
 */
import { useEffect, useRef, useState } from 'react';
import { useShearStore } from '../store/useShearStore';
import { loadLatestProject, saveProject } from '../storage/projects';

export type SaveStatus = 'loading' | 'saved' | 'saving' | 'error';

const AUTOSAVE_MS = 600;

export function useProjectPersistence() {
  const project = useShearStore((state) => state.project);
  const [status, setStatus] = useState<SaveStatus>('loading');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [persistent, setPersistent] = useState(false);
  const hydrated = useRef(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    loadLatestProject()
      .then((saved) => {
        if (cancelled) return;
        if (saved) useShearStore.getState().setProject(saved);
        hydrated.current = true;
        setPersistent(true);
        setLastSavedAt(Date.now());
        setStatus('saved');
      })
      .catch(() => {
        if (cancelled) return;
        // Session-only mode is a supported fallback, not a silent failure.
        hydrated.current = true;
        setPersistent(false);
        setStatus('saved');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;

    setStatus('saving');
    if (timer.current !== null) window.clearTimeout(timer.current);

    timer.current = window.setTimeout(() => {
      saveProject(project)
        .then(() => {
          setLastSavedAt(Date.now());
          setStatus('saved');
        })
        .catch(() => {
          setPersistent(false);
          setStatus('error');
        });
    }, AUTOSAVE_MS);

    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, [project]);

  // Best-effort flush when the tab is closed or backgrounded.
  useEffect(() => {
    const flush = () => {
      if (!hydrated.current) return;
      void saveProject(project).catch(() => {
        setStatus('error');
      });
    };

    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [project]);

  return { status, lastSavedAt, persistent, hydrated: hydrated.current };
}