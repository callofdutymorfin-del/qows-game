import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import config from './tsconfig.check.json' with { type: 'json' };

export default defineConfig({
  resolve: {
    alias: Object.fromEntries(
      Object.entries(config.compilerOptions.paths).map(([name, [path]]) => [
        name,
        fileURLToPath(new URL(path!, import.meta.url)),
      ]),
    ),
  },
  test: { environment: 'node' },
});
