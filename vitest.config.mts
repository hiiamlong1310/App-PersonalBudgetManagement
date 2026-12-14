import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: { alias: [{ find: /^@\//, replacement: path.resolve(import.meta.dirname) + '/' }] },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
