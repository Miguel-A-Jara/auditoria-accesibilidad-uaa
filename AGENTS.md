# Instrucciones para agentes

Herramienta de línea de comandos que audita la accesibilidad de los portales de la Universidad Autónoma de Asunción con Playwright y axe-core. Es el artefacto de un Trabajo de Grado: sus nombres, versiones y resultados se citan en el libro.

Antes de cambiar código, lee [docs/definicion-herramienta.md](docs/definicion-herramienta.md). Sus decisiones están cerradas: no las reabras ni edites ese archivo sin que el autor lo pida. La instalación y el uso están en el [README](README.md).

## Comandos

```bash
pnpm install
pnpm instalar-navegador   # Chromium de la versión fijada de Playwright
pnpm comprobar            # formato, estilo y tipos
pnpm exec vp check --fix  # corrige formato y estilo
pnpm probar               # pruebas de unidad
pnpm buscar-secretos      # revisa todos los archivos con secretlint
pnpm auditar --flujo T1   # visita el sitio real: ver «Portales»
pnpm probar-sesion --portal ecampus   # inicia y cierra sesión en el portal real: ver «Portales»
```

Ejecuta `pnpm comprobar` y `pnpm probar` antes de dar un cambio por terminado.

## Plan de tareas

- **Tareas y flujos son cosas distintas.** `T-01` a `T-28`, con guion y dos dígitos, son tareas de la tesis. `T1` a `T11`, sin guion, son flujos del estudiante en los portales. Si el autor escribe «T5» y el contexto no lo aclara, pregunta a cuál se refiere.
- **Estado de las tareas:** pestaña «Plan de Tareas» de la planilla de Google «Tesis - Información General». La fila N.º 5 es `T-05`. Tiene la descripción, la definición de hecho, las dependencias, si está hecha y una columna «Notas» con lo que falta.
- **Detalle de cada tarea:** «Guía de tareas para IA», un archivo local que suele estar en la carpeta que contiene este repositorio.
- Antes de empezar una tarea, lee su fila y su sección de la guía, y comprueba que sus dependencias estén hechas. Si falta alguna, avisa al autor.
- La planilla es privada: no escribas su enlace en el repositorio. Si no lo tienes o no puedes abrirla, pídeselo al autor; no supongas el estado de una tarea.
- **Copia en Google Drive:** los documentos de la tesis que están fuera del repositorio (la guía y los entregables, como «T-01 - Flujos de la muestra») tienen una copia en la carpeta privada «Tesis - Archivos de trabajo». No se actualiza sola: si cambias uno de esos archivos, avisa al autor y ofrécele volver a subirlo. El original es el archivo local. Tampoco escribas el enlace de la carpeta en el repositorio.
- No modifiques la planilla sin que el autor lo pida. Solo el autor marca una tarea como hecha.

## Portales

- Nunca hagas ni programes acciones que modifiquen datos en los portales: no inscribir, no pagar, no enviar solicitudes. Un paso con `ultimoPermitido` es el último del flujo.
- No ejecutes `pnpm auditar` contra los portales para depurar ni para probar un cambio. Usa una página local con un flujo temporal y bórralo al terminar. Contra el sitio real, solo cuando el autor lo pida.
- Mantén la pausa entre pasos. No la reduzcas para los portales.
- Contra un portal con sesión, incluido `pnpm probar-sesion`, solo cuando el autor lo autorice, por portal y por vez.
- No leas, escribas ni pidas el archivo `.env`: lo crea el autor. No pidas ni escribas credenciales. La herramienta inicia y cierra la sesión sola y no guarda ningún estado del navegador.

## Código

- TypeScript estricto que Node ejecuta sin compilar: solo sintaxis que se pueda borrar (sin `enum` ni propiedades de parámetro) e importaciones con extensión `.ts`.
- Nombres de módulos, funciones, tipos, campos y comandos en español, sin tildes ni «ñ». Comentarios, mensajes y documentación en español normal.
- Los nombres de las secciones 4, 5 y 6 de la definición son definitivos: no los cambies.
- Un módulo por responsabilidad. Los flujos son datos y van en `flujos/`; agregar uno no debe requerir cambios en `src/`.
- No inventes pasos, selectores ni direcciones de un flujo. Si faltan, pregunta.
- Una función con el error `no implementado: T-NN` pertenece a esa tarea. No la adelantes.
- La salida cruda de axe-core se guarda sin transformar.

## Dependencias y configuración

- Versiones exactas, sin `^` ni `~`. No actualices `playwright`, `@axe-core/playwright`, `axe-core`, `vite-plus` ni Node sin que el autor lo pida: son un dato de la tesis.
- La versión de Node está en `.tool-versions` y en `devEngines` de `package.json`. Las dos deben coincidir.
- No instales Vitest, Oxlint, Oxfmt ni tsdown por separado: los provee Vite+. Su configuración va solo en `vite.config.ts`.
- Vite+ cambia rápido: consulta `pnpm exec vp help` y `node_modules/vite-plus/docs` en lugar de confiar en la memoria.

## Pruebas

- Van en `pruebas/`, con el nombre `<modulo>.test.ts`, e importan de `vite-plus/test`.
- No dependen de la red ni de los portales.

## Commits

Usa [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/), con la descripción en español:

```
<tipo>(<ámbito opcional>): <descripción>
```

- **Tipos:** `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `build`, `ci`, `chore`.
- **Ámbito:** el módulo afectado (`recorrido`, `auditoria`, `cli`...) o `flujos`.
- **Descripción:** verbo en presente («agrega», «corrige»), minúscula inicial y sin punto final.
- **Cambios incompatibles:** `!` antes de los dos puntos y un pie `BREAKING CHANGE:`. Aplica, por ejemplo, a los cambios en el esquema de los datos guardados.
- **Tarea:** si el commit corresponde a una tarea del plan, indícala en el pie: `Refs: T-05`.
- Un cambio lógico por commit.

```
feat(recorrido): agrega la acción de hacer clic

Refs: T-05
```

## Secretos

Nunca incluyas secretos en un commit: contraseñas, claves de API, tokens, cookies ni sesiones de los portales. La regla vale también para pruebas, ejemplos, documentación y mensajes de commit. El repositorio es público: todo lo que se sube queda a la vista de cualquiera desde ese momento.

- Las claves se leen de variables de entorno. Sus valores van en un archivo `.env`, que git ignora. `.env.example` sí se sube: lleva los nombres de las variables, nunca un valor. En la documentación, escribe solo el nombre de la variable.
- Antes de cada commit, revisa `git diff --cached`. Agrega los archivos por su nombre y no uses `git add -f` para saltar el `.gitignore`.
- El gancho `.vite-hooks/pre-commit` rechaza el commit si secretlint detecta un secreto, si incluye archivos que no se suben o si una variable de `.env.example` tiene un valor. No lo saltes con `--no-verify` ni con `VP_GIT_HOOKS=0`, y no silencies un aviso sin que el autor lo apruebe.
- El gancho reconoce formatos conocidos (claves de API, tokens, claves privadas). No detecta una contraseña común escrita en el código: la revisión sigue siendo necesaria.
- Si encuentras un secreto, detente y avisa al autor sin reproducir su valor. Si ya se subió, no basta con borrarlo en otro commit: hay que revocarlo.

## Qué más no se sube

`resultados/` y la guía de tareas de la tesis. Tampoco datos personales, ni siquiera en pruebas o ejemplos.
