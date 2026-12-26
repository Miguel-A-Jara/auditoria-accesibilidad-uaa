# 0046. T4-03, T4-04, T4-05 y T5-02 esperan a que el índice del curso esté completo

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** cierre de T-08. El autor aprobó la espera después de que una ejecución se detuviera en T4-05, y la revisión del pull request 14 agregó los enlaces que cambian después. Completa el [ADR 0039](0039-sin-indicadores-de-carga.md).

## Contexto

La ejecución `2026-12-26T17-34-05-036Z` se detuvo en T4-05: la verificación encontró el identificador del curso en `pagina.html` y descartó el paso.

Las páginas del curso tienen un índice lateral que llega después que el resto y lleva ese identificador en más de cuarenta enlaces. T5-02 también lo tiene. Los cuatro pasos esperaban solo su contenido principal. En T4-03, `pagina.html` guardó el índice cargado en `2026-12-26T15-47-45-434Z` y su relleno en `2026-12-26T17-11-22-103Z` y `2026-12-26T17-34-05-036Z`.

La causa más probable es que en T4-05 el índice llegó entre el enmascarado y el guardado. No se pudo confirmar, porque la página se descarta.

El índice cambia una vez más después de reemplazar el relleno. En el código público de Moodle 4.4 y 4.5, cada actividad sin dirección propia o sin acceso empieza con el enlace `#module-N`. Si esa ancla no está en la página, `cm.js` lo reemplaza por la dirección del curso, con su identificador. Las páginas guardadas coinciden: los 23 enlaces de ese tipo quedan como `#module-N` en T4-03, donde están todas las anclas, y con la dirección completa en T4-04, T4-05 y T5-02. Esta segunda carrera no se vio en el portal.

## Decisión

- Los cuatro pasos exigen en `esperar.selector` que `#courseindex` no contenga `[data-region="loading-placeholder-content"]`.
- T4-04, T4-05 y T5-02 exigen también que no quede ningún `#courseindex a[data-anchor="true"][href^="#"]`. T4-03 no: ahí esos enlaces no cambian y la condición nunca se cumpliría.

No se agrega ninguna espera fija.

## Consecuencias

- `pagina.html` de T4-03 guarda siempre el índice cargado, igual que la página que audita axe-core.
- Si el índice no llega a cargar o a completar sus enlaces, el paso falla por tiempo.
- Si una página no tiene el índice, la condición no espera nada.
- Otro contenido que llegue tarde puede causar el mismo error. La verificación sigue deteniendo la ejecución en ese caso.
