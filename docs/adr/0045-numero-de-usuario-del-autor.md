# 0045. En eCampus se enmascara el número de usuario del autor de un aviso

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** cierre de T-08. Completa los ADR [0032](0032-ajustes-de-ecampus.md) y [0043](0043-enlaces-e-imagenes-del-contenido.md).

## Contexto

En T4-05, la zona del nombre del autor solo enmascaraba el texto. La dirección del enlace a su perfil, `user/view.php?id=…`, conservaba su número de usuario en `pagina.html` y en `axe-crudo.json`. La verificación no lo detecta: solo conoce los valores de la sesión, y el número es más corto que los que busca su patrón general.

Se revisaron los once pasos de `2026-12-26T15-47-45-434Z` y los ocho de `2026-12-26T17-11-22-103Z`:

- Es el único enlace a `user/view.php` o `user/profile.php` de otra persona. Los demás llevan el identificador de la sesión, que ya se guarda con ceros, o ningún número.
- En T4-04, el atributo `data-initialuserid` del listado de avisos lleva el mismo número. No es un enlace, pero deja legible el mismo dato.

## Decisión

- La zona `article header a[href*="/user/view.php"]` enmascara también `href`.
- Se agrega la zona `[data-initialuserid]`, que enmascara ese atributo.

## Consecuencias

- El enlace conserva el protocolo y el sitio, no la ruta: `user/view.php` tampoco queda escrito.
- Después de enmascarado, el enlace ya no coincide con el selector de su zona. No afecta: los elementos encontrados se recuerdan hasta salir de la página.
- Ningún paso ni espera usa esos atributos. T4-05 llega con el enlace del título del aviso, y T5-01 navega a una dirección propia.
- Si otra pantalla muestra a otra persona, hay que declarar su zona: no hay una regla general para los enlaces a perfiles.
