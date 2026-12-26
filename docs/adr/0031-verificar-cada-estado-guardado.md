# 0031. Cada estado guardado se verifica, y no se conserva si contiene un dato de la sesión

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** decisión 7 del autor para T-08.

## Contexto

La anonimización solo cubre lo que reconoce (ADR 0024). Un portal puede cambiar su estructura, o una página puede volver a escribir un dato después del reemplazo. Los resultados se publican en T-24, así que hace falta una comprobación que no dependa de que la anonimización haya funcionado.

## Decisión

Después de guardar cada estado, la herramienta lee todos sus archivos de texto, incluidos los de los componentes, y busca dos cosas.

**Valores de la sesión** (ADR 0030). Si encuentra uno, borra la carpeta del estado y la ejecución termina con error. El mensaje dice qué tipo de dato es y en qué archivo, nunca el valor. Las partes del nombre solo producen una advertencia.

**Patrones generales:** correos, números de seis cifras o más, teléfonos con prefijo internacional y montos. Se informan como advertencia, con tipo, archivo, cantidad y hasta tres ubicaciones, sin el valor. No detienen la ejecución. Es la lista que el autor revisa a mano. Se buscan en todos los portales, también en los públicos.

- La ubicación es la línea en un archivo HTML y el campo en un archivo JSON.
- Lo que ya está enmascarado no cuenta.
- Las fechas que escribe la herramienta no se comparan con los valores de la sesión: un identificador de tres cifras podría coincidir con los milisegundos.
- Los números y los montos no se buscan dentro de `script` ni de `style`, donde casi todos son versiones y medidas. Los correos y los valores de la sesión, sí.
- Los números de las medidas y los colores de CSS no cuentan, tampoco para los valores de la sesión: son los que la anonimización conserva (ADR 0030).

**Estados sin verificar.** Si un paso falla antes de verificarse, por cualquier motivo, su carpeta se borra. Esto reemplaza una consecuencia del ADR 0020: si la auditoría falla, el HTML ya no queda guardado.

La herramienta no pide datos personales para verificar.

## Consecuencias

- **Las imágenes no se verifican.** Su contenido depende de que la zona esté bien declarada. El autor tiene que mirarlas antes de publicar.
- Un dato que no es de la sesión, como el nombre de un docente o una calificación, solo queda cubierto por su zona. Si falta la zona, la verificación no lo detecta, salvo que sea un correo, un número largo o un monto.
- Un identificador de dos o tres cifras puede coincidir con un número cualquiera y detener la ejecución sin que haya un dato expuesto.
- Los archivos existen en el disco unos instantes antes de verificarse. Si la herramienta se interrumpe en ese momento, la última carpeta puede quedar sin verificar y sin `finalizadaEn` en la ejecución.
- En el sitio institucional habrá advertencias por los datos de contacto públicos.
