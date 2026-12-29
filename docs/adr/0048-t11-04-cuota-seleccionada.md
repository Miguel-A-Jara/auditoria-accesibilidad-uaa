# 0048. T11-04 selecciona la cuota, audita el detalle y deshace la selección

- **Estado:** aceptada
- **Fecha:** 2026-12-29
- **Origen:** cierre de T-08, relevamiento del 29/12/2026 con una cuota pendiente. Completa los ADR [0027](0027-prohibidos-sobre-el-elemento-real.md) y [0036](0036-cerrar-la-ventana-antes-de-la-sesion.md) y reemplaza la espera del [ADR 0044](0044-t11-03-espera-una-fila.md).

## Contexto

T11-04 es la página de pago con la cuota en «Detalles del pago». Para llegar hay que marcar la casilla de T11-03 y pulsar «Aceptar», que estaba prohibido en todo el flujo. El autor autorizó ese botón el 29/12/2026: no envía nada al servidor. «Otros pagos» abre otra ventana que también tiene un «Aceptar».

En T11-04 los dos botones de pago quedan habilitados, y un solo clic inicia el pago sin preguntar.

La zona anterior de T11-03 señalaba también la celda de la casilla, y la de T11-02, la del botón de eliminar.

## Decisión

- **T11-03** espera la casilla de una cuota. Las zonas de T11-03 y T11-04 dejan afuera las celdas que tienen un control.
- **T11-04** marca la primera casilla, como acción sin auditar, y pulsa «Aceptar». Espera a que la ventana ya no esté y aparezca el botón de eliminar. Es el último paso permitido.
- Un control prohibido por nombre admite una excepción: `{ nombre, salvo }`. `salvo` es un selector, y se compara con el elemento real justo antes del clic. «Aceptar» se exceptúa solo en el pie de la ventana que tiene la casilla de una cuota.
- Los botones de pago están prohibidos por nombre, por patrón y por selector.
- `cierre.deshacer` indica cómo dejar el portal como estaba: eliminar la fila y responder «Si». Se hace antes de cerrar la sesión, también si la ejecución falla con la cuota seleccionada. Si no se logra, la herramienta avisa y cierra la sesión igual.

## Consecuencias

- La ejecución `2026-12-29T20-29-51-764Z` recorrió los cuatro pasos, deshizo la selección y cerró la sesión. En los archivos no quedaron vencimientos, descripciones ni montos legibles.
- Se responde la duda del ADR 0044: la ventana pide las cuotas al servidor cuando se abre. La casilla aparece solo si ya llegaron.
- Sin cuotas pendientes, T11-03 agota la espera y falla. Con varias, marca la primera, pero no se comprobó qué hace el portal. Falta decidir las dos cosas.
- Un cambio en el pie de la ventana vuelve a prohibir «Aceptar» y detiene el paso.
