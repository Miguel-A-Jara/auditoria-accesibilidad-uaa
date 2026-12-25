# 0009. Una violación por nodo afectado

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** comentario sobre el tipo `Violacion` (`src/tipos.ts`).

## Contexto

axe-core agrupa los incumplimientos por regla, y una regla puede afectar a varios elementos de la página. Contar por regla oculta cuántos elementos fallan, y cambia los indicadores de conformidad y la tasa de corrección.

## Decisión

Cada `Violacion` corresponde a un nodo afectado. `auditarEstado` genera un registro por cada nodo de cada regla violada. El conteo por regla se deriva de estos registros y no se guarda aparte. La sección 5 de la definición fija esta unidad.

## Consecuencias

- Los indicadores (T-11) y la tasa de corrección (T-13) cuentan nodos. Una regla que afecta a diez elementos cuenta diez.
- Los conteos por regla y por nodo no son comparables. Hay que usar siempre la misma unidad.
