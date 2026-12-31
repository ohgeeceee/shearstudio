/**
 * Vitest global setup.
 * Marks the test environment as React act()-aware and provides small
 * browser API shims jsdom does not implement (used by export/download paths).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof HTMLCanvasElement !== 'undefined') {
  // jsdom has no 2D canvas; image trace tests use synthetic RGBA data and do
  // not require a real canvas, so no implementation is provided here.
}
