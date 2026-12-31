import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearProjects, loadLatestProject, saveProject } from './projects';
import { createEmptyProject } from '../store/useShearStore';

describe('project persistence', () => {
  beforeEach(async () => {
    await clearProjects();
  });

  it('round-trips a project and returns the most recently updated one', async () => {
    const older = createEmptyProject('Older', '12x12', 'in');
    older.updatedAt = '2026-01-01T00:00:00.000Z';
    const newer = createEmptyProject('Newer', '12x24', 'mm');
    newer.updatedAt = '2026-01-02T00:00:00.000Z';

    await saveProject(older);
    await saveProject(newer);

    const loaded = await loadLatestProject();
    expect(loaded).not.toBeNull();
    expect(loaded?.id).toBe(newer.id);
    expect(loaded?.name).toBe('Newer');
    expect(loaded?.matPreset).toBe('12x24');
  });

  it('returns null when the store is empty', async () => {
    expect(await loadLatestProject()).toBeNull();
  });
});