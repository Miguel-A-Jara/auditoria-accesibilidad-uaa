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

**Sesión perdida.** Se comprueba al terminar cada paso, también si falló, y otra vez después de auditarlo. Si se perdió, el flujo falla y esa pantalla no se guarda. Hay dos señales:

- Una dirección. En este caso también cuenta que se vea el campo de usuario.
- Un elemento visible y otro ausente, a la vez. La usa el portal de pagos, que conserva el formulario oculto en el documento mientras hay sesión.

**Cierre.** La herramienta cierra la sesión y descarta el contexto al terminar los flujos del portal, también si algo falla. Es la única acción fuera de la muestra, y esa pantalla no se audita. Si la pantalla actual no muestra el control, abre antes la que declara `cierre.direccion`. Sin eso, un error de red dejaba la sesión abierta.

**Prohibidos.** Los del portal se suman a los de cada uno de sus flujos. El inicio de sesión respeta los vigentes en su paso. El cierre respeta los de todos los flujos recorridos, salvo el que declara lo mismo que su propio control: en el portal de pagos, «Salir» está prohibido durante el recorrido y sirve solo para cerrar.

**Un solo elemento.** Si el control de envío o de cierre se señala por selector, el selector tiene que coincidir con un solo elemento. Si no, falla, aunque la posición sea 1.

**Prueba.** `pnpm probar-sesion --portal <portal>` inicia y cierra la sesión sin auditar ni guardar nada.

## Consecuencias

- No existe la carpeta `sesiones/`, ni en la definición, ni en `.gitignore`, ni en el gancho.
- Un fallo detiene toda la ejecución, no solo el portal. `finalizadaEn` queda nulo (ADR 0002).
- `EstadoCapturado.requiereSesion` indica si la sesión estaba abierta en esa pantalla, no si el flujo la requiere.
- Un paso no puede prohibir el control que envía el formulario si el paso siguiente inicia sesión: los prohibidos del paso anterior rigen en el siguiente (ADR 0027). La herramienta lo rechaza antes de abrir el navegador.
- Si no se puede cerrar la sesión, avisa para que el autor la cierre a mano. Si no había otro error, la ejecución termina con ese.
- Interrumpir la herramienta con Ctrl+C no cierra la sesión en el portal; solo se descarta el navegador.
- La UAApp web muestra el inicio un instante antes de volver al formulario. Sus pasos tienen que declarar una espera adicional para no dar por buena esa pantalla.
- Los selectores de la UAApp web y del portal de pagos se vieron con una ventana de 1863 píxeles de ancho, no con los 1366 de la herramienta. La pérdida de sesión del portal de pagos se vio al recargar, no por tiempo. Falta probarlos en los portales, con autorización del autor.
