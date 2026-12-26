# 0020. La página se guarda justo antes de auditarla y la imagen, después

- **Estado:** aceptada. El [ADR 0031](0031-verificar-cada-estado-guardado.md) reemplaza una consecuencia: si la auditoría falla, el HTML no se conserva
- **Fecha:** 2026-12-25
- **Origen:** decisión 5 del autor para T-05.

## Contexto

La herramienta auditaba primero y guardaba el HTML y la imagen después. El HTML guardado podía no ser el auditado si la página cambiaba entretanto. T-13 aplica las correcciones sobre el HTML guardado, así que tiene que corresponder a las violaciones registradas. La captura de la página completa puede alterar la página, porque el navegador cambia el tamaño de la vista para tomarla.

## Decisión

`capturarEstado` recibe la auditoría como función y fija el orden: guarda el HTML, audita y toma la imagen. `capturarComponente` hace lo mismo con cada componente. `capturadoEn` es el momento anterior a guardar el HTML.

Los componentes se procesan después de la página, porque recorrer un carrusel la modifica.

## Consecuencias

- Entre guardar y auditar solo pasa el tiempo de escribir el archivo. No es una operación única: una página que cambia sola puede diferir en ese intervalo.
- La imagen de la página puede mostrar otra diapositiva que el HTML guardado. La referencia de cada diapositiva es su componente (ADR 0016).
- Si la auditoría falla, el HTML queda guardado sin su `estado.json`.
