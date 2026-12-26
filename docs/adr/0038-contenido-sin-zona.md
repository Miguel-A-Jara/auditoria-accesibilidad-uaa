# 0038. Un paso no se guarda si muestra contenido que ninguna zona cubre

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** revisión del pull request D de T-08, comentarios sobre T9-02, T8-05 y T10-02. Completa el [ADR 0030](0030-zonas-y-valores-de-la-sesion.md).

## Contexto

T9-02, T8-05 y T10-02 se relevaron vacías: sin cuotas, sin inscripciones nuevas y sin solicitudes. No se sabe cómo muestran sus datos, así que no tenían zonas. Con datos, los montos, las materias o el contrato habrían quedado legibles en los archivos. La verificación no lo impide: por un monto solo advierte.

## Decisión

1. **`contenidoSinZona`.** `AnonimizacionDeclarada` admite una lista de selectores de contenido cuya estructura con datos no se conoce. Antes de cada anonimización, si alguno coincide, el paso falla, su carpeta se borra y la ejecución se detiene. El mensaje dice el selector, no el contenido. Se busca en el documento principal, sin entrar en los shadow DOM ni en los marcos.
2. **T9-02 y T8-05** lo usan. Los selectores describen lo que se agrega a la pantalla vacía: en T9-02, cualquier elemento además de la tabla y su encabezado; en T8-05, cualquier elemento en la grilla que no sea un contador, junto a la grilla, en el resumen o en el contrato.
3. **T10-02** no se detiene. Una zona enmascara el texto de todo lo que haya en el contenido principal, salvo el aviso de que no hay solicitudes. No supone cómo se ve una solicitud.

## Consecuencias

- Los selectores no coinciden con nada en las páginas de la ejecución `2026-12-26T16-10-41-980Z`. Solo se comprobaron con datos en páginas locales.
- La primera versión buscaba con un localizador de Playwright, que entra en los shadow DOM. En la ejecución `2026-12-26T16-50-57-594Z` detuvo T8-05 por el `slot` interno de las celdas de Ionic, sin que hubiera un dato. Las páginas guardadas no lo muestran, porque su HTML no incluye los shadow DOM. La página de prueba ahora los tiene.
- Con una cuota pendiente o una inscripción sin guardar, la ejecución se detiene en ese paso y no llega a los siguientes. Hay que relevar la pantalla, declarar sus zonas y quitar los selectores.
- También se detiene si el portal agrega a esas pantallas un elemento sin datos, como un aviso.
- La comprobación se repite después de auditar, así que alcanza a lo que aparece mientras corre axe-core.
- En T10-02 se enmascara el texto, no los atributos ni las imágenes. Hay que revisar la primera captura que tenga una solicitud.
