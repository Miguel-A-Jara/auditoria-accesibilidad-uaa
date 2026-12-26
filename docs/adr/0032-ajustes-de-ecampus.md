# 0032. Las zonas y la espera de eCampus se ajustan a lo que encontró la primera ejecución

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** pull request D de T-08. El autor aprobó los cinco ajustes después de ver el informe de la primera ejecución.

## Contexto

Los flujos T3 a T5 y las zonas de eCampus se declararon con las secciones 6.1 y 7.2 de T-01. La ejecución `2026-12-26T15-47-45-434Z` recorrió los once pasos y ningún valor de la sesión quedó en los archivos. Al revisar las páginas y las imágenes aparecieron cinco diferencias:

- En T5-02, la primera fila de la tabla de calificaciones muestra el nombre del curso. T-01 no lo recogía y quedó visible.
- En T4-01, el saludo con el nombre aparece justo después de iniciar sesión, en `.headerandnav h2` y no en `.page-context-header h1`. Se enmascaró por ser un valor de la sesión.
- En T4-05, la zona `article [aria-label]` enmascaraba también la etiqueta de «Enlace permanente». Su texto visible no cambiaba, y axe-core informó una violación de `label-content-name-mismatch` que el portal no tiene.
- En T4-04 y T4-05, la zona `.page-context-header img` reemplazaba el icono del foro. La foto de T5-01 ya la cubre `img.userpicture`.
- En T4-02, el bloque «Elementos accedidos recientemente» seguía cargando cuando se guardó el HTML y ya había cargado al tomar la imagen. Si llega durante la auditoría, axe-core puede leerlo sin enmascarar.

## Decisión

- Se agregan las zonas `table.user-grade th.category .category-content > span` y `.headerandnav h2`.
- La zona de las etiquetas del aviso excluye `[data-region="post-action"]`.
- Se quita la zona `.page-context-header img`.
- T4-02 exige en `esperar.selector` que el bloque tenga al menos un enlace, con `body:has(.block_recentlyaccesseditems a)`. No es una espera fija.

## Consecuencias

- La ejecución `2026-12-26T15-51-30-329Z`, con T4 y T5, lo comprobó: el nombre del curso ya no está, T4-05 pasó de 8 a 7 violaciones y T4-02 se guardó con el bloque cargado. Los demás pasos dieron la misma cantidad.
- Enmascarar un atributo que da nombre a un control, sin enmascarar su texto visible, puede crear una violación falsa. Hay que revisar `label-content-name-mismatch` en cada portal.
- Si la cuenta no tiene elementos recientes, T4-02 falla por tiempo.
- La zona `title` vale para todo el portal, así que también se enmascara el título de las páginas públicas de T3.
- Quedan visibles los títulos de las actividades y de los avisos, y qué actividades figuran como hechas en T4-03.
