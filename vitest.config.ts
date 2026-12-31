import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Test-only config. Kept separate from vite.config.ts so the build and the
// runner don't resolve competing Vite plugin typings.
export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
});