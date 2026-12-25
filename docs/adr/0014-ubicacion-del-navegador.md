# 0014. Fijar la ubicación del navegador en `config` de `package.json`

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** [issue #2](https://github.com/Miguel-A-Jara/auditoria-accesibilidad-uaa/issues/2), sobre `shellEmulator` y las variables en línea de los scripts.

## Contexto

El ADR 0001 decide instalar el navegador dentro de `node_modules`. Para eso, los scripts `auditar` e `instalar-navegador` escribían `PLAYWRIGHT_BROWSERS_PATH=0` en la línea del comando, cada uno por su cuenta. Esa sintaxis no funciona en la shell de Windows, y `pnpm-workspace.yaml` activaba `shellEmulator` para cubrir ese caso. Windows no está en el alcance: la definición (sección 1) fija macOS.

Playwright busca la ubicación en tres variables, en este orden: `PLAYWRIGHT_BROWSERS_PATH`, `npm_config_playwright_browsers_path` y `npm_package_config_playwright_browsers_path`. pnpm define la última en cada script a partir del campo `config` de `package.json`.

## Decisión

La ubicación se declara una sola vez, en `config.playwright_browsers_path` de `package.json`, con el valor `"0"`. Los scripts no llevan variables en línea y se quita `shellEmulator`.

El navegador sigue dentro de `node_modules`, como decide el ADR 0001. Solo cambia dónde se declara.

## Consecuencias

- `pnpm instalar-navegador` y `pnpm auditar` leen el mismo valor, sin depender de la shell.
- `auditar` e `instalar-navegador` se ejecutan solo con pnpm. `vp run` y `node --run` no definen la variable, así que Playwright usa su carpeta predeterminada, fuera de `node_modules`. Antes, con el valor en línea, los tres usaban `node_modules`. Se acepta porque los comandos documentados usan pnpm.
- Si se instala con pnpm y se audita con `vp run` o `node --run`, la auditoría no arranca, salvo que el navegador también esté en la carpeta predeterminada. Con `node src/cli.ts` directo pasa lo mismo, igual que antes.
- Si `PLAYWRIGHT_BROWSERS_PATH` está definida en el entorno, tiene prioridad sobre `package.json`. Antes, el valor en línea la reemplazaba. Hay que instalar y auditar con el mismo entorno.
- Al actualizar Playwright o pnpm hay que comprobar que sigan leyendo y definiendo esa variable.
