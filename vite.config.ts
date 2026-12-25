import { defineConfig } from 'vite-plus';

export default defineConfig({
  fmt: {
    singleQuote: true,
    // La definición es una copia fiel del documento del autor: no se reformatea.
    ignorePatterns: ['docs/**', 'resultados/**', 'sesiones/**'],
  },
  lint: {
    ignorePatterns: ['resultados/**', 'sesiones/**'],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  // Lo ejecuta el gancho .vite-hooks/pre-commit sobre los archivos del commit.
  staged: {
    '*': 'secretlint --no-glob --no-gitignore',
  },
  test: {
    include: ['pruebas/**/*.test.ts'],
  },
});
