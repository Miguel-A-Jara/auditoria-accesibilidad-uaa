# 0016. Cada diapositiva de un carrusel se audita como un componente aparte

- **Estado:** aceptada. El [ADR 0022](0022-controles-del-carrusel-con-la-pagina.md) reemplaza la zona que se audita en cada diapositiva y la primera consecuencia
- **Fecha:** 2026-12-25
- **Origen:** decisión 1 del autor para T-05. La guía de T-05 y la decisión 10 de T-01 la dejaban abierta.

## Contexto

La portada (T1-01) tiene un carrusel que avanza solo. axe-core no evalúa la mayor parte del contenido oculto, así que una sola auditoría cubre la diapositiva visible en ese momento, que cambia de una ejecución a otra. La captura de cada diapositiva también es el insumo del indicador de traducibilidad (T-11).

En la ejecución exploratoria del 2026-12-25, el carrusel cambió cada cinco segundos. Durante la transición, de unos 600 ms, hay dos diapositivas visibles a la vez.

El sitio oculta las diapositivas inactivas con `visibility: hidden`, no con `display: none`. Además, cada diapositiva empieza 10 píxeles a la izquierda del borde de la página. La captura de un elemento de Playwright no admite ese origen negativo y devuelve otra zona de la página.

## Decisión

- El paso declara el carrusel: su zona, el selector de las diapositivas y el control que avanza, por rol y nombre exacto. En la portada es «Next».
- `recorrerCarrusel` acciona ese control hasta procesar todas las diapositivas. Empieza por la que esté visible. La cantidad es la de los elementos que hay en el documento.
- Cada diapositiva se audita con axe-core limitado a la zona del carrusel, no a la diapositiva. Se guardan su fragmento de HTML, su imagen, los textos alternativos de sus imágenes y la salida cruda de axe-core.
- Los identificadores siguen el orden del documento (`C1`, `C2`...), no el orden en que se vieron.
- Una diapositiva es visible si no está oculta con `display`, `visibility` ni opacidad cero.
- Una diapositiva se procesa solo cuando es la única visible y terminó su transición. Si al terminar ya no lo es, el resultado se descarta y se repite cuando vuelve a mostrarse.
- El recorrido admite cinco intentos por diapositiva. Si no alcanza, la ejecución termina con error.
- Si la cantidad difiere de `cantidadPrevista`, la herramienta lo informa y sigue.
- La imagen de un componente se recorta de la captura de la página completa, limitada a los bordes de la página.

## Consecuencias

- Los controles del carrusel están en la zona, así que una violación en ellos se repite en cada diapositiva. T-11 tiene que considerarlo al contar.
- El carrusel no se pausa: se audita como lo ve el estudiante. Por eso hace falta la comprobación.
- Los avances no llevan la pausa entre pasos. No navegan: el navegador ya cargó todas las diapositivas.
- El método supone que el carrusel oculta las diapositivas inactivas. Uno que las deje visibles y las desplace fuera de la vista falla con error y necesita otra comprobación. Hay que verificarlo en eCampus (T3-01, T-08).
