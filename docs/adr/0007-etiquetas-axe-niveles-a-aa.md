# 0007. Auditar los niveles A y AA de las Pautas 2.0, 2.1 y 2.2

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** comentario sobre `ETIQUETAS_AXE` (`src/auditoria.ts`).

## Contexto

axe-core etiqueta cada regla con la versión de las Pautas en que se definió su criterio: `wcag2a` y `wcag2aa` para 2.0, `wcag21a` y `wcag21aa` para 2.1, y `wcag22aa` para 2.2. Filtrar solo por `wcag22aa` dejaría fuera las reglas de 2.0 y 2.1.

## Decisión

La auditoría usa las etiquetas `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` y `wcag22aa`, que cubren los niveles A y AA de las tres versiones. El nivel de cada violación sale de dos listas: `ETIQUETAS_NIVEL_A` (`wcag2a`, `wcag21a`) y `ETIQUETAS_NIVEL_AA` (`wcag2aa`, `wcag21aa`, `wcag22aa`). Las etiquetas se verificaron contra axe-core 4.14.1.

## Consecuencias

- Quedan fuera el nivel AAA y las reglas de axe-core sin etiqueta de Pauta.
- Al actualizar axe-core hay que volver a verificar las etiquetas. La sección 7 de la definición pide confirmarlas contra la versión instalada.
