import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  plugins: [react()],
  // Browser tests in e2e/ are run by Playwright, not Vitest.
  test: { include: ['test/**/*.test.ts'] },
});
