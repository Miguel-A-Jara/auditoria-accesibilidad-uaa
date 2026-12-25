# 0008. Formato del selector guardado

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** comentario sobre `unirSelector` (`src/auditoria.ts`).

## Contexto

axe-core entrega el selector de cada nodo como lista. Hay un elemento por cada tramo de marco (iframe) atravesado. Dentro de un tramo, hay una lista de niveles cuando el elemento está en un árbol en la sombra (*shadow DOM*). La definición guarda `selector` como texto.

## Decisión

`unirSelector` une los tramos con ` | `. Dentro de un tramo, une los niveles de shadow DOM con ` >>> `. Un nodo sin marcos ni shadow DOM conserva su selector sin cambios.

## Consecuencias

- El formato es un dato guardado. Cambiar los separadores cambia los datos de las ejecuciones: es un cambio incompatible, y su commit lleva `!` (AGENTS.md).
- El texto no se puede revertir con exactitud si un selector contiene ` | ` o ` >>> `. La salida cruda de axe-core (`axe-crudo.json`) conserva la estructura original y es la referencia (sección 5 de la definición).
