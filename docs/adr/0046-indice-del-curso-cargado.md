# 0046. T4-03, T4-04 y T4-05 esperan a que cargue el índice del curso

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** cierre de T-08. El autor aprobó la espera después de que una ejecución se detuviera en T4-05. Completa el [ADR 0039](0039-sin-indicadores-de-carga.md).

## Contexto

La ejecución `2026-12-26T17-34-05-036Z` se detuvo en T4-05: la verificación encontró el identificador del curso en `pagina.html` y descartó el paso.

Las páginas del curso tienen un índice lateral que llega después que el resto y lleva ese identificador en más de cuarenta enlaces. Los tres pasos esperaban solo su contenido principal. En T4-03, `pagina.html` guardó el índice cargado en `2026-12-26T15-47-45-434Z` y su relleno en `2026-12-26T17-11-22-103Z` y `2026-12-26T17-34-05-036Z`.

La causa más probable es que en T4-05 el índice llegó entre el enmascarado y el guardado. No se pudo confirmar, porque la página se descarta.

## Decisión

Los tres pasos exigen en `esperar.selector` que `#courseindex` no contenga `[data-region="loading-placeholder-content"]`. No se agrega ninguna espera fija.

## Consecuencias

- `pagina.html` de T4-03 guarda siempre el índice cargado, igual que la página que audita axe-core.
- Si el índice no llega a cargar, el paso falla por tiempo.
- Si una página no tiene el índice, la condición no espera nada.
- Otro contenido que llegue tarde puede causar el mismo error. La verificación sigue deteniendo la ejecución en ese caso.
