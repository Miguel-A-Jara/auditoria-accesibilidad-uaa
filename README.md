# Auditoría de accesibilidad web: portales de la UAA

Herramienta de línea de comandos que audita la accesibilidad de los portales estudiantiles de la Universidad Autónoma de Asunción (UAA) según las Pautas de Accesibilidad para el Contenido Web (Web Content Accessibility Guidelines, WCAG) 2.2, niveles A y AA. Recorre los flujos del estudiante en un navegador real con Playwright, audita cada estado con axe-core y guarda los resultados en archivos JSON.

Es el artefacto del Trabajo de Grado de Miguel Ángel Jara Acuña, Licenciatura en Ciencias Informáticas.

**Estado actual:** camino mínimo. Audita la portada del sitio institucional (flujo T1, provisional). Los indicadores, la propuesta de correcciones y el informe están declarados, pero sin implementar.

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
pnpm auditar --flujo T1
```

| Opción    | Qué hace                                            | Valor por defecto |
| --------- | --------------------------------------------------- | ----------------- |
| `--flujo` | Código del flujo que se audita. Es obligatoria.     |                   |
| `--pausa` | Pausa entre un paso y el siguiente, en milisegundos | 2000              |

Al terminar, muestra la cantidad de violaciones por severidad y la carpeta de resultados.

## Dónde queda la salida

Cada ejecución crea una carpeta con su fecha y hora de inicio, en tiempo universal coordinado (UTC):

```
resultados/<idEjecucion>/
├── ejecucion.json            versiones, entorno, fechas y reglas activadas
└── T1/T1-01/
    ├── estado.json           datos del estado y sus violaciones, una por nodo afectado
    ├── pagina.html           HTML renderizado
    ├── captura.png           imagen de la página completa
    └── axe-crudo.json        salida completa de axe-core, sin transformar
```

Si `finalizadaEn` es nulo en `ejecucion.json`, la ejecución no terminó.

La carpeta `resultados/` está fuera del control de versiones.

## Desarrollo

```bash
pnpm comprobar            # formato, estilo y tipos (vp check)
pnpm exec vp check --fix  # corrige formato y estilo
pnpm probar               # pruebas de unidad (vp test)
pnpm buscar-secretos      # busca claves y tokens en todos los archivos
```

`pnpm install` activa un gancho de git que revisa cada commit y lo rechaza si contiene un secreto o archivos que no se suben. Para ver si está activo, usa `pnpm exec vp hooks status`.

La cadena de herramientas es [Vite+](https://viteplus.dev/guide/), instalada como dependencia del proyecto. No hace falta instalar `vp` de forma global.

Los flujos se declaran como datos en `flujos/`; agregar uno no requiere cambiar `src/`. Cada paso debe declarar en `esperar.selector` un elemento del contenido real que tiene que estar visible antes de auditar; sin él, el flujo no se ejecuta ([ADR 0013](docs/adr/0013-condicion-de-renderizado-obligatoria.md)). Los módulos, los tipos y las decisiones de diseño están en [docs/definicion-herramienta.md](docs/definicion-herramienta.md).

## Licencia

[MIT](LICENSE)
