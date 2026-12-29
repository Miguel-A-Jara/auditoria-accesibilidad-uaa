# 0051. Con varias cuotas, T11-04 selecciona la primera y falla si queda más de una

- **Estado:** aceptada
- **Fecha:** 2026-12-29
- **Origen:** cierre de T-08. El autor aprobó la propuesta. Completa los ADR [0048](0048-t11-04-cuota-seleccionada.md) y [0050](0050-pasos-sin-datos.md).

## Contexto

El relevamiento se hizo con una sola cuota. Según los nombres de las funciones del portal, marcar una cuota marca también las anteriores, y una fila del detalle no se puede quitar si no es la última ingresada. Nada de eso se vio en la práctica.

## Decisión

- T11-04 marca solo la primera casilla de la lista.
- `esperar.unico` hace fallar el paso si el selector coincide con más de un elemento visible. T11-04 lo declara para la fila del detalle, así que con dos cuotas seleccionadas no se guarda.
- Para deshacer, la herramienta quita las filas de la última a la primera, y responde «Si» en cada una, antes de cerrar la sesión.

## Consecuencias

- El estado auditado siempre tiene una cuota, y las ejecuciones se pueden comparar.
- Si el portal ordenara las cuotas de la más nueva a la más vieja, marcar la primera podría seleccionar varias. El paso fallaría, sin guardar nada.
- Se supone que la última fila de la tabla es la última ingresada. Si no se puede quitar, la herramienta avisa y cierra la sesión igual.
- Con varias cuotas, solo se comprobó en páginas locales.
