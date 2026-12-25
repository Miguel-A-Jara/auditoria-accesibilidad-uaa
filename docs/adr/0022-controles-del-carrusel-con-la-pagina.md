# 0022. Los controles del carrusel se auditan una sola vez, con la página

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** decisión del autor al revisar T-05. Reemplaza una parte de los ADR 0016 y 0017.

## Contexto

El ADR 0016 limitaba axe-core a la zona completa del carrusel en cada diapositiva, y el ADR 0017 excluía esa zona de la página. Los controles del carrusel están en la zona pero no en las diapositivas. Un control con un defecto producía una violación por diapositiva, seis en la portada, y ninguna en la página.

El caso no llegó a darse en los datos: en la ejecución `2026-12-25T22-33-47-508Z`, C1 a C6 no tienen violaciones. Es un error del método de conteo, y aparecería en cuanto un carrusel tuviera un control defectuoso.

## Decisión

- Cada diapositiva se audita con axe-core limitado a la diapositiva misma. El campo `zona` de su `ComponenteCapturado` es el selector de la diapositiva.
- `auditarEstado` recibe los componentes declarados y excluye solo las diapositivas y los afiches.
- Los elementos los busca siempre Playwright, tanto para auditarlos como para excluirlos. A axe-core se le entrega un selector único por elemento, calculado a partir de su posición. Así, un selector que Playwright acepta y CSS no, como `:visible` o `xpath=`, no deja de excluirse sin aviso.
- El selector cruza el shadow DOM: un tramo por cada raíz, separados por ` >>> ` en `zona`.
- Las posiciones se calculan otra vez al terminar de auditar la página. Si cambiaron, la ejecución termina con error, porque no se puede asegurar qué se excluyó.
- Lo demás del carrusel, como sus controles y contenedores, se audita con la página. Sus violaciones no llevan `componente`.

El resto de los ADR 0016 y 0017 sigue vigente: el recorrido, los identificadores, las capturas y la auditoría de los afiches.

## Consecuencias

- Una violación en un control del carrusel se cuenta una vez. T-11 ya no tiene que descontar repeticiones por este motivo.
- El total del estado sigue siendo la suma de la página y sus componentes, sin violaciones contadas dos veces.
- El esquema no cambia, pero sí el significado de `zona` en los carruseles: en las ejecuciones anteriores es el carrusel completo. Las salidas crudas de C1 a C6 anteriores y posteriores a este cambio no cubren lo mismo.
