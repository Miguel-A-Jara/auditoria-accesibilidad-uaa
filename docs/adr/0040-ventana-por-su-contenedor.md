# 0040. La ventana de T11-03 se detecta por su contenedor

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** revisión del pull request D de T-08. Precisa el [ADR 0036](0036-cerrar-la-ventana-antes-de-la-sesion.md).

## Contexto

`cierre.ventana.visible` buscaba el total de la ventana, el mismo contenido que espera T11-03. Si la ventana se abría sin llegar a mostrarlo, la herramienta no la detectaba, no accionaba «Cancelar» y el clic en «Salir» quedaba tapado. La sesión seguía abierta.

## Decisión

La ventana se detecta con `ion-modal app-details`, sin depender de lo que muestre. T11-03 sigue esperando el total.

## Consecuencias

- Si el total no aparece, T11-03 falla igual, pero la ventana y la sesión se cierran. Se comprobó en una página local.
- Si tampoco aparece «Cancelar», la ventana no se puede cerrar y la sesión puede quedar abierta. La herramienta lo informa.
