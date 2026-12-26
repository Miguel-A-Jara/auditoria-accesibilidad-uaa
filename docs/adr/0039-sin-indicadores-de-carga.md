# 0039. T4-02, T9-01, T9-02 y T10-02 esperan a que no quede ningún indicador de carga

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** revisión del pull request D de T-08, comentarios sobre T4-02, T9-01 y T10-02. Completa los ADR [0032](0032-ajustes-de-ecampus.md) y [0035](0035-pantalla-lista-en-la-uaapp-web.md).

## Contexto

Si los datos llegan mientras corre axe-core, `axe-crudo.json` puede guardarlos sin enmascarar.

- **T4-02** esperaba los elementos recientes y el calendario, no la línea de tiempo.
- **T9-01** aceptaba una celda cargada aunque otras filas siguieran con relleno: con el [ADR 0034](0034-espera-cualquier-elemento-visible.md) basta un elemento visible.
- **T10-02** esperaba el aviso de la lista vacía. Con una solicitud, el aviso podía no aparecer y toda la ejecución se detenía.

## Decisión

- **T4-02** exige que la vista activa de la línea de tiempo no muestre `[data-region="event-list-loading-placeholder"]`. En el código público de Moodle, de la versión 4.2 a la 4.5, ese relleno viene en la página y se oculta con la clase `hidden` cuando llegan las actividades o cuando no hay ninguna. Sin cursos vigentes no existe, y el paso no espera.
- **T9-01, T9-02 y T10-02** exigen que en su pantalla no quede ningún `ion-skeleton-text`.
- **T10-02** espera el botón «Agregar solicitud», que está con y sin solicitudes.

No se agrega ninguna espera fija.

## Consecuencias

- Los selectores nuevos aceptan las páginas ya guardadas de esos cuatro pasos.
- En las dos ejecuciones de eCampus la línea de tiempo decía «No hay cursos actuales» y no tenía el relleno. La condición se comprobó en una página local, no con el portal cargando actividades. Hay que mirar T4-02 cuando haya cursos vigentes.
- La versión de Moodle del portal no se conoce. Si usara otro nombre para el relleno, la condición no esperaría nada.
- «Agregar solicitud» no prueba que la lista haya llegado. Lo cubren el aviso de carga (ADR 0035), el relleno y la zona de T10-02, que se aplica antes y después de auditar.
