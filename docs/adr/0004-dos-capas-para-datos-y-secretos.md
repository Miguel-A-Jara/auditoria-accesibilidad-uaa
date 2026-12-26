# 0004. Dos capas para que los datos de los portales y los secretos no entren al repositorio

- **Estado:** aceptada. El [ADR 0028](0028-sesion-por-portal-sin-guardarla.md) elimina la carpeta `sesiones/`; las dos capas siguen para lo demás. El [ADR 0029](0029-configuracion-local-validada.md) exceptúa `.env.example`
- **Fecha:** 2026-12-25
- **Origen:** comentario de `.gitignore` sobre las sesiones y los resultados, y comentario del gancho `.vite-hooks/pre-commit`.

## Contexto

`sesiones/` guarda el estado de sesión de Playwright. `resultados/` guarda datos de los portales sin anonimizar; la definición (sección 8) prevé publicarlos solo anonimizados, en T-24. Un archivo agregado con `git add -f` entra al repositorio aunque `.gitignore` lo excluya.

## Decisión

Dos capas:

1. `.gitignore` excluye `sesiones/`, `resultados/`, `.env*` y la guía de tareas de la tesis, escrita con o sin tilde.
2. El gancho `.vite-hooks/pre-commit` rechaza el commit si la lista de archivos incluye un `.env`, un archivo dentro de una carpeta `sesiones/` o `resultados/` a cualquier profundidad, o la guía de tareas (con o sin tilde). Lo hace también con `git add -f`. Después ejecuta `vp staged`, que pasa `secretlint` sobre los archivos del commit.

## Consecuencias

- Un commit no puede subir esos archivos con `git add -f` sin que el gancho lo rechace. Saltar el gancho está prohibido por AGENTS.md.
- La revisión es por nombre y ruta. Un archivo sensible con otro nombre no lo detectan ni `.gitignore` ni el gancho: nombrar bien los archivos sigue siendo responsabilidad del autor.
- El gancho reconoce formatos conocidos de secretos (claves, tokens, claves privadas). No detecta una contraseña común escrita en el código: la revisión de cada commit sigue siendo necesaria.
- El gancho revisa nombres de archivo, no contenido de `resultados/`. Si esa carpeta o la guía cambian de nombre, hay que actualizar el gancho y `.gitignore`.
