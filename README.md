# Auditoría de accesibilidad web: portales de la UAA

Herramienta de línea de comandos que audita la accesibilidad de los portales estudiantiles de la Universidad Autónoma de Asunción (UAA) según las Pautas de Accesibilidad para el Contenido Web (Web Content Accessibility Guidelines, WCAG) 2.2, niveles A y AA. Recorre los flujos del estudiante en un navegador real con Playwright, audita cada estado con axe-core y guarda los resultados en archivos JSON.

Es el artefacto del Trabajo de Grado de Miguel Ángel Jara Acuña, Licenciatura en Ciencias Informáticas.

**Estado actual:** recorre y audita los flujos del sitio institucional (T1 y T2), de eCampus (T3 a T5), de la UAApp web (T6 a T10) y del portal de pagos (T11). Sin una cuota pendiente, T9 y T11-03 se auditan vacíos y T11-04 se omite. Los indicadores, la propuesta de correcciones y el informe están declarados, pero sin implementar.

La herramienta solo lee: no realiza acciones que modifiquen datos en los portales.

## Requisitos

- Node 26.15.1
- pnpm 12.30.1
- Git

Las versiones están declaradas en `.tool-versions`, para [asdf](https://asdf-vm.com/), y en `devEngines` de `package.json`, para Vite+ y pnpm. Si cambias una, cámbiala en los dos archivos.

## Instalación

Dentro de la carpeta del repositorio:

```bash
asdf install              # solo si usas asdf y te falta esa versión de Node
pnpm install
pnpm instalar-navegador
```

El último comando descarga el Chromium que corresponde a la versión fijada de Playwright. Queda dentro de `node_modules/`, así que hay que repetirlo si borras esa carpeta.

Ejecuta `instalar-navegador` y `auditar` siempre con `pnpm`. Con `vp run` o `node --run`, Playwright busca el navegador en otra carpeta ([ADR 0014](docs/adr/0014-ubicacion-del-navegador.md)).

## Cómo ejecutar

```bash
pnpm auditar --flujo T1                 # un flujo
pnpm auditar --flujo T1 --flujo T2      # varios
pnpm auditar --portal sitio-institucional
pnpm auditar --todos
```

| Flujo | Qué recorre                                                                                         |
| ----- | --------------------------------------------------------------------------------------------------- |
| `T1`  | Portada, listado de carreras, ficha de una carrera y ventana «Inscríbete ahora», sin enviarla       |
| `T2`  | Servicios en línea, atención al estudiante, instructivos, formularios y solicitudes, medios de pago |
| `T3`  | Portada de eCampus, inicio de sesión y recuperación de la contraseña, sin enviar los formularios    |
| `T4`  | Mis cursos, área personal, un curso, sus avisos y el más antiguo de ellos, sin abrir el material    |
| `T5`  | Resumen de calificaciones, detalle de un curso y calendario mensual                                 |
| `T6`  | Inicio de sesión de la UAApp web, ayuda y formulario de soporte, sin enviarlo                       |
| `T7`  | Inicio, horario de clases, mis cursos y detalle de un curso                                         |
| `T8`  | Inscripción a una materia: carrera, malla, cursos, detalle e inscripciones, sin inscribirse         |
| `T9`  | Estado de cuenta y vencimientos                                                                     |
| `T10` | Solicitud de examen extraordinario, hasta el resumen, sin confirmarla                               |
| `T11` | Portal de pagos: inicio de sesión, página de pago y cuota seleccionada, sin pagar                   |

| Opción     | Qué hace                                                                                      | Valor por defecto |
| ---------- | --------------------------------------------------------------------------------------------- | ----------------- |
| `--flujo`  | Código de un flujo. Se puede repetir.                                                         |                   |
| `--portal` | Todos los flujos de un portal: `sitio-institucional`, `ecampus`, `uaapp-web` o `portal-pagos` |                   |
| `--todos`  | Todos los flujos declarados                                                                   |                   |
| `--pausa`  | Pausa entre un paso y el siguiente, en milisegundos                                           | 2000              |

Hay que elegir una sola de las tres primeras. El orden del recorrido es fijo y no depende de cómo se escriban: por portal y, en cada uno, primero lo que se ve sin sesión.

En cada paso muestra la cantidad de violaciones, de componentes y de documentos. Si la cantidad de componentes difiere de la prevista, avisa y sigue. Al terminar, muestra la cantidad de violaciones por severidad y la carpeta de resultados.

## Flujos con inicio de sesión

La herramienta inicia sesión una vez por portal y la cierra al terminar, también si algo falla ([ADR 0028](docs/adr/0028-sesion-por-portal-sin-guardarla.md)). No guarda la sesión. Si el portal pide una verificación contra robots o un código adicional, se detiene y avisa.

Los datos se leen de un archivo `.env` en la carpeta del repositorio, que git ignora. Para crearlo, copia el de ejemplo y completa los valores en la copia:

```bash
cp .env.example .env
```

| Variable         | Qué es                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| `UAA_USUARIO`    | Usuario de los portales. Es el mismo en los tres.                                                |
| `UAA_CONTRASENA` | Contraseña de los portales. Si tiene espacios, `#` o comillas, escríbela entre comillas simples. |
| `UAA_CURSO_ID`   | Número de un curso de eCampus: el valor de `id` en la dirección de su página                     |

Los flujos con sesión necesitan las tres: el número del curso también se usa para anonimizar. `T1` y `T2` no usan ninguna. Si falta alguna, la herramienta la pide antes de empezar, sin mostrar la contraseña. Si la terminal no es interactiva, termina con error ([ADR 0029](docs/adr/0029-configuracion-local-validada.md)).

Para comprobar las credenciales y el inicio y el cierre de sesión de un portal, sin auditar ni guardar nada:

```bash
pnpm probar-sesion --portal ecampus
```

## Dónde queda la salida

Cada ejecución crea una carpeta con su fecha y hora de inicio, en tiempo universal coordinado (UTC):

```
resultados/<idEjecucion>/
├── ejecucion.json            versiones, entorno, fechas y reglas activadas
└── T1/T1-01/
    ├── estado.json           datos del estado, componentes, documentos y violaciones
    ├── pagina.html           HTML renderizado, guardado justo antes de auditar
    ├── captura.png           imagen de la página completa, tomada después
    ├── axe-crudo.json        salida completa de axe-core, sin transformar
    └── componentes/C1/       uno por diapositiva (C1, C2...) y por afiche (N1, N2...)
        ├── fragmento.html
        ├── captura.png
        └── axe-crudo.json
```

En `estado.json`:

- `violaciones` tiene un registro por nodo afectado. Las de un componente llevan su identificador en `componente`; la auditoría de la página excluye las diapositivas y los afiches, pero no los controles del carrusel ([ADR 0022](docs/adr/0022-controles-del-carrusel-con-la-pagina.md)).
- `componentes` lista las diapositivas y los afiches auditados aparte, con los textos alternativos de sus imágenes.
- `accionesSinAuditar` lista las acciones que se ejecutaron antes de esa pantalla y que no se auditan, como marcar una opción ([ADR 0026](docs/adr/0026-acciones-sin-auditar.md)).
- `requiereSesion` indica si la sesión estaba abierta en esa pantalla.
- `documentos` lista los enlaces a archivos, con su texto y su dirección. La herramienta no los descarga.

Si `finalizadaEn` es nulo en `ejecucion.json`, la ejecución no terminó.

La carpeta `resultados/` está fuera del control de versiones.

### Datos personales

En los portales que declaran su anonimización, los datos personales se reemplazan en el navegador antes de guardar, auditar y tomar la imagen ([ADR 0030](docs/adr/0030-zonas-y-valores-de-la-sesion.md)). Después, la herramienta revisa los archivos de cada estado ([ADR 0031](docs/adr/0031-verificar-cada-estado-guardado.md)):

- Si queda un valor de la sesión, borra ese estado y termina con error.
- Si encuentra un correo, un número largo, un monto o una parte del nombre, avisa dónde está, sin mostrarlo. Esos avisos se revisan a mano.

Las imágenes no se pueden revisar así: míralas antes de publicar un resultado.

## Desarrollo

```bash
pnpm comprobar            # formato, estilo y tipos (vp check)
pnpm exec vp check --fix  # corrige formato y estilo
pnpm probar               # pruebas (vp test); usan el Chromium instalado, sin red
pnpm buscar-secretos      # busca claves y tokens en todos los archivos
```

`pnpm install` activa un gancho de git que revisa cada commit y lo rechaza si contiene un secreto, archivos que no se suben o un `.env.example` con valores. Para ver si está activo, usa `pnpm exec vp hooks status`.

La cadena de herramientas es [Vite+](https://viteplus.dev/guide/), instalada como dependencia del proyecto. No hace falta instalar `vp` de forma global.

Los flujos se declaran como datos en `flujos/`; agregar uno no requiere cambiar `src/`. Cada paso debe declarar en `esperar.selector` un elemento del contenido real que tiene que estar visible antes de auditar; sin él, el flujo no se ejecuta ([ADR 0013](docs/adr/0013-condicion-de-renderizado-obligatoria.md)). Un paso también puede declarar:

- `componentes`, que se auditan aparte.
- `esperar.sinDatos`, cómo se ve la pantalla cuando no hay datos, y `requiereDatosDe`, el paso anterior sin cuyos datos este se omite. Los pasos omitidos quedan en `pasosNoAlcanzados`, en `ejecucion.json` ([ADR 0050](docs/adr/0050-pasos-sin-datos.md)).
- `esperar.unico`, para que el paso falle si el selector coincide con más de un elemento visible ([ADR 0051](docs/adr/0051-una-sola-cuota.md)).
- `accionesSinAuditar`, acciones previas que no producen una captura ([ADR 0026](docs/adr/0026-acciones-sin-auditar.md)).
- `controlesProhibidos`, los controles que la herramienta se niega a accionar, por nombre exacto, patrón o selector. Un nombre admite una excepción, señalada por selector ([ADR 0048](docs/adr/0048-t11-04-cuota-seleccionada.md)). También se pueden declarar para todo el flujo ([ADR 0027](docs/adr/0027-prohibidos-sobre-el-elemento-real.md)).

Cada archivo de `flujos/` corresponde a un portal. Además de `flujos`, puede exportar `sesion`, con el formulario, la señal de sesión perdida y el control de cierre, y `anonimizacion`, con las zonas que muestran datos personales y de dónde se leen los valores de la sesión. Si una pantalla se relevó sin datos, `pantallasSinDatos` declara su estructura vacía y hace fallar el paso cuando aparece algo más ([ADR 0042](docs/adr/0042-estructura-vacia-conocida.md)). Un control que está dentro de una zona se declara por selector. En una dirección, `{curso}` se reemplaza por `UAA_CURSO_ID` al navegar.

Un clic señala su control por rol y nombre exacto. Si el nombre varía, usa un patrón; si no hay nombre o se repite, un selector y una posición, con el motivo ([ADR 0025](docs/adr/0025-tres-formas-de-senalar-un-control.md)).

Los módulos, los tipos y las decisiones de diseño están en [docs/definicion-herramienta.md](docs/definicion-herramienta.md).

## Licencia

[MIT](LICENSE)
