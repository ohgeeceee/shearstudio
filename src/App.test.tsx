import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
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

  it('toggles theme between dark and light', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const toggleBtn = container.querySelector(
      'button[aria-label="Toggle Theme"]',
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
});
