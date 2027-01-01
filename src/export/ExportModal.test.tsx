import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ExportModal } from './ExportModal';
import { useShearStore } from '../store/useShearStore';
import { createShapeObject } from '../geometry';

describe('ExportModal Component', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    useShearStore.setState({
      project: {
        id: 'exp-test',
        schemaVersion: '1.0.0',
        name: 'Export Test Project',
        matPreset: '12x12',
        unit: 'in',
        objects: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      selectedIds: [],
      theme: 'dark',
    });
    useShearStore.getState().addObject({
      ...createShapeObject('rect', 0, '12x12'),
      id: 'rect-1',
      name: 'Cut Square',
      x: 1,
      y: 1,
      width: 2,
      height: 2,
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

  it('renders modal header, tabs, and SVG export preview', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<ExportModal isOpen onClose={() => {}} />);
    });

    expect(container.textContent).toContain('Export Cut File');
    expect(container.textContent).toContain('SVG Cut Path (1:1)');
    expect(container.textContent).toContain('GRBL G-code (.gcode)');

    // SVG preview shows generated markup
    const pre = container.querySelector('pre');
    expect(pre?.textContent).toContain('<svg');
    expect(pre?.textContent).toContain('xmlns="http://www.w3.org/2000/svg"');
  });

  it('switches to G-code export tab and displays G-code controls', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<ExportModal isOpen onClose={() => {}} />);
    });

    const gcodeTab = Array.from(container.querySelectorAll('button[role="tab"]')).find(
      (b) => b.textContent?.includes('G-code'),
    ) as HTMLButtonElement;
    expect(gcodeTab).toBeDefined();

    await act(async () => {
      gcodeTab.click();
    });

    expect(container.textContent).toContain('Feed Rate (mm/min)');
    expect(container.textContent).toContain('Travel Rate (mm/min)');
    expect(container.textContent).toContain('Pen / Blade Down Command');

    const pre = container.querySelector('pre');
    expect(pre?.textContent).toContain('G21'); // mm mode
    expect(pre?.textContent).toContain('G90'); // absolute
  });

  it('toggles weeding box option for SVG export', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<ExportModal isOpen onClose={() => {}} />);
    });

    const weedingCheckbox = Array.from(
      container.querySelectorAll('input[type="checkbox"]'),
    ).find((input) => {
      const label = input.closest('label');
      return label?.textContent?.includes('Weeding Box');
    }) as HTMLInputElement;

    expect(weedingCheckbox).toBeDefined();
    expect(weedingCheckbox.checked).toBe(false);

    await act(async () => {
      weedingCheckbox.click();
    });

    expect(weedingCheckbox.checked).toBe(true);
    const pre = container.querySelector('pre');
    expect(pre?.textContent).toContain('id="weeding-box"');
  });
});
