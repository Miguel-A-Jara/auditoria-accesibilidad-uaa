# 0003. No guardar los parámetros de las direcciones

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** comentario sobre `quitarParametros` (`src/cli.ts`).

## Contexto

La dirección de cada estado se guarda en `estado.json`. Los parámetros de consulta pueden identificar al alumno. La definición (sección 5) exige que la dirección guardada no los tenga.

## Decisión

`quitarParametros` guarda solo el origen y la ruta de la dirección actual del navegador. Descarta la consulta (`?...`) y el fragmento (`#...`).

## Consecuencias

- Los parámetros no llegan a los resultados.
- La medida no cubre datos personales dentro de la propia ruta (por ejemplo, `/alumnos/<número>`). Esas direcciones hay que revisarlas al declarar un flujo, antes de ejecutarlo.
- Tampoco cubre el contenido de la página. La anonimización de `pagina.html` y de la captura es responsabilidad de `anonimizarCaptura` (T-08).
