# 0025. Un control se señala por nombre exacto, por patrón anclado o por selector y posición

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** decisión 1 del autor para T-08. Amplía el ADR 0019, que solo admitía rol y nombre exacto.

## Contexto

La segunda pasada de T-01 encontró controles que no se alcanzan por rol y nombre exacto. En la UAApp web, el nombre de «Ver Inscripciones 1» incluye una cantidad que varía, y varios botones, flechas y opciones de radio no tienen nombre accesible o lo repiten.

## Decisión

`Control` admite tres formas, y cada control usa una sola:

1. **Rol y nombre exacto.** Es la forma normal.
2. **Rol y patrón** (`patron`). Es una expresión regular que cubre el nombre completo: la herramienta la ancla al principio y al final. Distingue mayúsculas.
3. **Selector y posición** (`selector`, `posicion`, `motivo`). Solo para controles sin nombre accesible o con el nombre repetido. `posicion` empieza en 1, como los identificadores de los componentes, o es `'ultimo'`. `motivo` es obligatorio y dice por qué no sirven las otras formas.

Se agrega el rol `radio`. Otro rol se agrega solo si un paso de T-01 lo necesita.

`validarFlujo` rechaza los textos vacíos, los patrones mal escritos, las posiciones que no son `'ultimo'` ni un entero desde 1 y un control con campos de más de una forma, como `posicion` junto a `nombre`.

## Consecuencias

- Los flujos T1 y T2 no cambian: usan la primera forma.
- Con nombre o patrón, si coincide más de un control, la ejecución termina con error. Con posición no hay ambigüedad que detectar: si la página cambia de orden, la herramienta acciona otro elemento. Lo que lo limita es la comprobación de prohibidos ([ADR 0027](0027-prohibidos-sobre-el-elemento-real.md)).
- La posición cuenta todos los elementos del documento que coinciden, también los ocultos. En la UAApp web, que conserva ocultas las pantallas anteriores, el selector debe empezar por la etiqueta de su página.
