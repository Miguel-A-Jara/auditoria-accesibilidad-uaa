import { defineConfig } from 'vite-plus';

export default defineConfig({
  fmt: {
    singleQuote: true,
    ignorePatterns: ['docs/**', 'resultados/**'],
  },
  lint: {
    ignorePatterns: ['resultados/**'],
    jsPlugins: ['./lint/prohibir-comentarios.ts'],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    rules: {
      'proyecto/prohibir-comentarios': ['error', { lineaBase: {} }],
    },
  },
  staged: {
    '*': 'secretlint --no-glob --no-gitignore',
  },
  test: {
    include: ['pruebas/**/*.test.ts'],
  },
});
