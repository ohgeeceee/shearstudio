import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { StudioInspector } from './StudioInspector';
import { useShearStore } from '../store/useShearStore';
import { createShapeObject } from '../geometry';

describe('StudioInspector', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    useShearStore.setState({
      project: {
        id: 'insp-test',
        schemaVersion: '1.0.0',
        name: 'Inspector Test',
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

  it('centers selected object on the cutting mat via Align control', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<StudioInspector />);
    });

    const centerBtn = container.querySelector(
      'button[aria-label="Center on Mat"]',
    ) as HTMLButtonElement;
    await act(async () => {
      centerBtn.click();
    });

    const obj = useShearStore.getState().project.objects[0];
    expect(obj.x).toBeCloseTo(5, 2);
    expect(obj.y).toBeCloseTo(5, 2);
  });

  it('flips horizontally and vertically via scaleX / scaleY', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<StudioInspector />);
    });

    const flipH = container.querySelector(
      'button[aria-label="Flip Horizontal"]',
    ) as HTMLButtonElement;
    const flipV = container.querySelector(
      'button[aria-label="Flip Vertical"]',
    ) as HTMLButtonElement;

    await act(async () => {
      flipH.click();
      flipV.click();
    });

    const obj = useShearStore.getState().project.objects[0];
    expect(obj.scaleX).toBe(-1);
    expect(obj.scaleY).toBe(-1);
  });

  it('toggles visibility and lock from the inspector', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<StudioInspector />);
    });

    const visBtn = container.querySelector(
      'button[aria-label="Toggle active layer visibility"]',
    ) as HTMLButtonElement;
    const lockBtn = container.querySelector(
      'button[aria-label="Toggle active layer lock"]',
    ) as HTMLButtonElement;

    await act(async () => {
      visBtn.click();
      lockBtn.click();
    });

    const obj = useShearStore.getState().project.objects[0];
    expect(obj.visible).toBe(false);
    expect(obj.locked).toBe(true);
  });
});
