import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import App from './App';
import { clearShearHistory, createEmptyProject, useShearStore } from './store/useShearStore';

describe('App Component', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    useShearStore.setState({
      project: createEmptyProject('Test Project', '12x12', 'in'),
      selectedIds: [],
      theme: 'dark',
      isBusy: false,
      busyMessage: null,
    });
    clearShearHistory();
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
    const btn12x24 = container.querySelector(
      'button[data-preset="12x24"]',
    ) as HTMLButtonElement;
    expect(btn12x24).toBeDefined();

    await act(async () => {
      btn12x24?.click();
    });
    expect(useShearStore.getState().project.matPreset).toBe('12x24');
  });

  it('toggles theme between dark and light', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const toggleBtn = container.querySelector(
      'button[aria-label="Toggle theme"]',
    ) as HTMLButtonElement;
    expect(useShearStore.getState().theme).toBe('dark');

    await act(async () => {
      toggleBtn?.click();
    });
    expect(useShearStore.getState().theme).toBe('light');

    await act(async () => {
      toggleBtn?.click();
    });
    expect(useShearStore.getState().theme).toBe('dark');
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

  it('renders objects as SVG paths and shows the inspector', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    await act(async () => {
      (
        container.querySelector(
          'button[aria-label="Add Rectangle"]',
        ) as HTMLButtonElement
      )?.click();
    });

    expect(container.querySelectorAll('g[data-object-id]').length).toBe(1);
    const name = container.querySelector(
      'input[aria-label="Object name"]',
    ) as HTMLInputElement;
    expect(name.value).toBe('Rectangle 1');
    const x = container.querySelector(
      'input[aria-label="X position"]',
    ) as HTMLInputElement;
    expect(x.value).toBe('1');
  });
});