# 0018. Los documentos descargables se registran sin pedirlos

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** decisión 3 del autor para T-05.

## Contexto

Varios pasos de T2 llevan a documentos, no a páginas. La guía pide registrar esa derivación sin descargar ni auditar el documento.

## Decisión

`detectarDocumentos` revisa los enlaces de cada estado y guarda en `documentos` el texto y la dirección de los que apuntan a un archivo. Un enlace apunta a un archivo si la ruta de su dirección termina en una extensión de documento o de archivo comprimido (`pdf`, `doc`, `docx`, `xls`, `xlsx`, `ppt`, `pptx`, `odt`, `ods`, `odp`, `rtf`, `csv`, `zip`, `rar`, `7z`).

- La herramienta no pide el archivo al servidor.
- Un enlace repetido, con el mismo texto y la misma dirección, se guarda una vez.
- La dirección se guarda sin parámetros, igual que la del estado (ADR 0003).

## Consecuencias

- Se registran también los enlaces ocultos y los de los menús. El menú del sitio enlaza a un documento, «Reglamento de Investigación y Postgrados», así que aparece en todos los estados del sitio institucional. T-01 no lo contó porque relevó el contenido de cada página.
- T1-04 repite los documentos de T1-03: la ventana se abre sobre la misma página.
- No se detecta un archivo cuya dirección no termina en su extensión. Tampoco se comprueba que el documento exista.
