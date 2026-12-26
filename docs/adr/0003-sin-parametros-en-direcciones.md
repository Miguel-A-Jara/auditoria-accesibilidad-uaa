# 0003. No guardar parámetros en el campo `direccion` de `estado.json`

- **Estado:** aceptada. El [ADR 0024](0024-anonimizar-en-el-navegador.md) decide cómo anonimizar `axe-crudo.json` y el [ADR 0030](0030-zonas-y-valores-de-la-sesion.md), su dirección completa
- **Fecha:** 2026-12-25
- **Origen:** comentario sobre `quitarParametros` (`src/cli.ts`).

## Contexto

La dirección de cada estado se guarda en el campo `direccion` de `estado.json`. Los parámetros de consulta pueden identificar al alumno, y la definición (sección 5) exige que la dirección guardada no los tenga.

Pero `axe-crudo.json` se guarda sin transformar, como exige AGENTS.md, y axe-core registra en él la dirección completa de la página, con consulta y fragmento. Esta decisión no cambia ese archivo.

## Decisión

`quitarParametros` guarda en `direccion` solo el origen y la ruta de la dirección actual del navegador. Descarta la consulta (`?...`) y el fragmento (`#...`).

## Consecuencias

- El campo `direccion` de `estado.json` no tiene parámetros. El resto de `estado.json`, como `violaciones[].fragmentoHtml`, puede tenerlos.
- `axe-crudo.json` conserva la dirección completa, con sus parámetros. `pagina.html`, la captura y los fragmentos de HTML también pueden tenerlos si la página los muestra.
- Esta medida no basta para publicar resultados. Los resultados se publican en T-24, anonimizados. La definición asigna a `anonimizarCaptura` (T-08) el HTML y la captura, pero no dice cómo tratar `axe-crudo.json`. Como AGENTS.md exige guardar esa salida sin transformar, la solución no puede ser reescribirla. **Queda pendiente una decisión del autor sobre cómo anonimizar `axe-crudo.json` antes de T-24.**
- La medida no cubre datos personales dentro de la propia ruta (por ejemplo, `/alumnos/<número>`). Esas direcciones hay que revisarlas al declarar un flujo.
