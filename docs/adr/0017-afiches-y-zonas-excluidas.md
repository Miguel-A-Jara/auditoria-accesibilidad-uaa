# 0017. Los afiches se auditan aparte y la página excluye las zonas de sus componentes

- **Estado:** aceptada. El [ADR 0022](0022-controles-del-carrusel-con-la-pagina.md) reemplaza qué se excluye de la página en un carrusel: las diapositivas, no la zona completa
- **Fecha:** 2026-12-25
- **Origen:** decisión 2 del autor para T-05.

## Contexto

Los afiches de noticias de la portada son imágenes con texto. Hay que saber qué violaciones son de un afiche y cuáles de la página. Si la página se auditara completa y los componentes también, las mismas violaciones se contarían dos veces.

## Decisión

- El paso declara los afiches con un selector que coincide con cada uno. Cada coincidencia es un componente, sin interacción.
- `auditarEstado` excluye de axe-core las zonas de todos los componentes declarados, carruseles y afiches. `auditarComponente` audita solo una zona.
- Cada violación de un componente lleva su identificador en `componente`: el prefijo declarado y el orden en el documento (`N1`, `N2`...). Las de la página no llevan el campo.
- axe-core necesita un selector que apunte a un solo afiche. `auditarComponente` lo calcula a partir de la posición del elemento y lo guarda en `zona`. No se modifica el documento para marcarlo.

## Consecuencias

- Ninguna violación se cuenta dos veces entre la página y sus componentes. El total del estado es la suma.
- Las reglas sobre el documento entero, como el idioma o el título, solo se aplican a la página.
- El identificador depende del orden del día. Si el sitio publica una noticia nueva, `N1` es otro afiche. Para comparar ejecuciones hay que usar el fragmento y la imagen, no solo el identificador.
- La captura de la página completa sí muestra las zonas excluidas.
