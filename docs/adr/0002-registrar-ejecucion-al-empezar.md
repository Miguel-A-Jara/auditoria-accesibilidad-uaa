# 0002. Registrar la ejecución al empezar y al terminar

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** comentario sobre la primera escritura de `ejecucion.json` en `auditar` (`src/cli.ts`).

## Contexto

Una ejecución puede fallar a mitad del flujo: un paso con error HTTP, un portal caído o un error de Playwright. Si los metadatos solo se guardaran al final, una ejecución fallida no dejaría rastro.

## Decisión

`auditar` escribe `ejecucion.json` antes de recorrer el flujo, con `finalizadaEn: null`. Al terminar, lo vuelve a escribir con la fecha de cierre.

## Consecuencias

- Una ejecución con `finalizadaEn` nulo no terminó. Los estados alcanzados antes del fallo quedan guardados.
- Por eso `finalizadaEn` admite `null` (sección 5 de la definición).
