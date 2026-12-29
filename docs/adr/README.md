# Registros de decisiones de arquitectura

Cada archivo documenta una decisión. Las doce primeras estaban escritas como comentarios en el código. Se numeran en orden de registro.

Un ADR aceptado no se reescribe. Si una decisión cambia, se escribe un ADR nuevo que la reemplace, y el anterior se marca como reemplazado.

| Nº | Decisión | Estado |
|---|---|---|
| [0001](0001-chromium-completo.md) | Auditar con el Chromium completo de Playwright | Aceptada; 0014 reemplaza cómo se fija la ubicación |
| [0002](0002-registrar-ejecucion-al-empezar.md) | Registrar la ejecución al empezar y al terminar | Aceptada |
| [0003](0003-sin-parametros-en-direcciones.md) | No guardar parámetros en el campo `direccion` de `estado.json` | Aceptada; 0024 y 0030 deciden cómo anonimizar `axe-crudo.json` |
| [0004](0004-dos-capas-para-datos-y-secretos.md) | Dos capas para que los datos de los portales y los secretos no entren al repositorio | Aceptada; 0028 elimina `sesiones/` y 0029 exceptúa `.env.example` |
| [0005](0005-error-http-aborta-el-paso.md) | Un paso con respuesta HTTP de error no se audita | Aceptada |
| [0006](0006-recorrido-generador-con-pausa.md) | El recorrido es un generador con pausa entre pasos | Aceptada |
| [0007](0007-etiquetas-axe-niveles-a-aa.md) | Auditar los niveles A y AA de las Pautas 2.0, 2.1 y 2.2 | Aceptada |
| [0008](0008-formato-del-selector.md) | Formato del selector guardado | Aceptada |
| [0009](0009-unidad-de-conteo-por-nodo.md) | Una violación por nodo afectado | Aceptada |
| [0010](0010-ultimo-paso-permitido.md) | Los flujos terminan en el paso marcado como último permitido | Aceptada |
| [0011](0011-vite-plus-core-como-vite.md) | Sustituir Vite por el núcleo de Vite+ | Aceptada |
| [0012](0012-definicion-sin-formato.md) | No reformatear la definición de la herramienta | Aceptada |
| [0013](0013-condicion-de-renderizado-obligatoria.md) | Cada paso declara el selector que prueba su renderizado | Aceptada; 0015 lleva la regla al tipo `Paso` 0023 explica la espera adicional y 0034 cambia qué elemento se espera |
| [0014](0014-ubicacion-del-navegador.md) | Fijar la ubicación del navegador en `config` de `package.json` | Aceptada |
| [0015](0015-selector-obligatorio-en-el-tipo.md) | El tipo `Paso` y la definición exigen `esperar.selector` | Aceptada |
| [0016](0016-carrusel-por-diapositiva.md) | Cada diapositiva de un carrusel se audita como un componente aparte | Aceptada; 0022 reemplaza la zona auditada |
| [0017](0017-afiches-y-zonas-excluidas.md) | Los afiches se auditan aparte y la página excluye las zonas de sus componentes | Aceptada; 0022 reemplaza lo que se excluye de un carrusel |
| [0018](0018-documentos-descargables.md) | Los documentos descargables se registran sin pedirlos | Aceptada |
| [0019](0019-clic-por-nombre-y-controles-prohibidos.md) | El clic busca por rol y nombre exacto y respeta una lista de controles prohibidos | Aceptada; 0025 agrega formas de señalar un control y 0027 reemplaza la comprobación de los prohibidos |
| [0020](0020-pagina-antes-imagen-despues.md) | La página se guarda justo antes de auditarla y la imagen, después | Aceptada; 0031 descarta el HTML si la auditoría falla |
| [0021](0021-tema-de-color-claro.md) | Auditar con el tema de color claro | Aceptada |
| [0022](0022-controles-del-carrusel-con-la-pagina.md) | Los controles del carrusel se auditan una sola vez, con la página | Aceptada |
| [0023](0023-espera-adicional-del-sitio-institucional.md) | T1 y T2 esperan un tiempo fijo por el chat flotante y por la transición de la ventana | Aceptada |
| [0024](0024-anonimizar-en-el-navegador.md) | La anonimización se hace en el navegador, antes de auditar y de capturar | Aceptada; la implementa 0030 |
| [0025](0025-tres-formas-de-senalar-un-control.md) | Un control se señala por nombre exacto, por patrón anclado o por selector y posición | Aceptada |
| [0026](0026-acciones-sin-auditar.md) | Las acciones que no producen un estado se declaran como acciones sin auditar | Aceptada |
| [0027](0027-prohibidos-sobre-el-elemento-real.md) | Los controles prohibidos se comprueban sobre el elemento real, justo antes de cada clic | Aceptada; 0028 la extiende al inicio y al cierre de sesión y 0048 admite una excepción por selector |
| [0028](0028-sesion-por-portal-sin-guardarla.md) | La herramienta inicia y cierra la sesión de cada portal, una vez por ejecución y sin guardarla | Aceptada |
| [0029](0029-configuracion-local-validada.md) | Las credenciales y el curso vienen de una configuración local validada, y ningún mensaje los muestra | Aceptada; 0030 exige `UAA_CURSO_ID` siempre que haya sesión |
| [0030](0030-zonas-y-valores-de-la-sesion.md) | La anonimización combina zonas declaradas por portal y valores leídos de la sesión | Aceptada; 0038 y 0042 agregan las pantallas sin datos y 0041 limita dónde se buscan los valores |
| [0031](0031-verificar-cada-estado-guardado.md) | Cada estado guardado se verifica, y no se conserva si contiene un dato de la sesión | Aceptada |
| [0032](0032-ajustes-de-ecampus.md) | Las zonas y la espera de eCampus se ajustan a lo que encontró la primera ejecución | Aceptada; 0039 agrega la línea de tiempo a la espera de T4-02, 0043 enmascara los enlaces y las imágenes del contenido y 0045, el número de usuario del autor de un aviso |
| [0033](0033-colores-de-la-malla.md) | T8-02 conserva los colores de las filas de la malla | Aceptada |
| [0034](0034-espera-cualquier-elemento-visible.md) | Un paso está listo cuando cualquier elemento que coincide es visible | Aceptada |
| [0035](0035-pantalla-lista-en-la-uaapp-web.md) | Los pasos con sesión de la UAApp web esperan a que la pantalla esté lista | Aceptada; 0039 exige que no quede relleno |
| [0036](0036-cerrar-la-ventana-antes-de-la-sesion.md) | La ventana de T11-03 se cierra antes de cerrar la sesión | Aceptada; 0040 cambia cómo se detecta la ventana y 0048 agrega deshacer la selección |
| [0037](0037-ventana-de-pagos-ya-abierta.md) | T11-03 espera a que la ventana termine de abrirse | Aceptada; 0044 y 0048 precisan qué se espera de la tabla |
| [0038](0038-contenido-sin-zona.md) | Un paso no se guarda si muestra contenido que ninguna zona cubre | Aceptada; 0042 reemplaza cómo se detecta el contenido |
| [0039](0039-sin-indicadores-de-carga.md) | T4-02, T9-01, T9-02 y T10-02 esperan a que no quede ningún indicador de carga | Aceptada; 0046 agrega T4-03, T4-04, T4-05 y T5-02, y 0047 agrega la cuota a T9-01 y T9-02 |
| [0040](0040-ventana-por-su-contenedor.md) | La ventana de T11-03 se detecta por su contenedor | Aceptada |
| [0041](0041-valores-solo-con-sesion.md) | Los valores de la sesión solo se buscan en los portales que la abren | Aceptada |
| [0042](0042-estructura-vacia-conocida.md) | Una pantalla relevada sin datos se compara con su estructura vacía | Aceptada; 0047 quita T9-02 |
| [0043](0043-enlaces-e-imagenes-del-contenido.md) | En eCampus se enmascaran también los enlaces y las imágenes del contenido | Aceptada |
| [0044](0044-t11-03-espera-una-fila.md) | T11-03 espera una fila de la tabla de cuotas | Reemplazada por 0048 |
| [0045](0045-numero-de-usuario-del-autor.md) | En eCampus se enmascara el número de usuario del autor de un aviso | Aceptada |
| [0046](0046-indice-del-curso-cargado.md) | T4-03, T4-04, T4-05 y T5-02 esperan a que el índice del curso esté completo | Aceptada |
| [0047](0047-t9-con-una-cuota-pendiente.md) | T9-01 y T9-02 esperan y enmascaran la cuota pendiente | Aceptada; 0050 decide qué hacer sin cuotas |
| [0048](0048-t11-04-cuota-seleccionada.md) | T11-04 selecciona la cuota, audita el detalle y deshace la selección | Aceptada; 0050 decide qué hacer sin cuotas y 0051, con varias |
| [0049](0049-solo-lecturas-en-el-portal-de-pagos.md) | En el portal de pagos solo se permiten lecturas después de iniciar sesión | Aceptada |
| [0050](0050-pasos-sin-datos.md) | Sin cuotas pendientes, los pasos se auditan vacíos y T11-04 se omite | Aceptada |
| [0051](0051-una-sola-cuota.md) | Con varias cuotas, T11-04 selecciona la primera y falla si queda más de una | Aceptada |
