# 0023. T1 y T2 esperan un tiempo fijo por el chat flotante y por la transición de la ventana

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** revisión de T-05. Los pasos de T1 y T2 declaraban `esperar.milisegundos` sin un registro que lo explicara.

## Contexto

El ADR 0013 admite `esperar.milisegundos` como espera adicional al selector. T1-01 a T1-03 y T2-01 a T2-05 declaran 2000 ms. T1-04 declara 1000 ms. Son dos razones distintas.

**Chat flotante (2000 ms).** Un script externo agrega el chat a cada página del sitio dentro de un `iframe`, sin relación con el evento `load` ni con el contenido que prueba `esperar.selector`. El chat aporta dos violaciones por paso: `frame-title` y `button-name`. Sin la espera, que se registren depende de qué termina primero:

- En la ejecución `2026-12-25T19-19-27-084Z`, con el mismo selector y sin espera, axe-core no encontró el `iframe` (`frame-title` figura como no aplicable). El HTML, que entonces se guardaba después de auditar, ya lo contiene: llegó durante la auditoría.
- En la exploración de T-05, el chat faltaba al terminar `load` en una de las ocho páginas (T2-01) y estaba dos segundos después.
- En las ejecuciones con la espera, las dos violaciones aparecen en los nueve pasos.

**Transición de la ventana (1000 ms).** La ventana de T1-04 usa las clases `modal fade` de Bootstrap: se abre con una transición de opacidad. El selector se cumple al empezar, porque Playwright considera visible un elemento con opacidad cero. En una página local con las duraciones por defecto de Bootstrap, auditar sin espera dio violaciones de `color-contrast` falsas en dos de tres intentos, y ninguna con 1000 ms. La duración real en el sitio no se midió.

## Decisión

Se mantienen las esperas con sus valores actuales. El tipo `Paso` no cambia.

## Consecuencias

- Sigue siendo una espera fija: no comprueba nada. Si el chat tarda más de dos segundos, sus dos violaciones se pierden sin aviso. Al comparar ejecuciones hay que verificar que el chat esté en todos los pasos.
- La espera se suma a la pausa entre pasos, no la reemplaza.
- Un paso nuevo del sitio institucional necesita la misma espera mientras no haya una condición explícita. Reemplazarla queda pendiente de una decisión del autor.
