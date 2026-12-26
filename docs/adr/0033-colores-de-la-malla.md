# 0033. T8-02 conserva los colores de las filas de la malla

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** decisión 11 para T-08, confirmada por el autor.

## Contexto

En la malla curricular de la UAApp web (T8-02), el color de cada fila indica el estado de la materia, y una leyenda lo explica. La anonimización cambia textos, atributos e imágenes (ADR 0030), no estilos. Enmascarar la calificación no oculta ese estado.

## Decisión

Los colores de las filas se conservan. El uso del color para transmitir información es justamente lo que se evalúa en esa pantalla, y cambiarlos alteraría también el contraste que mide axe-core.

## Consecuencias

- **El estado de cada materia queda visible en la captura de T8-02 y se puede deducir de su HTML.** El autor lo sabe y lo aceptó.
- Se enmascaran la carrera, la promoción, los años y las calificaciones. Los nombres de las materias son los del plan de estudios, que es público, y no se enmascaran.
- Hay que tenerlo en cuenta al publicar los resultados en T-24.
