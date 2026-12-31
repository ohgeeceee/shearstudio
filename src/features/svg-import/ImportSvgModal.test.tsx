import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ImportSvgModal } from './ImportSvgModal';
import { useShearStore } from '../../store/useShearStore';

describe('ImportSvgModal', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    useShearStore.setState({
      project: {
        id: 'test-proj',
        schemaVersion: '1.0.0',
        name: 'Test Project',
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

  it('parses pasted SVG markup and adds it centered on the cutting mat', async () => {
    let closed = false;
    root = createRoot(container);

    await act(async () => {
      root?.render(
        <ImportSvgModal
          isOpen
          onClose={() => {
            closed = true;
          }}
        />,
      );
    });

    const pasteTab = Array.from(container.querySelectorAll('button[role="tab"]')).find(
      (b) => b.textContent?.includes('Paste'),
    ) as HTMLButtonElement;
    await act(async () => {
      pasteTab.click();
    });

    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )?.set;
    await act(async () => {
      setter?.call(
        textarea,
        '<svg viewBox="0 0 100 100"><path d="M0 0 L100 0 L50 100 Z" fill="#22c55e"/></svg>',
      );
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const parseBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Parse & Preview'),
    ) as HTMLButtonElement;
    await act(async () => {
      parseBtn.click();
    });

    expect(container.textContent).toContain('Ready to import');

    const addBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Add to Mat'),
    ) as HTMLButtonElement;
    await act(async () => {
      addBtn.click();
    });

    const { project } = useShearStore.getState();
    expect(closed).toBe(true);
    expect(project.objects).toHaveLength(1);
    expect(project.objects[0].type).toBe('path');
    expect(project.objects[0].width).toBeCloseTo(3, 2);
    expect(project.objects[0].x).toBeCloseTo(4.5, 2);
    expect(project.objects[0].y).toBeCloseTo(4.5, 2);
  });
});
