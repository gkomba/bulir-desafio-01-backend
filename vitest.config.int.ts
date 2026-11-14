import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.int-spec.ts'],
    // Os testes partilham uma base de dados real.
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
