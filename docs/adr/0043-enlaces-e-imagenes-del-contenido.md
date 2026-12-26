# 0043. En eCampus se enmascaran también los enlaces y las imágenes del contenido

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** segunda revisión del pull request D de T-08. Completa el [ADR 0032](0032-ajustes-de-ecampus.md).

## Contexto

Una zona de texto no alcanza a los atributos de los elementos que contiene. Quedaban legibles:

- En la línea de tiempo de T4-02, `title` y `aria-label` de cada actividad. En la plantilla pública de Moodle, de la versión 4.2 a la 4.5, llevan el nombre, el curso y la fecha.
- En el texto de un aviso (T4-05) y en los comentarios de las notas (T5-02), la dirección de un `mailto:`, los `title` y las imágenes pegadas.

## Decisión

- Los enlaces de la línea de tiempo enmascaran `title` y `aria-label`.
- En los avisos y en los comentarios, los enlaces enmascaran `href` y `title`, y las imágenes se reemplazan y enmascaran `alt` y `title`.

## Consecuencias

- En la línea de tiempo, el texto y la etiqueta se enmascaran juntos y siguen coincidiendo, así que no se crea una violación falsa de `label-content-name-mismatch`.
- Un enlace de un aviso conserva el protocolo y el sitio, no la ruta.
- Las zonas de la línea de tiempo y de las imágenes no coincidieron nunca en el portal: no había actividades ni imágenes. La consola lo avisa al terminar.
- Un video o un marco pegado en un aviso no se reemplaza.
