import { defineConfig } from 'vite-plus';

export default defineConfig({
  fmt: {
    singleQuote: true,
    ignorePatterns: ['docs/**', 'resultados/**', 'sesiones/**'],
  },
  lint: {
    ignorePatterns: ['resultados/**', 'sesiones/**'],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  staged: {
    '*': 'secretlint --no-glob --no-gitignore',
  },
  test: {
    include: ['pruebas/**/*.test.ts'],
  },
});
