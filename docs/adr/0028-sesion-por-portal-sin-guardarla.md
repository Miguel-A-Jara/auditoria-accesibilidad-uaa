# 0028. La herramienta inicia y cierra la sesión de cada portal, una vez por ejecución y sin guardarla

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** decisión 4 del autor para T-08. Reemplaza de la guía el inicio de sesión manual, y del ADR 0004 la carpeta `sesiones/`.

## Contexto

Los flujos T4, T5 y T7 a T11 necesitan una sesión. La guía proponía que el autor la iniciara a mano y que la herramienta guardara el estado del navegador. Ese estado incluye `localStorage`, donde un portal puede guardar datos de la cuenta. Además, la sesión del portal de pagos no sobrevive a una recarga, así que guardarla no serviría ahí.

## Decisión

**Declaración.** Cada portal declara su sesión como dato, en su archivo de `flujos/`: el formulario, la señal de sesión perdida, el control de cierre y los controles prohibidos en todo el portal. Los datos salen de la sección 6 de T-01.

**Orden.** Los flujos elegidos se agrupan por portal, y cada portal corre en un contexto de navegador nuevo. El orden es fijo, sin importar cómo se pidan: primero los flujos públicos, después el que inicia sesión y al final los demás, por código. `Ejecucion.flujos` lo registra. Así, las pantallas públicas se auditan antes de escribir credenciales.

**Inicio.** `iniciarSesion` es la acción principal de un paso, y su estado es la pantalla a la que lleva el portal. Si se pide un flujo con sesión sin el que la inicia, la herramienta entra antes, sin auditar esa pantalla. Hay un solo inicio por portal y no se reintenta. Antes de escribir, comprueba que el formulario siga en el sitio declarado.

**Verificaciones.** Si aparece una verificación contra robots (reCAPTCHA, hCaptcha o Turnstile) o un campo de código de un solo uso, la herramienta se detiene y avisa. Si ya está en el formulario, no escribe las credenciales.

**Sesión perdida.** Se comprueba al terminar cada paso, también si falló, y otra vez después de auditarlo. Si se perdió, el flujo falla y esa pantalla no se guarda; tampoco si se perdió mientras se la auditaba y la auditoría falló por eso. Hay dos señales:

- Una dirección. En este caso también cuenta que se vea el campo de usuario.
- Un elemento visible y otro ausente, a la vez. La usa el portal de pagos, que conserva el formulario oculto en el documento mientras hay sesión.

**Cierre.** La herramienta cierra la sesión y descarta el contexto al terminar los flujos del portal, también si algo falla. Es la única acción fuera de la muestra, y esa pantalla no se audita. Si el portal declara `cierre.direccion`, la abre siempre antes de cerrar, aunque la pantalla actual muestre el control: puede estar tapado por un diálogo, y un error de red puede haber dejado otra página. El cierre tiene cuatro resultados:

- **Cerrada:** se accionó el control y se llegó a la pantalla que lo prueba.
- **Perdida:** el portal ya había cerrado la sesión. Se informa y no es un error, porque los estados ya se auditaron.
- **Dudosa:** se enviaron las credenciales, no se llegó a entrar y no se puede saber si el portal abrió la sesión. Pasa si nunca respondió al envío, o si el formulario sigue a la vista y no hay `cierre.direccion`. Se avisa para revisarla a mano.
- **Sin sesión:** no se inició, o el portal respondió y no la abrió.

**Portal que no responde.** Con una navegación pendiente, Playwright espera sin límite cualquier consulta a la página, aunque el clic que la inició ya haya agotado su tiempo. Se comprobó con la versión 1.66.1. Por eso las consultas de sesión y la que sigue a cada clic tienen un límite. Si la página no responde al comprobar la sesión después de un paso, el flujo falla: no se supone que sigue abierta.

**Prohibidos.** Los del portal se suman a los de cada uno de sus flujos. El inicio de sesión respeta los vigentes en su paso. El cierre respeta los de todos los flujos recorridos, salvo el que declara lo mismo que su propio control: en el portal de pagos, «Salir» está prohibido durante el recorrido y sirve solo para cerrar. Si el control se señala por selector, puede declarar en `cierre.texto` el texto que debe mostrar. Así se exceptúa también un prohibido por ese nombre, y la herramienta no acciona el control si muestra otro. Los demás prohibidos por nombre, como un botón de pago, siguen vigentes.

**Un solo elemento.** Si el control de envío o de cierre se señala por selector, el selector tiene que coincidir con un solo elemento. Si no, falla, aunque la posición sea 1.

**Prueba.** `pnpm probar-sesion --portal <portal>` inicia y cierra la sesión sin auditar ni guardar nada. Si no llega a accionar el control de cierre, termina con error.

## Consecuencias

- No existe la carpeta `sesiones/`, ni en la definición, ni en `.gitignore`, ni en el gancho.
- Un fallo detiene toda la ejecución, no solo el portal. `finalizadaEn` queda nulo (ADR 0002).
- `EstadoCapturado.requiereSesion` indica si la sesión estaba abierta en esa pantalla, no si el flujo la requiere.
- Un paso no puede prohibir el control que envía el formulario si el paso siguiente inicia sesión: los prohibidos del paso anterior rigen en el siguiente (ADR 0027). La herramienta lo rechaza antes de abrir el navegador.
- Si no se puede cerrar la sesión, avisa para que el autor la cierre a mano. Si no había otro error, la ejecución termina con ese.
- Interrumpir la herramienta con Ctrl+C no cierra la sesión en el portal; solo se descarta el navegador.
- La UAApp web muestra el inicio un instante antes de volver al formulario. Sus pasos tienen que declarar una espera adicional para no dar por buena esa pantalla.
- El 26/12/2026 el autor ejecutó `probar-sesion` en los tres portales, con la ventana de 1366 píxeles de la herramienta: en los tres se inició y se cerró la sesión. Antes hubo que señalar por selector la contraseña de la UAApp web, porque dos elementos tienen ese texto de ejemplo.
- La señal de sesión perdida no se probó con la herramienta en ningún portal real, solo con páginas locales. La del portal de pagos se vio al recargar, no por tiempo.
