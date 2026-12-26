# 0019. El clic busca por rol y nombre exacto y respeta una lista de controles prohibidos

- **Estado:** aceptada. El [ADR 0025](0025-tres-formas-de-senalar-un-control.md) agrega otras formas de señalar un control y el [ADR 0027](0027-prohibidos-sobre-el-elemento-real.md) reemplaza cómo se declaran y se comprueban los prohibidos
- **Fecha:** 2026-12-25
- **Origen:** decisión 4 del autor para T-05. Complementa el ADR 0010.

## Contexto

La herramienta no debe enviar formularios, inscribir ni pagar. T-01 encontró dos riesgos. En T8, «+ Agregar» solo muestra un detalle, pero «Agregar matrícula» modifica datos: buscar por una parte del nombre los confunde. En T10, «Confirmar» aparece donde antes estaba «Siguiente»: un clic repetido enviaría la solicitud.

La definición describía el clic con un selector, que no dice qué control se acciona ni avisa si pasa a apuntar a otro.

## Decisión

- La acción `clic` declara `rol` y `nombre`, el nombre accesible exacto. Reemplaza a `selector`.
- Cada paso puede declarar en `controlesProhibidos` los nombres exactos que no se accionan, tomados de T-01. La comparación ignora mayúsculas y espacios de más.
- `validarFlujo` rechaza el flujo, antes de abrir el navegador, si un clic o el avance de un carrusel usa un control prohibido. Para un clic cuenta también la lista del paso anterior, porque ocurre en esa pantalla. `ejecutarPaso` y `recorrerCarrusel` lo vuelven a comprobar con la lista de su paso.
- El clic se hace una sola vez. Si falla o si el estado esperado no aparece, la ejecución termina con error.
- Si el nombre coincide con más de un control visible, la herramienta no elige: termina con error.

## Consecuencias

- Si el sitio cambia el nombre de un control, el paso falla en lugar de accionar otro.
- Playwright espera a que el control se pueda accionar antes del único clic. Esa espera no es un reintento.
- La lista protege de un error al declarar el flujo. No impide que un control permitido tenga efectos: eso depende del relevamiento de T-01.
- Después de un clic no se comprueba el código HTTP, como sí se hace al navegar (ADR 0005). Una página de error se detecta porque no aparece el selector esperado.
- El tipo admite los roles `button` y `link`, los que usan T1 y T2.
