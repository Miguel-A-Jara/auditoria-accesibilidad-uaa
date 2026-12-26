# 0026. Las acciones que no producen un estado se declaran como acciones sin auditar

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** decisión 2 del autor para T-08.

## Contexto

Para llegar a algunas pantallas hace falta más de una acción. En T10-04 hay que marcar una opción antes de pulsar «Siguiente». Marcarla no lleva a otra pantalla de la muestra. Declararla como un paso agregaría un estado que T-01 no prevé y contaría dos veces las violaciones de la misma pantalla.

## Decisión

- Cada paso es exactamente una pantalla auditada.
- `accionesSinAuditar` es una lista de acciones que se ejecutan, en orden, antes de la acción principal del paso. No producen captura ni auditoría.
- Admite los mismos tipos de acción que un paso: navegar, hacer clic y esperar.
- Después de cada una se hace la misma pausa que entre pasos, porque también pueden enviar peticiones al portal.
- `EstadoCapturado` registra en `accionesSinAuditar` las que se ejecutaron antes de esa pantalla, tal como están declaradas. La lista está vacía si no hubo ninguna. Las direcciones se guardan sin parámetros (ADR 0003).
- La consola escribe «Acción sin auditar» para unas y «Auditando» para las pantallas.

## Consecuencias

- Cambio incompatible del esquema: `accionesSinAuditar` es obligatorio en `EstadoCapturado`. Las ejecuciones guardadas antes no lo tienen.
- Los controles prohibidos valen también para estas acciones.
- La herramienta no comprueba que una acción sin auditar deje la pantalla lista. Si hace falta, se declara después una acción `esperar`.
- El Anexo B del libro lista solo las pantallas auditadas.
