import { useEffect, useState } from 'react';
import { useShearStore } from '../store/useShearStore';

/**
 * Undo/redo availability straight from the zundo temporal stack.
 * Selection-only changes must not create history entries, so the buttons stay
 * accurate after clicking around the canvas.
 */
export function useHistoryFlags() {
  const [flags, setFlags] = useState({ canUndo: false, canRedo: false });

  useEffect(() => {
    const temporal = useShearStore.temporal as unknown as {
      getState(): { pastStates?: unknown[]; futureStates?: unknown[] };
      subscribe(listener: (state: unknown, prev: unknown) => void): () => void;
    };

    const update = () => {
      const { pastStates = [], futureStates = [] } = temporal.getState();
      setFlags({ canUndo: pastStates.length > 0, canRedo: futureStates.length > 0 });
    };

    update();
    return temporal.subscribe(update);
  }, []);

  return flags;
}