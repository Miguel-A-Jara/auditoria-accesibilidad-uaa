# 0001. Auditar con el Chromium completo de Playwright

- **Estado:** aceptada. El [ADR 0014](0014-ubicacion-del-navegador.md) reemplaza la forma de fijar la ubicación del navegador
- **Fecha:** 2026-12-25
- **Origen:** comentario sobre el lanzamiento del navegador en `auditar` (`src/cli.ts`).

## Contexto

Playwright puede lanzar un Chromium reducido (*headless shell*) o el Chromium completo. El script `instalar-navegador` instala Chromium con `--no-shell`, así que solo queda disponible el navegador completo. La versión del navegador forma parte de los datos de cada ejecución (`versiones.navegador`).

## Decisión

El navegador se lanza con `channel: 'chromium'`, que usa el Chromium completo que instala Playwright. Los scripts fijan `PLAYWRIGHT_BROWSERS_PATH=0`, que instala el navegador dentro de `node_modules`. Así, su versión queda atada a la versión de Playwright fijada en `package.json`.

## Consecuencias

- Para una versión de Playwright dada, la auditoría usa siempre el mismo navegador.
- Cambiar el canal o la ubicación de instalación cambia el navegador auditado. Eso afecta la comparación con ejecuciones anteriores y debe quedar registrado.
- Es coherente con la definición (sección 1): no se audita con otros navegadores.
