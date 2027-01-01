import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ProjectsModal } from './ProjectsModal';
import { useShearStore } from '../store/useShearStore';

describe('ProjectsModal Component', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    useShearStore.setState({
      project: {
        id: 'proj-modal-test',
        schemaVersion: '1.0.0',
        name: 'Library Project',
        matPreset: '12x12',
        unit: 'in',
        objects: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      selectedIds: [],
      theme: 'dark',
    });
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    if (container.parentElement) {
      document.body.removeChild(container);
    }
  });

  it('renders modal title, active project details, and action buttons', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<ProjectsModal isOpen onClose={() => {}} />);
    });

    expect(container.textContent).toContain('Project Library & Backups');
    expect(container.textContent).toContain('Active Project:');
    expect(container.textContent).toContain('Library Project');
    expect(container.textContent).toContain('New');
    expect(container.textContent).toContain('Save');
    expect(container.textContent).toContain('Export .shear.json');
    expect(container.textContent).toContain('Import File');
  });

  it('supports creating a new empty project via New button', async () => {
    let closed = false;
    root = createRoot(container);
    await act(async () => {
      root?.render(
        <ProjectsModal
          isOpen
          onClose={() => {
            closed = true;
          }}
        />,
      );
    });

    const newBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('New'),
    ) as HTMLButtonElement;
    expect(newBtn).toBeDefined();

    await act(async () => {
      newBtn.click();
    });

    expect(closed).toBe(true);
    const { project } = useShearStore.getState();
    expect(project.name).toBe('Untitled Project');
    expect(project.objects).toHaveLength(0);
  });
});
