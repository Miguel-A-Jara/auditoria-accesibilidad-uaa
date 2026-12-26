# 0036. La ventana de T11-03 se cierra antes de cerrar la sesión

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** decisión 10 para T-08: la ventana de T11-03 se cierra con «Cancelar», como acción sin auditar.

## Contexto

T11-03 es, por ahora, el último paso de T11 y deja abierta una ventana modal que tapa «Salir». El portal de pagos pierde la sesión al recargar, así que no puede declarar `cierre.direccion` para volver a una pantalla limpia.

Las `accionesSinAuditar` de un paso van antes de su acción principal, y después de T11-03 no hay otro paso. Además, la sesión tiene que cerrarse también si la ejecución se detiene con la ventana abierta, por ejemplo porque la verificación encuentra un dato personal.

## Decisión

`SesionDeclarada.cierre` admite `ventana`, con el selector que indica que está abierta y el control que la cierra. Al cerrar la sesión, si la ventana está a la vista, la herramienta acciona ese control, espera a que desaparezca y sigue con el cierre. Si no está, no hace nada.

La acción respeta los controles prohibidos y se informa en la consola como acción sin auditar.

## Consecuencias

- Los iconos de este portal suman texto al nombre del botón. En la ejecución `2026-12-26T16-14-49-762Z`, «Vencimientos de cuotas» se llamaba «add outline Vencimientos de cuotas» y el nombre exacto no lo encontró. Ese control y «Cancelar» se señalan por patrón (ADR 0025), que admite el texto del icono.
- «Aceptar» y los botones de pago están prohibidos en todo el flujo T11, también durante el cierre.
- La acción no figura en `accionesSinAuditar` de ningún estado, porque ocurre después del último.
- T11-02 no se da por listo hasta que el formulario de inicio de sesión queda oculto, para no auditar las dos pantallas juntas (ADR 0035).
