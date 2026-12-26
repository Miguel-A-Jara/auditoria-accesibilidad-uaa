# 0044. T11-03 espera una fila de la tabla de cuotas

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** segunda revisión del pull request D de T-08. Completa los ADR [0037](0037-ventana-de-pagos-ya-abierta.md) y [0040](0040-ventana-por-su-contenedor.md).

## Contexto

T11-03 esperaba `.parrafo_total`. Ese elemento contiene la etiqueta fija «Total vencimientos Gs.», visible aunque el importe esté vacío, así que no prueba que la tabla haya cargado. Si las cuotas llegaran mientras corre axe-core, podrían quedar sin enmascarar.

## Decisión

El paso espera una celda entre el encabezado y el total: una cuota o el aviso «No se registran vencimientos». Es la misma parte de la tabla que enmascara la zona de T11-03.

## Consecuencias

- La espera acepta las capturas válidas de T11-03.
- Si la ventana mostrara el aviso antes de recibir la respuesta y después lo cambiara por las cuotas, la espera se cumpliría antes de tiempo. No se comprobó cuándo pide sus datos: hay que mirarlo cuando haya una cuota pendiente, junto con T11-04.
- Si no aparece ninguna fila, el paso falla, y la ventana y la sesión se cierran.
