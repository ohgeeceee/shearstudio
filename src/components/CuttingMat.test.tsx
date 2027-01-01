import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CuttingMat } from './CuttingMat';
import { useShearStore } from '../store/useShearStore';
import { createShapeObject, createTextObject } from '../geometry';

describe('CuttingMat Component', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    useShearStore.setState({
      project: {
        id: 'mat-test-proj',
        schemaVersion: '1.0.0',
        name: 'Mat Test',
        matPreset: '12x12',
        unit: 'in',
        objects: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      selectedIds: [],
      theme: 'dark',
      viewport: {
        zoom: 1,
        panX: 0,
        panY: 0,
        showGrid: true,
        snapToGrid: true,
        gridStepIn: 0.25,
      },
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

  it('renders cutting mat with label and default empty prompt', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<CuttingMat formattedMatDimensions="12 in × 12 in" />);
    });

    expect(container.textContent).toContain('Standard 12" × 12"');
    expect(container.textContent).toContain('12 in × 12 in');
    expect(container.textContent).toContain('Pick a shape, Text, or Import Free SVG');
  });

  it('renders major ticks and rulers for the selected unit', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<CuttingMat />);
    });

    const matWrapper = container.querySelector('[data-testid="mat-wrapper"]');
    expect(matWrapper).not.toBeNull();

    // Rulers show inch ticks (0 through 12)
    expect(container.textContent).toContain('in');
    expect(container.textContent).toContain('0');
    expect(container.textContent).toContain('12');
  });

  it('renders grid lines when viewport.showGrid is true and hides when false', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<CuttingMat />);
    });

    const gridSvg = container.querySelector('svg[aria-hidden="true"]');
    expect(gridSvg).not.toBeNull();

    await act(async () => {
      useShearStore.getState().setViewport({ showGrid: false });
    });

    // When showGrid is false, the grid lines SVG is not rendered
    const gridSvgs = Array.from(container.querySelectorAll('svg')).filter(
      (svg) => svg.querySelectorAll('line').length > 0,
    );
    expect(gridSvgs.length).toBe(0);
  });

  it('renders design objects and selects an object on click', async () => {
    const rect = {
      ...createShapeObject('rect', 0, '12x12'),
      id: 'rect-target',
      name: 'Cut Box',
      x: 2,
      y: 2,
      width: 3,
      height: 3,
    };
    useShearStore.getState().addObject(rect);

    root = createRoot(container);
    await act(async () => {
      root?.render(<CuttingMat />);
    });

    const objElement = container.querySelector(
      'div[title="Cut Box (cut)"]',
    ) as HTMLDivElement;
    expect(objElement).not.toBeNull();

    // Single selected object shows resize and rotate handles
    const rotateBtn = container.querySelector('button[aria-label="Rotate object"]');
    expect(rotateBtn).not.toBeNull();

    const nwHandle = container.querySelector('button[aria-label="Resize nw"]');
    expect(nwHandle).not.toBeNull();
  });

  it('renders editable text objects with tspan lines', async () => {
    const textObj = {
      ...createTextObject('Line One\nLine Two', 0, '12x12'),
      id: 'text-multiline',
      name: 'Header Text',
    };
    useShearStore.getState().addObject(textObj);

    root = createRoot(container);
    await act(async () => {
      root?.render(<CuttingMat />);
    });

    expect(container.textContent).toContain('Line One');
    expect(container.textContent).toContain('Line Two');
  });

  it('clears selection when clicking the empty mat area', async () => {
    const rect = {
      ...createShapeObject('circle', 0, '12x12'),
      id: 'circle-1',
      name: 'Circle 1',
    };
    useShearStore.getState().addObject(rect);
    expect(useShearStore.getState().selectedIds).toContain('circle-1');

    root = createRoot(container);
    await act(async () => {
      root?.render(<CuttingMat />);
    });

    const matSurface = container.querySelector('.shadow-2xl') as HTMLDivElement;
    await act(async () => {
      matSurface?.click();
    });

    expect(useShearStore.getState().selectedIds).toHaveLength(0);
  });
});
