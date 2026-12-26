# 0030. La anonimización combina zonas declaradas por portal y valores leídos de la sesión

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** decisión 6 del autor para T-08, con las tres recomendaciones que aprobó el mismo día. Implementa el ADR 0024 y resuelve la dirección completa, que ese registro dejó pendiente.

## Contexto

El ADR 0024 fijó dónde y cuándo se anonimiza, no qué se busca. La tercera pasada por los portales (sección 7 de T-01) mostró que los datos personales están en textos, atributos, títulos, opciones de listas, fotos, código incrustado, identificadores de elementos, campos ocultos y direcciones. También mostró que la UAApp web conserva ocultas las pantallas anteriores, con sus datos, y que cada portal escribe el nombre en otro orden.

## Decisión

**Declaración.** Cada archivo de `flujos/` puede exportar `anonimizacion`, con las zonas del portal y el origen de cada valor de la sesión. Un portal con flujos con sesión tiene que declarar al menos un valor; si no, la herramienta falla antes de abrir el navegador. En un portal que no exporta `anonimizacion` no se cambia nada.

**Zonas.** Todas las del portal se aplican en cada captura, sobre todo el documento, incluidos los marcos y los shadow DOM. Cada zona dice qué se enmascara: su texto, una lista de atributos o sus imágenes.

- Cada letra pasa a ser «x» o «X» y cada cifra, «0». La longitud no cambia. Se usa el cero para que `aria-valuenow` no supere su máximo.
- En `style` cambian solo las cifras. En `href` se conservan el protocolo, el sitio y la extensión de los documentos.
- Los elementos de todas las zonas se reúnen antes de cambiar la página y se recuerdan para las pasadas siguientes. Así, una zona coincide aunque su selector dependa de un atributo que ya se enmascaró.
- Las imágenes se reemplazan por un rectángulo gris con las mismas medidas.
- Dentro de una zona de texto, los campos escritos se vacían y se enmascara el `value` de los botones, las casillas y los campos ocultos.
- En un marco con `srcdoc`, las zonas y los valores se aplican también al atributo. Si cambia, el marco se recarga y se vuelve a anonimizar.
- `id`, `src` y `srcset` no se pueden declarar como atributos: el primero rompería referencias y los otros dos harían pedidos nuevos.

**Valores de la sesión.** Son el usuario, la contraseña, `UAA_CURSO_ID` y lo que declara el portal: nombre, identificador, clave de sesión, documento y correo.

- Se leen del texto o de un atributo de un elemento, de una variable de la página o de `localStorage`. Se leen antes del primer enmascarado y en cada paso con sesión. Quedan en memoria y no se guardan. `localStorage` no se modifica.
- Si un dato declarado no se pudo leer nunca, la ejecución se detiene antes de capturar: sin él no se puede verificar.
- Se reemplazan en textos, atributos, identificadores y código incrustado, con la misma regla de las zonas. El mismo valor recibe siempre el mismo sustituto, así que cada celda de una tabla sigue apuntando a su encabezado.
- Un número se busca completo. Si tiene seis cifras o más, o si se leyó con separadores, se busca con y sin separador de miles.
- Se buscan también las formas codificadas en una dirección, en JSON y en HTML. Las tildes y la «ñ» del nombre se reconocen en UTF-8, en Latin-1, como entidades HTML y como escapes de código.
- En CSS, un número se reemplaza solo en los selectores y dentro de `url()`. En las medidas, los colores y los atributos de presentación, como `width`, se conserva: cambiarlo alteraría el contraste o el tamaño que mide axe-core.
- Si al volver a leer el nombre sus partes ya están enmascaradas, se ignora: no es un nombre nuevo.

**Recomendaciones aprobadas.**

1. **Partes del nombre.** El nombre completo se busca en cualquiera de sus órdenes. Cada parte se reemplaza además como palabra completa, sin distinguir mayúsculas ni tildes. No cuentan las de menos de tres letras ni las partículas: de, del, la, las, los, y, da, do, dos, van, von. Solo el nombre completo detiene la ejecución; por una parte, se advierte.
2. **Curso.** `UAA_CURSO_ID` es un valor más, con el mismo reemplazo. Se exige siempre que haya flujos con sesión, aunque ninguno use `{curso}`: sin él no se puede enmascarar ni verificar. Amplía en eso el ADR 0029.
3. **Zonas sin coincidencias.** Al terminar cada portal, la consola avisa qué zonas no coincidieron en ningún paso. Es una advertencia, no un error: hay zonas que solo coinciden cuando hay datos, como las de cuotas. También avisa si una zona de imagen coincidió y no se encontró ninguna imagen.

**Campos precargados.** Un campo que contiene un valor de la sesión se vacía. Los demás no se tocan, porque vaciarlos cambiaría lo que se audita.

**Dirección.** Antes de capturar se cambia en el navegador, sin recargar, por una sin parámetros ni fragmento y con los valores reemplazados en la ruta. Se restaura al terminar, antes de comprobar la sesión. `estado.json` guarda la dirección limpia.

**Documentos.** Se ubican antes de anonimizar, para no perder ni unir enlaces que quedan iguales al enmascararlos. Su texto y su dirección se leen después.

**Marcos.** Si un marco no llegó a recibir su documento en dos segundos, se omite con un aviso. Se comprobó que no aparece en la imagen ni en la salida de axe-core. Si el marco cargó y después no responde, la ejecución se detiene: tampoco se puede tomar la imagen.

**Orden.** Leer los valores, limpiar la dirección, ubicar los documentos, anonimizar, guardar el HTML, auditar, anonimizar otra vez, tomar la imagen y restaurar la dirección. La segunda vez cubre lo que la página haya vuelto a escribir durante la auditoría. Los componentes siguen el mismo orden.

**Controles dentro de una zona.** Después de anonimizar, la herramienta sigue navegando sobre la página enmascarada. Por eso, **un control que está dentro de una zona, o cuyo nombre contiene un valor de la sesión, se declara por selector y nunca por nombre ni por patrón, tanto para accionarlo como para prohibirlo.** Por nombre, el que se acciona no se encontraría y el prohibido dejaría de estar protegido. `validarFlujo` no puede comprobarlo: es una regla para quien declara el flujo.

Lo mismo pasa con los enlaces. Si el `href` contiene un valor de la sesión o es un atributo enmascarado, después de anonimizar lleva a otra dirección. A esa página se llega con `navegar`, no con un clic.

## Consecuencias

- axe-core da las mismas reglas y la misma cantidad de nodos antes y después de anonimizar la página de prueba. Se compararon violaciones, reglas aprobadas, incompletas y no aplicables. No se comprobó en los portales reales.
- El HTML guardado no es idéntico al del portal. T-13 corrige la copia anonimizada.
- Los atributos que piden un archivo no se modifican, salvo en imágenes. Si la dirección de un marco o de una hoja de estilo contiene un valor de la sesión, la verificación detiene la ejecución (ADR 0031).
- No se puede entrar en un shadow DOM cerrado. Lo que haya ahí no se anonimiza.
- Si un marco omitido carga durante la auditoría, axe-core puede leerlo sin enmascarar. La verificación encuentra los valores de la sesión, no los datos de sus zonas.
- Una foto puesta como fondo con CSS no se reemplaza. No se encontró ninguna en la tercera pasada.
- Sin parámetros en la dirección, un enlace a la misma página que los repite deja de apuntar a la página actual. Podría influir en una regla sobre enlaces internos.
- Una parte del nombre que sea también una palabra común se enmascara en toda la página.
- Las zonas reales de cada portal y las de T2-02 se declaran junto con sus flujos, no aquí.
