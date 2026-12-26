# T-02. Definición de la herramienta de auditoría

> **Qué es este archivo.** Decisiones cerradas el 25/12/2026 para la tarea T-02 («Crear el repositorio y el esqueleto de la herramienta») del Trabajo de Grado de Miguel Ángel Jara Acuña. Está escrito para dárselo a Claude Code junto con la «Guía de tareas de la tesis para un asistente de inteligencia artificial». Si algo de este archivo contradice la guía, vale la guía.
> **Dónde va.** En el repositorio, como `docs/definicion-herramienta.md`. La sección 4 es la fuente de los nombres de módulos y funciones que el libro reutiliza (lista «Funciones de la herramienta» y Algoritmos 1 y 2).

---

## 1. Decisiones cerradas

| Tema | Decisión |
|---|---|
| Repositorio | GitHub, `auditoria-accesibilidad-uaa`, público desde el 25/12/2026, para permitir la revisión externa del avance. Los resultados anonimizados se publican recién en T-24 |
| Descripción del repositorio | «Herramienta de auditoría automatizada de accesibilidad web según las Pautas de Accesibilidad para el Contenido Web (WCAG) 2.2, con propuesta de correcciones asistida por inteligencia artificial. Trabajo de Grado, Licenciatura en Ciencias Informáticas, Universidad Autónoma de Asunción.» |
| Licencia | MIT |
| Entorno de ejecución | Node 26, línea con soporte de largo plazo (Long-Term Support, LTS) |
| Gestor de paquetes | pnpm |
| Lenguaje | TypeScript en modo estricto |
| Cadena de herramientas | Vite+ (comando `vp`): formato con Oxfmt, reglas de estilo con Oxlint, pruebas con Vitest |
| Almacenamiento | Solo archivos de Notación de Objetos de JavaScript (JavaScript Object Notation, JSON). SQLite se evalúa recién en T-11, si la agregación lo pide |
| Navegador | El Chromium que instala Playwright, con la versión fijada. No se audita con otros navegadores |
| Idioma del código | Español sin tildes y sin «ñ» en nombres de módulos, funciones, tipos, campos y comandos. Comentarios y documentación en español normal |
| Equipo del autor | macOS |

> **Nota del 25/12/2026.** El repositorio es público desde esta fecha, por decisión del autor, para permitir la revisión externa del avance. Antes estaba previsto publicarlo en T-24. La publicación de los resultados no cambia: anonimizados y recién en T-24 (sección 8).

## 2. Uso de Vite+

- Vite+ es una herramienta reciente y cambia rápido. **No confíes en lo que recuerdes de sus comandos:** lee `https://viteplus.dev/guide/` y la salida de `vp help` antes de configurar.
- Fija la versión exacta de `vite-plus` en `package.json` (sin `^` ni `~`). Lo mismo para `playwright`, `@axe-core/playwright` y `axe-core`: sus versiones son un dato de la tesis.
- Fija Node 26 y pnpm con el mecanismo de Vite+ para versiones del entorno, de modo que cualquiera que clone el repositorio use las mismas.
- No instales Vitest, Oxlint, Oxfmt ni tsdown por separado: los provee Vite+.
- Toda la configuración (pruebas, reglas de estilo, formato) va en un único `vite.config.ts`.
- Las instrucciones de instalación deben servir con y sin el comando `vp` instalado de forma global (por ejemplo, `pnpm exec vp check`).
- Node 26 ejecuta TypeScript directamente. Durante el desarrollo, la herramienta corre con `node src/cli.ts`, sin paso de compilación. Usa solo sintaxis de TypeScript que se pueda borrar (sin `enum` ni propiedades de parámetro) y actívalo en `tsconfig.json`. El empaquetado con `vp pack` queda para cuando haga falta.

## 3. Estructura de carpetas

```
auditoria-accesibilidad-uaa/
├── docs/
│   └── definicion-herramienta.md      este archivo
├── flujos/
│   ├── sitio-institucional.ts         T1 y T2 (T-05), y las zonas de T2-02 (T-08)
│   ├── ecampus.ts                     sesión, zonas y flujos T3 a T5 (T-08)
│   ├── uaapp-web.ts                   sesión, zonas y flujos T6 a T10 (T-08)
│   └── portal-pagos.ts                sesión, zonas y flujo T11, sin T11-04 (T-08)
├── src/
│   ├── cli.ts                         punto de entrada de la línea de comandos
│   ├── tipos.ts                       tipos compartidos (sección 5)
│   ├── configuracion.ts
│   ├── portales.ts
│   ├── sesion.ts
│   ├── recorrido.ts
│   ├── captura.ts
│   ├── anonimizacion.ts
│   ├── verificacion.ts
│   ├── auditoria.ts
│   ├── indicadores.ts
│   ├── almacenamiento.ts
│   ├── correccion.ts
│   └── informe.ts
├── pruebas/                           pruebas de unidad e integración (T-14)
├── resultados/                        salida de cada ejecución; fuera del control de versiones
├── .env.example                       nombres de las variables locales, sin valores (T-08)
├── .gitignore
├── LICENSE
├── README.md
├── package.json
├── tsconfig.json
└── vite.config.ts
```

Un módulo por responsabilidad. Si un módulo crece, se convierte en carpeta con el mismo nombre; el nombre no cambia.

> **Nota del 26/12/2026 (T-08).** Se elimina la carpeta `sesiones/`: la herramienta no guarda ningún estado del navegador. Se agregan los módulos `configuracion`, `portales` y `sesion`. Motivo en los ADR 0028 y 0029.

> **Nota del 26/12/2026 (T-08, anonimización).** Se agregan los módulos `anonimizacion` y `verificacion`. Motivo en los ADR 0030 y 0031.

## 4. Módulos y funciones principales

Estos nombres son definitivos. El libro los copia tal cual.

| Módulo | Función | Qué hace | Se implementa en |
|---|---|---|---|
| `configuracion` | `leerConfiguracion` | Reúne las variables que necesita la ejecución, pide las que faltan si la terminal es interactiva y las valida | T-08 |
| `configuracion` | `ocultarValores` | Reemplaza en un mensaje los valores de la configuración por el nombre de su variable | T-08 |
| `portales` | `agruparPorPortal` | Agrupa los flujos elegidos por portal, fija su orden y los comprueba junto con la sesión del portal | T-08 |
| `portales` | `recorrerPortal` | Recorre los flujos de un portal en un contexto de navegador nuevo, con un solo inicio de sesión, y cierra la sesión al terminar o si algo falla | T-08 |
| `portales` | `probarSesion` | Inicia y cierra la sesión de un portal, sin auditar | T-08 |
| `sesion` | `validarSesion` | Comprueba la declaración de la sesión de un portal antes de abrir el navegador | T-08 |
| `sesion` | `prepararSesion` | Entrega las operaciones de la sesión de un portal: iniciarla una vez, comprobar que sigue vigente y cerrarla | T-08 |
| `recorrido` | `validarFlujo` | Comprueba un flujo antes de abrir el navegador: condición de renderizado en cada paso, prefijos de componentes sin repetir, controles bien declarados y ningún control prohibido entre los que acciona | T-02, T-05, T-08 |
| `recorrido` | `recorrerFlujo` | Ejecuta en orden los pasos de un flujo y entrega cada estado alcanzado | T-02 (mínimo), T-05, T-08 |
| `recorrido` | `ejecutarPaso` | Realiza las acciones sin auditar de un paso y su acción principal (navegar, hacer clic, esperar, iniciar sesión), comprueba antes de cada clic que el control no esté prohibido y confirma que el estado está renderizado | T-02 (solo navegar), T-05, T-08 |
| `recorrido` | `recorrerCarrusel` | Avanza un carrusel con su control hasta procesar todas sus diapositivas y repite la que cambió mientras se procesaba | T-05 |
| `captura` | `capturarEstado` | Guarda el HTML renderizado justo antes de auditar y la captura de pantalla después | T-02 (mínimo), T-05 |
| `captura` | `capturarComponente` | Guarda el fragmento de HTML, la imagen y el texto alternativo de un componente | T-05 |
| `captura` | `detectarDocumentos` | Reúne los enlaces a documentos descargables del estado, sin pedirlos al servidor. Los ubica antes de anonimizar y los lee después | T-05, T-08 |
| `captura` | `anonimizarCaptura` | Reemplaza en la página abierta los datos personales de las zonas declaradas y los valores de la sesión, antes de guardar, auditar y tomar la imagen | T-08 |
| `anonimizacion` | `validarAnonimizacion` | Comprueba las zonas y los orígenes de los valores de un portal antes de abrir el navegador | T-08 |
| `anonimizacion` | `prepararAnonimizacion` | Entrega las operaciones de un portal: leer los valores de la sesión, anonimizar, limpiar y restaurar la dirección, e informar las zonas sin coincidencias | T-08 |
| `anonimizacion` | `prepararBusqueda` | Convierte un valor de la sesión en las expresiones que lo encuentran, también codificado o en otro orden | T-08 |
| `verificacion` | `verificarEstado` | Busca datos personales en los archivos de un estado guardado: falla si queda un valor de la sesión y advierte por patrones generales | T-08 |
| `auditoria` | `auditarEstado` | Ejecuta axe-core sobre el estado actual, sin las zonas de sus componentes, y devuelve las violaciones | T-02, T-05 |
| `auditoria` | `auditarComponente` | Ejecuta axe-core solo sobre la zona de un componente y marca sus violaciones con su identificador | T-05 |
| `auditoria` | `mapearCriterio` | Traduce una regla de axe-core a su criterio de éxito, su nivel y su severidad | T-02 (básico), T-05 |
| `indicadores` | `contarViolaciones` | Cuenta violaciones por criterio, severidad, portal y flujo | T-11 |
| `indicadores` | `calcularConformidad` | Calcula la conformidad automatizable por estado y por flujo | T-11 |
| `indicadores` | `registrarIdiomaDeclarado` | Lee el idioma declarado y lo compara con el idioma real del contenido | T-11 |
| `indicadores` | `calcularTraducibilidad` | Clasifica el contenido crítico en las cinco categorías y calcula la proporción | T-11 |
| `almacenamiento` | `guardarEjecucion` | Escribe los metadatos de una ejecución | T-02 |
| `almacenamiento` | `guardarEstado` | Escribe el resultado de un estado capturado | T-02 |
| `almacenamiento` | `leerEjecucion` | Lee una ejecución guardada, para indicadores, corrección e informe | T-11 |
| `correccion` | `agruparViolaciones` | Agrupa por regla, patrón de selector y portal | T-13 |
| `correccion` | `proponerCorreccion` | Pide al modelo de lenguaje la corrección de un grupo, con salida estructurada | T-13 |
| `correccion` | `aplicarCorreccion` | Aplica el código corregido sobre una copia local del HTML | T-13 |
| `correccion` | `reauditarCopia` | Vuelve a auditar la copia corregida | T-13 |
| `correccion` | `calcularTasaCorreccion` | Calcula la tasa de corrección automática por tipo y por iteración | T-13 |
| `informe` | `generarInforme` | Genera el informe estático por portal y por flujo | T-14 |

> **Nota del 25/12/2026 (T-05).** Se agregan `recorrerCarrusel`, `capturarComponente`, `detectarDocumentos` y `auditarComponente`, y se precisan las descripciones de `capturarEstado` y `auditarEstado`. Ningún nombre anterior cambia. Motivo en los ADR 0016 a 0018 y 0020.

> **Nota del 25/12/2026 (revisión de T-05).** Se agrega `validarFlujo`, que ya existía en el código. Motivo en los ADR 0013 y 0019.

> **Nota del 25/12/2026 (T-08).** Se precisan las descripciones de `validarFlujo` y `ejecutarPaso`. Ningún nombre cambia. Motivo en los ADR 0025 a 0027.

> **Nota del 26/12/2026 (T-08).** Se agregan las funciones de `configuracion`, `portales` y `sesion`, y el comando `probar-sesion`. `ejecutarPaso` también inicia sesión. Ningún nombre anterior cambia. Motivo en los ADR 0028 y 0029.

> **Nota del 26/12/2026 (T-08, anonimización).** Se agregan las funciones de `anonimizacion` y `verificacion`. `anonimizarCaptura` conserva su nombre y se precisa su descripción: el reemplazo se hace en el navegador, así que la imagen no necesita un enmascarado aparte. Motivo en los ADR 0024, 0030 y 0031.

En T-02, los módulos `indicadores`, `correccion` e `informe` existen como archivos con las funciones declaradas y sin implementar (lanzan un error «no implementado: T-NN»). No adelantes su lógica.

Comandos de la línea de comandos: `auditar` (T-02), `probar-sesion` (T-08), `corregir` (T-13), `informe` (T-14).

## 5. Esquema de los datos guardados

Se usa «estado» para toda página o pantalla capturada, porque en las aplicaciones de página única la dirección no siempre cambia.

```ts
export type Portal = 'sitio-institucional' | 'ecampus' | 'uaapp-web' | 'portal-pagos';
export type Severidad = 'critica' | 'grave' | 'moderada' | 'menor';
export type Nivel = 'A' | 'AA';
export type TemaColor = 'claro' | 'oscuro';
export type TipoComponente = 'carrusel' | 'afiche';

export interface Ejecucion {
  id: string;                    // fecha y hora de inicio, apta para nombre de carpeta
  iniciadaEn: string;            // ISO 8601
  finalizadaEn: string | null;
  flujos: string[];              // codigos, en el orden en que se recorren: 'T1', 'T2', ...
  etiquetasAxe: string[];        // reglas activadas
  versiones: {
    herramienta: string;
    node: string;
    playwright: string;
    axeCore: string;
    navegador: string;
  };
  entorno: {
    sistemaOperativo: string;
    agenteUsuario: string;
    anchoVentana: number;
    altoVentana: number;
    temaColor: TemaColor;        // tema pedido al navegador; siempre 'claro'
  };
}

export interface EstadoCapturado {
  idEjecucion: string;
  portal: Portal;
  flujo: string;                 // 'T1' a 'T11'
  paso: string;                  // 'T1-01'
  descripcion: string;           // descripcion estable del estado
  direccion: string;             // sin parametros que identifiquen al alumno
  requiereSesion: boolean;       // si la sesion estaba abierta en esta pantalla
  accionesSinAuditar: AccionSinAuditar[];  // ejecutadas antes de esta pantalla (seccion 6); vacio si no hubo
  capturadoEn: string;           // ISO 8601
  archivos: {
    html: string;                // HTML renderizado
    captura: string;             // imagen de pantalla
    axeCrudo: string;            // salida completa de axe-core, sin transformar
  };
  componentes: ComponenteCapturado[];   // auditados aparte; vacio si el paso no declara ninguno
  documentos: DocumentoDetectado[];     // enlaces a archivos, sin repetidos
  violaciones: Violacion[];      // de la pagina y de sus componentes
}

export interface ComponenteCapturado {
  id: string;                    // 'C1', 'N1': prefijo y orden en el documento
  tipo: TipoComponente;
  zona: string;                  // selector de la zona auditada
  textosAlternativos: (string | null)[];  // uno por imagen; null si no tiene el atributo alt
  archivos: {
    html: string;                // fragmento de HTML del componente
    captura: string;             // imagen del componente
    axeCrudo: string;            // salida completa de axe-core sobre la zona
  };
}

export interface DocumentoDetectado {
  texto: string;                 // texto del enlace
  direccion: string;             // sin parametros
}

export interface Violacion {
  regla: string;                 // identificador de axe-core, p. ej. 'image-alt'
  criterios: string[];           // criterios de exito, p. ej. ['1.1.1']
  nivel: Nivel | null;
  severidad: Severidad;
  selector: string;
  fragmentoHtml: string;
  resumenFalla: string;
  componente?: string;           // identificador del componente auditado aparte: 'C1', 'N1'
}
```

Reglas del esquema:

- **Unidad de conteo:** un registro `Violacion` por cada nodo afectado, no por regla. El conteo por regla se deriva. Esta unidad es la que usa la tasa de corrección.
- **Severidad:** `critical` → `critica`, `serious` → `grave`, `moderate` → `moderada`, `minor` → `menor`.
- **Salida cruda:** además de las violaciones transformadas, se guarda la salida completa de axe-core. T-14 exige reproducir exactamente lo que axe-core reporta, y la salida cruda es la referencia.
- **Disposición en disco:** `resultados/<idEjecucion>/ejecucion.json` y `resultados/<idEjecucion>/<flujo>/<paso>/` con `estado.json`, `pagina.html`, `captura.png` y `axe-crudo.json`. Cada componente agrega `componentes/<id>/` con `fragmento.html`, `captura.png` y `axe-crudo.json`.

> **Nota del 25/12/2026 (T-05).** Cambio incompatible del esquema: `EstadoCapturado` agrega `componentes` y `documentos`, y `Ejecucion.entorno` agrega `temaColor`, los tres obligatorios. Las ejecuciones guardadas antes no los tienen. Motivo en los ADR 0016, 0017, 0018 y 0021.

> **Nota del 25/12/2026 (T-08).** Cambio incompatible del esquema: `EstadoCapturado` agrega `accionesSinAuditar`, obligatorio. Las ejecuciones guardadas antes no lo tienen. Sus direcciones se guardan sin parámetros. Motivo en el ADR 0026.

> **Nota del 26/12/2026 (T-08).** Los campos no cambian; se precisan dos. `Ejecucion.flujos` guarda el orden del recorrido, que es fijo. `EstadoCapturado.requiereSesion` deja de copiar el valor del flujo e indica si la sesión estaba abierta: en T11-01 es falso aunque el flujo la requiera. Motivo en el ADR 0028.

> **Nota del 26/12/2026 (T-08, anonimización).** Los campos no cambian. En los portales que declaran su anonimización, todos los archivos del estado se guardan ya anonimizados, y `direccion` y la dirección de `axe-crudo.json` no tienen parámetros ni valores de la sesión. La carpeta de un estado que no pasa la verificación, o que falla antes, no se conserva. Motivo en los ADR 0030 y 0031.

## 6. Declaración de flujos

Los flujos son datos. Agregar un flujo no debe requerir tocar `src/`.

```ts
export interface Flujo {
  codigo: string;                // 'T1'
  portal: Portal;
  nombre: string;
  requiereSesion: boolean;
  provisional?: boolean;         // true mientras T-01 no confirme los pasos
  controlesProhibidos?: ControlProhibido[];   // valen para todos los pasos
  pasos: Paso[];
}

export interface Paso {
  id: string;                    // 'T1-01'
  descripcion: string;
  accionesSinAuditar?: AccionSinAuditar[];   // antes de la accion principal; no producen captura
  accion: Accion;
  esperar: { selector: string; milisegundos?: number };    // condicion de «ya renderizo»; el selector es obligatorio
  componentes?: ComponenteDeclarado[];   // se auditan aparte de la pagina
  controlesProhibidos?: ControlProhibido[];   // no se accionan en este estado
  ultimoPermitido?: boolean;     // T1, T8, T10 y T11: no hay pasos despues de este
}

export type AccionSinAuditar =
  | { tipo: 'navegar'; direccion: string }   // admite el marcador '{curso}'
  | ({ tipo: 'clic' } & Control)
  | { tipo: 'esperar'; selector: string };

export type Accion = AccionSinAuditar | { tipo: 'iniciarSesion' };   // usa la sesion declarada del portal

export type Rol = 'button' | 'link' | 'radio';

export type Control =
  | { rol: Rol; nombre: string }   // nombre accesible exacto
  | { rol: Rol; patron: string }   // expresion regular que cubre el nombre completo
  | { selector: string; posicion: number | 'ultimo'; motivo: string };   // desde 1; solo sin nombre o con nombre repetido

export type ControlProhibido =
  | string                         // nombre exacto
  | { patron: string }             // cubre el nombre completo
  | { selector: string };

export type ComponenteDeclarado = CarruselDeclarado | AficheDeclarado;

export interface CarruselDeclarado {
  tipo: 'carrusel';
  prefijo: string;               // 'C'
  zona: string;                  // selector del carrusel completo
  diapositiva: string;           // selector de cada diapositiva, dentro de la zona
  avanzar: Control;              // control que muestra la siguiente
  cantidadPrevista?: number;     // la de T-01; si difiere, se informa y no falla
}

export interface AficheDeclarado {
  tipo: 'afiche';
  prefijo: string;               // 'N'
  zona: string;                  // selector que coincide con cada afiche
  cantidadPrevista?: number;
}

export interface SesionDeclarada {
  portal: Portal;
  inicio: {
    direccion: string;           // pantalla del formulario
    usuario: Campo;
    contrasena: Campo;
    enviar: Control;
    llegada: string;             // selector que prueba que se entro
  };
  caducada: SenalDeCaducidad;
  cierre: {
    control: Control;
    texto?: string;              // texto que debe mostrar, si se señala por selector
    direccion?: string;          // pantalla con el control; se abre siempre antes de cerrar
    ventana?: { visible: string; cerrar: Control };   // si esta abierta, se cierra antes
    llegada: string;             // selector que prueba que se salio
  };
  controlesProhibidos?: ControlProhibido[];   // valen para todos los flujos del portal
}

export type SenalDeCaducidad =
  | { direccion: string }        // incluye los parametros que la distinguen
  | { visible: string; ausente: string };     // selectores; se cumplen los dos

export type Campo =
  | { nombre: string }           // etiqueta o texto de ejemplo exacto
  | { selector: string };

export interface AnonimizacionDeclarada {
  portal: Portal;
  zonas: ZonaPersonal[];         // se aplican todas en cada captura del portal
  pantallasSinDatos?: PantallaSinDatos[];  // si muestran algo mas que su estructura vacia, el paso falla y no se guarda
  valores?: ValorDeclarado[];    // obligatorio si el portal tiene flujos con sesion
}

export interface PantallaSinDatos {
  selector: string;              // contenedor que se compara
  elementos: string[];           // selectores de sus elementos cuando esta vacia, relativos al contenedor
  textos: string;                // patron de los textos que muestra cuando esta vacia
}

export interface ZonaPersonal {
  selector: string;              // selector CSS; si no coincide, se ignora y se informa al final
  texto?: boolean;
  atributos?: string[];          // 'title', 'alt', 'href'...; nunca 'id', 'src' ni 'srcset'
  imagen?: boolean;              // imagen neutra del mismo tamaño, tambien dentro de un shadow DOM
}

export type DatoDeSesion = 'nombre' | 'identificador' | 'claveDeSesion' | 'documento' | 'correo';

export type ValorDeclarado = { dato: DatoDeSesion } & OrigenDelValor;

export type OrigenDelValor =
  | { selector: string; atributo?: string }   // sin atributo, el texto del elemento
  | { variable: string }         // 'M.cfg.userId'
  | { almacenamiento: string };  // clave de localStorage
```

Cada archivo de `flujos/` corresponde a un portal y puede exportar `flujos`, `sesion` y `anonimizacion`.

**Controles dentro de una zona.** Después de anonimizar, la herramienta sigue navegando sobre la página enmascarada. Un control que está dentro de una zona, o cuyo nombre contiene un valor de la sesión, se declara por selector, nunca por nombre ni por patrón, tanto para accionarlo como para prohibirlo. `validarFlujo` no puede comprobarlo. Si el `href` de un enlace contiene un valor de la sesión o es un atributo enmascarado, a esa página se llega con `navegar`.

> **Nota del 25/12/2026.** `esperar` y `esperar.selector` pasan a ser obligatorios: todo paso declara el elemento de contenido que prueba su renderizado. `milisegundos` sigue siendo opcional y se suma al selector, no lo reemplaza. Cambio pedido por el autor. Motivo en los ADR 0013 y 0015.

> **Nota del 25/12/2026 (T-05).** La acción `clic` busca su objetivo por rol y nombre exacto, en lugar de un selector. `Paso` agrega `componentes` y `controlesProhibidos`. T1 también tiene un último paso permitido, T1-04. Motivo en los ADR 0016, 0017 y 0019.

> **Nota del 25/12/2026 (T-08).** `Control` pasa a tener tres formas y agrega el rol `radio`. `Paso` agrega `accionesSinAuditar`, y su acción pasa a llamarse `Accion`, sin cambios. `controlesProhibidos` admite patrones y selectores, y también se declara en `Flujo`. Los flujos T1 y T2 no cambian. Motivo en los ADR 0025, 0026 y 0027.

> **Nota del 26/12/2026 (T-08).** `Accion` agrega `iniciarSesion`, que solo vale como acción principal; las demás pasan a llamarse también `AccionSinAuditar`. Se agregan `SesionDeclarada`, `SenalDeCaducidad` y `Campo`, y el marcador `{curso}` en las direcciones. Los flujos T1 y T2 no cambian. Motivo en los ADR 0028 y 0029.

> **Nota del 26/12/2026 (T-08, anonimización).** Se agregan `AnonimizacionDeclarada`, `ZonaPersonal`, `DatoDeSesion`, `ValorDeclarado` y `OrigenDelValor`, y la regla de los controles dentro de una zona. Las zonas reales se declaran con los flujos de cada portal. Los flujos T1 y T2 no cambian. Motivo en el ADR 0030.

> **Nota del 26/12/2026 (T-08, flujos).** `SesionDeclarada.cierre` agrega `ventana`, opcional: una ventana que tapa el control de cierre y el control que la cierra. La usa T11-03. Motivo en el ADR 0036.
>
> La espera de `esperar.selector` se cumple con cualquier elemento visible que coincida, no con el primero del documento. Motivo en el ADR 0034.
>
> Quedan declarados T3 a T11, salvo T11-04, que necesita una cuota pendiente, y las zonas de T2-02. Los pasos de T1 y T2 no cambian.

> **Nota del 26/12/2026 (T-08, revisión de los flujos).** `AnonimizacionDeclarada` agrega `pantallasSinDatos`, opcional, y el tipo `PantallaSinDatos`: los usan T8-05 y T9-02, que se relevaron sin datos. Los valores de la sesión solo se buscan en los portales con flujos con sesión. Motivo en los ADR 0038, 0041 y 0042.

Para T-02, `flujos/sitio-institucional.ts` declara solo esto:

```ts
export const flujos = [
  {
    codigo: 'T1',
    portal: 'sitio-institucional',
    nombre: 'Informarse sobre convocatoria e inscripcion y explorar carreras',
    requiereSesion: false,
    provisional: true,
    pasos: [
      {
        id: 'T1-01',
        descripcion: 'Portada del sitio institucional',
        accion: { tipo: 'navegar', direccion: 'https://www.uaa.edu.py/' },
        esperar: { selector: 'main .home-news-card' },
      },
    ],
  },
] satisfies Flujo[];
```

El resto de los pasos de T1 y todo T2 se agregan en T-05, con la tabla real de T-01. **No inventes los pasos que faltan.**

> **Nota del 25/12/2026 (T-05).** T1 y T2 ya están completos en `flujos/sitio-institucional.ts`, y T1 dejó de ser provisional. El ejemplo de arriba queda como registro de T-02.

## 7. Camino mínimo de T-02

Un solo comando:

```
pnpm auditar --flujo T1
```

Qué hace, en orden:

1. Lee el flujo `T1` de la configuración.
2. Abre Chromium con Playwright, con un tamaño de ventana fijo.
3. Navega a la portada y espera a que el Modelo de Objetos del Documento (Document Object Model, DOM) esté renderizado.
4. Ejecuta axe-core con las etiquetas `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` y `wcag22aa` (niveles A y AA de las Pautas 2.2). Confirma estos nombres contra la documentación de la versión instalada.
5. Guarda `ejecucion.json` y los cuatro archivos del estado.
6. Imprime un resumen: cantidad de violaciones por severidad y la ruta de la carpeta de resultados.

## 8. Reglas que valen desde el primer commit

- Sin interfaz gráfica, sin despliegue, sin servicios en la nube.
- Ninguna acción que modifique estado en los portales. En T-02 la única acción es navegar a una página pública.
- Ritmo de peticiones bajo: una pausa configurable entre pasos, con un valor por defecto de dos segundos. Es el sitio de la universidad del autor.
- Sin credenciales, claves ni datos personales en el código ni en el repositorio.
- `.gitignore` incluye desde el inicio: `node_modules/`, `dist/`, `.env*` (salvo `.env.example`, que no tiene valores) y `resultados/`. Los resultados anonimizados se publican recién en T-24, de forma deliberada.
- Las credenciales se leen del archivo local `.env` o se piden al empezar. No se guarda ningún estado del navegador en disco (nota del 26/12/2026, ADR 0028 y 0029).
- La «Guía de tareas para IA» no se sube al repositorio. Si está en la carpeta de trabajo, se agrega al `.gitignore`.
- El `README.md` va en español e incluye: qué es, requisitos, instalación, cómo ejecutar el comando y dónde queda la salida.

## 9. Pasos

**Autor**

1. Crear en GitHub el repositorio público `auditoria-accesibilidad-uaa`, vacío, con la descripción de la sección 1.
2. Clonarlo y copiar este archivo a `docs/definicion-herramienta.md`.
3. Abrir Claude Code en la carpeta y pedir la implementación de T-02 según este archivo y la guía.
4. Ejecutar `pnpm auditar --flujo T1` y revisar la carpeta de resultados.

**Claude Code**

1. Leer la guía (secciones 1 a 4 y T-02) y este archivo.
2. Leer la documentación vigente de Vite+ y crear el proyecto.
3. Implementar el camino mínimo de la sección 7 con los nombres de la sección 4.
4. Escribir el `README.md` y una prueba de unidad de `mapearCriterio`.
5. Comprobar la definición de hecho.

## 10. Definición de hecho de T-02

- Un solo comando audita la portada del sitio institucional y guarda las violaciones en un archivo estructurado.
- El repositorio tiene instrucciones de instalación.

Solo el autor marca la tarea como hecha.
