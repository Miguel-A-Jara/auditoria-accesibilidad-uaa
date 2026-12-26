# 0034. Un paso está listo cuando cualquier elemento que coincide es visible

- **Estado:** aceptada. Reemplaza, del [ADR 0013](0013-condicion-de-renderizado-obligatoria.md), la espera por el primer elemento que coincide
- **Fecha:** 2026-12-26
- **Origen:** pull request D de T-08. El autor aprobó el cambio después de que T7-01 fallara en el portal real.

## Contexto

`ejecutarPaso` esperaba a que fuera visible el primer elemento del documento que coincide con `esperar.selector`. El inicio de sesión esperaba a que lo fuera cualquiera de los que coinciden.

En la ejecución del 26/12/2026 (`2026-12-26T16-01-16-452Z`), la UAApp web cumplió la espera del inicio de sesión y no la de T7-01, con el mismo selector. Lo más probable es que el primer elemento estuviera en una parte oculta de la página: la aplicación conserva pantallas ocultas. No se pudo comprobar, porque el estado no llegó a guardarse. Una página local con esa forma produce el mismo error.

## Decisión

Los pasos y la acción `esperar` aceptan cualquier elemento visible que coincida, igual que el inicio de sesión.

## Consecuencias

- Un elemento oculto que coincide ya no detiene el paso.
- Un paso puede darse por listo antes que con la regla anterior, si el primer elemento tarda más que otro en mostrarse. Si un paso depende de un elemento concreto, su selector tiene que señalar solo ese.
- Los flujos ya declarados no cambian. Los pasos auditados antes de este cambio usaron la regla anterior.
