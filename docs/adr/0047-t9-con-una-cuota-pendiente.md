# 0047. T9-01 y T9-02 esperan y enmascaran la cuota pendiente

- **Estado:** aceptada
- **Fecha:** 2026-12-29
- **Origen:** cierre de T-08, relevamiento del 29/12/2026 con una cuota pendiente. Completa el [ADR 0039](0039-sin-indicadores-de-carga.md) y reemplaza la parte de T9-02 del [ADR 0042](0042-estructura-vacia-conocida.md).

## Contexto

T9-02 se había relevado vacía, y con una cuota la ejecución se detenía. T9-01 tiene una segunda tabla, «Vencimientos», que también estaba vacía. En las dos pantallas las filas llegan por partes, mientras `ion-loading` sigue en el documento.

Si la sesión venció, T9-01 no pasa al inicio de sesión: `ion-loading` no se quita nunca. `/uaapp/home` sí pasa.

## Decisión

- **T9-01** espera una celda de la tabla «Vencimientos», y **T9-02**, una celda debajo del encabezado. En las dos, `ion-loading` ya no tiene que estar.
- **T9-02** tiene una zona para las celdas de la cuota y deja de declararse en `pantallasSinDatos`. T8-05 sigue ahí.
- **T9-01** no cambia de zona: la de movimientos ya señala las celdas de la cuota, porque usan las mismas clases.
- El límite de la espera es el de Playwright, 30 segundos. Si un paso lo agota, `caducada.comprobarEn` indica qué dirección abrir para saber si la sesión sigue abierta. Si el portal muestra el inicio de sesión, el error dice que la sesión caducó. Si no, se informa la espera agotada.

## Consecuencias

- En la ejecución `2026-12-29T20-29-51-762Z`, a 1366 × 768 píxeles, las zonas señalaron 251 celdas en T9-01 y 3 en T9-02, igual que el relevamiento.
- Sin cuotas pendientes, los dos pasos agotan la espera y fallan. Falta decidir qué hacer en ese caso.
- La sesión vencida se comprobó en una página local, no en el portal.
- La imagen de T9-01 no muestra la tabla «Vencimientos», porque la pantalla se desplaza por dentro. Está en `pagina.html` y en `axe-crudo.json`.
