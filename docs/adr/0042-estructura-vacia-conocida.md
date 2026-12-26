# 0042. Una pantalla relevada sin datos se compara con su estructura vacía

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** segunda revisión del pull request D de T-08. Reemplaza los puntos 1 y 2 del [ADR 0038](0038-contenido-sin-zona.md).

## Contexto

`contenidoSinZona` enumeraba lo que podía sobrar en T8-05 y T9-02. Se le escapaban casos: texto suelto en una celda, que un selector CSS no puede ver, una tarjeta de más o una segunda sección en el resumen. Esos datos se habrían guardado.

Además, la comprobación consultaba la página también en los portales que no declaraban nada, y fallaba a los 5 segundos. El enmascarado que sigue admite 10.

## Decisión

- `pantallasSinDatos` reemplaza a `contenidoSinZona`. Cada pantalla declara un contenedor, los elementos que tiene cuando está vacía y los textos que muestra. **Cualquier otro elemento o texto detiene el paso.** El mensaje dice la etiqueta del elemento y el contenedor, nunca el texto.
- Los elementos se describen con su lugar y su cantidad, así que una fila, una tarjeta o una sección de más no coincide.
- Se busca en el documento principal, sin entrar en los shadow DOM ni en los marcos.
- Sin pantallas declaradas no se consulta la página. Con ellas, el límite es el mismo del enmascarado, 10 segundos.

## Consecuencias

- La estructura declarada acepta las siete páginas guardadas de T8-05 y T9-02. Con datos, solo se comprobó en páginas locales.
- Un cambio menor del portal en esas pantallas también detiene la ejecución. Es el costo de no guardar algo desconocido.
- No se revisan los atributos de los elementos conocidos.
- Un número de una o dos cifras se admite en cualquier lugar de T8-05, porque los contadores cambian.
- Sigue vigente el resto del ADR 0038: qué hacer cuando haya datos y la zona de T10-02.
