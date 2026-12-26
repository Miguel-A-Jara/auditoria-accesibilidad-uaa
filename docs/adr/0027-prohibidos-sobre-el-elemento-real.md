# 0027. Los controles prohibidos se comprueban sobre el elemento real, justo antes de cada clic

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** decisión 3 del autor para T-08. Reemplaza del ADR 0019 cómo se declaran los prohibidos y cuándo se comprueban.

## Contexto

El ADR 0019 comparaba textos: el nombre declarado en el clic con los nombres de la lista. Un control señalado por posición no declara su nombre, así que podía caer sobre un prohibido sin que nada lo advirtiera. Además, algunos controles no se pueden prohibir por un nombre exacto: el cierre de sesión de la UAApp web no tiene nombre, y los botones de avance de eCampus incluyen el nombre de cada actividad.

## Decisión

**Declaración.** Un prohibido es un nombre exacto (un texto), un patrón anclado (`{ patron }`) o un selector (`{ selector }`). Nombre y patrón ignoran mayúsculas y espacios de más. Se declara en un paso o en el flujo. Para cada paso rigen los del flujo, los del paso anterior, porque el clic ocurre en esa pantalla, y los propios.

**Comprobación.** Vale para todo clic: acción principal, acciones sin auditar y avance de un carrusel.

1. `validarFlujo` rechaza, antes de abrir el navegador, lo que ya se ve en la declaración.
2. Antes de cada clic, la herramienta espera a que el control esté visible, habilitado y quieto. Entonces fija el elemento y lo compara con los prohibidos que hay en la página.
3. El elemento se considera prohibido si es un prohibido, si está dentro de uno o si contiene uno. La comparación cruza el shadow DOM. Un clic en un icono acciona el botón que lo contiene, y un clic en un componente de Ionic acciona su botón interno.
4. Un nombre o un patrón se compara con el nombre accesible, el texto visible, `aria-label` y `title`, aunque el elemento no tenga rol. Los menús de la UAApp web y del portal de pagos no exponen roles.
5. Si coincide, la ejecución termina con error y sin clic. Si no, el clic se hace sobre el elemento comprobado, sin volver a buscarlo.

Sigue vigente el resto del ADR 0019: un solo clic, sin reintentos, y error si el objetivo no es único.

## Alternativas descartadas

- **Clic de prueba de Playwright (`trial`)** para esperar antes de comprobar. En la versión 1.66.1 mueve y pulsa el ratón, y bloquea los eventos solo después de que los reciban las escuchas que la página registró antes. En las pruebas, la página recibió el clic en un control prohibido.

## Consecuencias

- La regla es conservadora. Una tarjeta que contiene un botón prohibido no se acciona, aunque el clic no fuera a caer en él. Hay que señalar un elemento más preciso.
- Si la página reemplaza el elemento después de comprobarlo, el clic falla en lugar de caer en el nuevo.
- Queda un margen: si el mismo elemento cambia de nombre entre la comprobación y el clic, no se detecta. Ese margen es de milisegundos, salvo que otro elemento tape el control: en ese caso Playwright espera a que se destape.
- La lista protege solo de lo que declara. Que esté completa depende del relevamiento de T-01.
