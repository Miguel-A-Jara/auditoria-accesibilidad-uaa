# 0004. Dos capas para que los datos de los portales y los secretos no entren al repositorio

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** comentario de `.gitignore` sobre las sesiones y los resultados, y comentario del gancho `.vite-hooks/pre-commit`.

## Contexto

`sesiones/` guarda el estado de sesión de Playwright. `resultados/` guarda datos de los portales sin anonimizar; la definición (sección 8) prevé publicarlos solo anonimizados, en T-24. Un archivo agregado con `git add -f` entra al repositorio aunque `.gitignore` lo excluya.

## Decisión

Dos capas:

1. `.gitignore` excluye `sesiones/`, `resultados/`, `.env*` y la guía de tareas de la tesis.
2. El gancho `.vite-hooks/pre-commit` rechaza el commit si incluye archivos con esos nombres o rutas, estén o no forzados. Después ejecuta `vp staged`, que pasa `secretlint` sobre los archivos del commit.

## Consecuencias

- Un commit no puede subir esos archivos sin saltar el gancho, algo que AGENTS.md prohíbe.
- El gancho reconoce formatos conocidos de secretos (claves, tokens, claves privadas). No detecta una contraseña común escrita en el código: la revisión de cada commit sigue siendo necesaria.
- El gancho revisa nombres de archivo, no contenido de `resultados/`. Si esa carpeta cambia de nombre, hay que actualizar el gancho.
