import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import App from './App';
import { useShearStore } from './store/useShearStore';

describe('App Component', () => {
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

  it('renders Shear Studio header and branding', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    expect(container.textContent).toContain('Shear Studio');
    expect(container.textContent).toContain('v0.1.0');
    expect(container.textContent).toContain('Test Project');
  });

  it('renders mat presets and allows switching presets', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const presetButtons = Array.from(container.querySelectorAll('button'));
    const btn12x24 = presetButtons.find((b) => b.textContent?.includes('12x24'));
    expect(btn12x24).toBeDefined();

    await act(async () => {
      btn12x24?.click();
    });
    expect(useShearStore.getState().project.matPreset).toBe('12x24');
  });

  it('toggles theme between dark and light and syncs documentElement', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const toggleBtn = container.querySelector(
      'button[aria-label="Toggle Theme"]',
    ) as HTMLButtonElement;
    expect(useShearStore.getState().theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await act(async () => {
      toggleBtn?.click();
    });
    expect(useShearStore.getState().theme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    await act(async () => {
      toggleBtn?.click();
    });
    expect(useShearStore.getState().theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('applies viewport zoom and pan transform and resets view', async () => {
    useShearStore.setState((state) => ({
      viewport: {
        ...state.viewport,
        zoom: 1,
        panX: 24,
        panY: -12,
      },
    }));

    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });

    const matWrapper = container.querySelector(
      '[data-testid="mat-wrapper"]',
    ) as HTMLElement;
    const zoomInBtn = container.querySelector(
      'button[aria-label="Zoom In"]',
    ) as HTMLButtonElement;
    const zoomOutBtn = container.querySelector(
      'button[aria-label="Zoom Out"]',
    ) as HTMLButtonElement;
    const resetBtn = container.querySelector(
      'button[aria-label="Reset View"]',
    ) as HTMLButtonElement;

    expect(matWrapper.style.transform).toBe('translate(24px, -12px) scale(1)');

    await act(async () => {
      zoomInBtn.click();
    });
    expect(useShearStore.getState().viewport.zoom).toBe(1.1);
    expect(matWrapper.style.transform).toBe('translate(24px, -12px) scale(1.1)');

    await act(async () => {
      zoomOutBtn.click();
    });
    expect(useShearStore.getState().viewport.zoom).toBe(1);
    expect(matWrapper.style.transform).toBe('translate(24px, -12px) scale(1)');

    await act(async () => {
      resetBtn.click();
    });
    const resetViewport = useShearStore.getState().viewport;
    expect(resetViewport.zoom).toBe(1);
    expect(resetViewport.panX).toBe(0);
    expect(resetViewport.panY).toBe(0);
    expect(matWrapper.style.transform).toBe('translate(0px, 0px) scale(1)');
  });

  it('clamps viewport zoom at bounds and disables boundary buttons', async () => {
    useShearStore.setState((state) => ({
      viewport: { ...state.viewport, zoom: 0.25 },
    }));

    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });

    const zoomOutBtn = container.querySelector(
      'button[aria-label="Zoom Out"]',
    ) as HTMLButtonElement;
    const zoomInBtn = container.querySelector(
      'button[aria-label="Zoom In"]',
    ) as HTMLButtonElement;

    expect(zoomOutBtn.disabled).toBe(true);
    expect(zoomInBtn.disabled).toBe(false);

    await act(async () => {
      zoomOutBtn.click();
    });
    expect(useShearStore.getState().viewport.zoom).toBe(0.25);

    await act(async () => {
      useShearStore.setState((state) => ({
        viewport: { ...state.viewport, zoom: 4 },
      }));
    });
    expect(zoomInBtn.disabled).toBe(true);
    expect(zoomOutBtn.disabled).toBe(false);

    await act(async () => {
      zoomInBtn.click();
    });
    expect(useShearStore.getState().viewport.zoom).toBe(4);
  });

  it('converts displayed mat dimensions when toggling between inches and millimeters', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });

    const findButton = (label: string) =>
      Array.from(container.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === label,
      );
    const matDimensions = container.querySelector(
      '[data-testid="mat-dimensions"]',
    );
    const statusDimensions = container.querySelector(
      '[data-testid="status-dimensions"]',
    );

    expect(matDimensions?.textContent).toBe('12 in × 12 in');
    expect(statusDimensions?.textContent).toBe('Dimensions: 12 in × 12 in');

    await act(async () => {
      findButton('MM')?.click();
    });
    expect(matDimensions?.textContent).toBe('304.8 mm × 304.8 mm');
    expect(statusDimensions?.textContent).toBe('Dimensions: 304.8 mm × 304.8 mm');

    await act(async () => {
      findButton('12x24')?.click();
    });
    expect(matDimensions?.textContent).toBe('304.8 mm × 609.6 mm');
    expect(statusDimensions?.textContent).toBe('Dimensions: 304.8 mm × 609.6 mm');

    await act(async () => {
      findButton('IN')?.click();
    });
    expect(matDimensions?.textContent).toBe('12 in × 24 in');

    await act(async () => {
      findButton('joy-4.5x12')?.click();
    });
    expect(matDimensions?.textContent).toBe('4.5 in × 12 in');

    await act(async () => {
      findButton('MM')?.click();
    });
    expect(matDimensions?.textContent).toBe('114.3 mm × 304.8 mm');
  });

  it('can add a rectangle object via toolbar', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const addRectBtn = container.querySelector(
      'button[aria-label="Add Rectangle"]',
    ) as HTMLButtonElement;
    await act(async () => {
      addRectBtn?.click();
    });

    const state = useShearStore.getState();
    expect(state.project.objects.length).toBe(1);
    expect(state.project.objects[0].type).toBe('rect');
    expect(state.selectedIds).toContain(state.project.objects[0].id);
  });
});
