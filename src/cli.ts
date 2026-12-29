import { readdir, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { release, type } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, stripVTControlCharacters } from 'node:util';
import type { AxeResults } from 'axe-core';
import { type Browser, chromium, type Locator, type Page } from 'playwright';
import {
  carpetaEjecucion,
  carpetaEstado,
  guardarEjecucion,
  guardarEstado,
} from './almacenamiento.ts';
import { type AnonimizacionDelPortal, prepararAnonimizacion } from './anonimizacion.ts';
import { auditarComponente, auditarEstado, ETIQUETAS_AXE } from './auditoria.ts';
import { capturarComponente, capturarEstado, detectarDocumentos } from './captura.ts';
import {
  type Configuracion,
  leerConfiguracion,
  ocultarValores,
  type Variable,
} from './configuracion.ts';
import {
  agruparPorPortal,
  type OpcionesDelPortal,
  PORTALES,
  type PasoAlcanzado,
  type PortalPorRecorrer,
  prepararPrueba,
  probarSesion,
  recorrerPortal,
  requiereCurso,
  requiereSesion,
} from './portales.ts';
import { describirControl, recorrerCarrusel } from './recorrido.ts';
import type {
  AccionSinAuditar,
  AnonimizacionDeclarada,
  ComponenteCapturado,
  ComponenteDeclarado,
  Ejecucion,
  EstadoCapturado,
  Flujo,
  Paso,
  PasoNoAlcanzado,
  Portal,
  SesionDeclarada,
  Severidad,
  TemaColor,
  Violacion,
} from './tipos.ts';
import { describirAdvertencia, verificarEstado } from './verificacion.ts';

const RAIZ = resolve(import.meta.dirname, '..');
const VENTANA = { width: 1366, height: 768 };
const TEMA_COLOR: TemaColor = 'claro';
const TEMAS_DEL_NAVEGADOR = { claro: 'light', oscuro: 'dark' } as const;
const PAUSA_PREDETERMINADA = 2000;
const USO = `Uso:
  pnpm auditar --flujo <código> [--flujo <código> ...] [--pausa <milisegundos>]
  pnpm auditar --portal <portal> [--pausa <milisegundos>]
  pnpm auditar --todos [--pausa <milisegundos>]
  pnpm probar-sesion --portal <portal> [--pausa <milisegundos>]
Portales: ${PORTALES.join(', ')}`;

interface Catalogo {
  flujos: Flujo[];
  sesiones: SesionDeclarada[];
  anonimizaciones: AnonimizacionDeclarada[];
}

async function principal(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      flujo: { type: 'string', multiple: true, default: [] },
      portal: { type: 'string' },
      todos: { type: 'boolean', default: false },
      pausa: { type: 'string', default: String(PAUSA_PREDETERMINADA) },
    },
  });
  const pausa = Number(values.pausa);
  if (positionals.length !== 1 || !Number.isInteger(pausa) || pausa < 0) throw new Error(USO);
  const portal = values.portal === undefined ? undefined : exigirPortal(values.portal);
  const formas = [values.flujo.length > 0, portal !== undefined, values.todos].filter(Boolean);

  switch (positionals[0]) {
    case 'auditar': {
      if (formas.length !== 1) throw new Error(USO);
      const { flujos, sesiones, anonimizaciones } = await leerCatalogo();
      const elegidos = elegirFlujos(flujos, values.flujo, portal);
      return auditar(agruparPorPortal(elegidos, sesiones, anonimizaciones), pausa);
    }
    case 'probar-sesion': {
      if (formas.length !== 1 || !portal) throw new Error(USO);
      const { sesiones } = await leerCatalogo();
      const grupo = prepararPrueba(portal, sesiones);
      return conNavegador(['UAA_USUARIO', 'UAA_CONTRASENA'], pausa, (navegador, opciones) =>
        probarSesion(navegador, grupo, opciones),
      );
    }
    case 'corregir':
      throw new Error('no implementado: T-13');
    case 'informe':
      throw new Error('no implementado: T-14');
    default:
      throw new Error(USO);
  }
}

async function conNavegador(
  necesarias: Variable[],
  pausaMilisegundos: number,
  usar: (navegador: Browser, opciones: OpcionesDelPortal) => Promise<void>,
): Promise<void> {
  const configuracion = await leerConfiguracion(necesarias, join(RAIZ, '.env'), {
    entrada: process.stdin,
    salida: process.stdout,
    esInteractiva: process.stdin.isTTY && process.stdout.isTTY,
  });
  try {
    const navegador = await chromium.launch({ channel: 'chromium' });
    try {
      await usar(navegador, prepararOpciones(configuracion, pausaMilisegundos));
    } finally {
      await navegador.close();
    }
  } catch (error) {
    const mensaje = describirError(error);
    const visible = configuracion.UAA_USUARIO ? quitarFragmentosDePagina(mensaje) : mensaje;
    throw new Error(ocultarValores(visible, configuracion));
  }
}

function prepararOpciones(
  { UAA_USUARIO: usuario, UAA_CONTRASENA: contrasena, UAA_CURSO_ID: curso }: Configuracion,
  pausaMilisegundos: number,
): OpcionesDelPortal {
  return {
    contexto: {
      viewport: VENTANA,
      locale: 'es-PY',
      colorScheme: TEMAS_DEL_NAVEGADOR[TEMA_COLOR],
    },
    pausaMilisegundos,
    ...(usuario && contrasena && { credenciales: { usuario, contrasena } }),
    ...(curso && { curso }),
    informar: (mensaje) => console.log(mensaje),
  };
}

async function auditar(portales: PortalPorRecorrer[], pausaMilisegundos: number): Promise<void> {
  const necesarias: Variable[] = [
    ...(portales.some(requiereSesion) ? (['UAA_USUARIO', 'UAA_CONTRASENA'] as const) : []),
    ...(portales.some((grupo) => requiereCurso(grupo) || requiereSesion(grupo))
      ? (['UAA_CURSO_ID'] as const)
      : []),
  ];
  await conNavegador(necesarias, pausaMilisegundos, async (navegador, opciones) => {
    const conteo: Record<Severidad, number> = { critica: 0, grave: 0, moderada: 0, menor: 0 };
    const ejecucion = await describirEjecucion(navegador, portales, opciones);
    await guardarEjecucion(ejecucion);

    for (const grupo of portales) {
      const conocidos = requiereSesion(grupo) ? opciones : {};
      const anonimizacion = prepararAnonimizacion(grupo.anonimizacion, conocidos, (mensaje) =>
        console.warn(`  Aviso: ${mensaje}`),
      );
      const alOmitir = (omitido: PasoNoAlcanzado) => ejecucion.pasosNoAlcanzados.push(omitido);
      for await (const alcanzado of recorrerPortal(navegador, grupo, { ...opciones, alOmitir })) {
        const { paso } = alcanzado;
        for (const accion of paso.accionesSinAuditar ?? []) {
          console.log(`Acción sin auditar, antes de ${paso.id}: ${describirAccion(accion)}`);
        }
        console.log(`Auditando ${paso.id}: ${paso.descripcion}`);
        const estado = await auditarPaso(alcanzado, ejecucion.id, anonimizacion);
        console.log(
          `  ${estado.violaciones.length} violaciones, ${estado.componentes.length} componentes, ${estado.documentos.length} documentos`,
        );
        for (const { severidad } of estado.violaciones) conteo[severidad] += 1;
      }
      for (const selector of anonimizacion.zonasSinCoincidencias()) {
        console.warn(
          `Aviso: la zona «${selector}» del portal «${grupo.portal}» no coincidió en ningún paso`,
        );
      }
      for (const selector of anonimizacion.zonasSinImagenes()) {
        console.warn(
          `Aviso: la zona «${selector}» del portal «${grupo.portal}» declara una imagen y no se encontró ninguna`,
        );
      }
    }

    ejecucion.finalizadaEn = new Date().toISOString();
    await guardarEjecucion(ejecucion);

    console.log('\nViolaciones por severidad (una por nodo afectado):');
    for (const [severidad, cantidad] of Object.entries(conteo)) {
      console.log(`  ${severidad.padEnd(9)} ${cantidad}`);
    }
    console.log(`\nResultados: ${relative(process.cwd(), carpetaEjecucion(ejecucion.id))}`);
  });
}

async function describirEjecucion(
  navegador: Browser,
  portales: PortalPorRecorrer[],
  { contexto }: OpcionesDelPortal,
): Promise<Ejecucion> {
  const inicio = new Date().toISOString();
  const pagina = await navegador.newPage(contexto);
  const agenteUsuario = await pagina.evaluate<string>('navigator.userAgent');
  await pagina.close();
  return {
    id: inicio.replace(/[:.]/g, '-'),
    iniciadaEn: inicio,
    finalizadaEn: null,
    flujos: portales.flatMap(({ flujos }) => flujos.map(({ codigo }) => codigo)),
    pasosNoAlcanzados: [],
    etiquetasAxe: ETIQUETAS_AXE,
    versiones: {
      herramienta: await leerVersion(join(RAIZ, 'package.json')),
      node: process.versions.node,
      playwright: await leerVersion('playwright/package.json'),
      axeCore: await leerVersion('axe-core/package.json'),
      navegador: `Chromium ${navegador.version()}`,
    },
    entorno: {
      sistemaOperativo: `${type()} ${release()}`,
      agenteUsuario,
      anchoVentana: VENTANA.width,
      altoVentana: VENTANA.height,
      temaColor: TEMA_COLOR,
    },
  };
}

async function capturarYAuditar(
  pagina: Page,
  paso: Paso,
  carpeta: string,
  anonimizacion: AnonimizacionDelPortal,
) {
  const declarados = paso.componentes ?? [];
  const anonimizar = () => anonimizacion.anonimizar(pagina);
  const { direccion, restaurar } = await anonimizacion.limpiarDireccion(pagina);
  try {
    const documentos = await detectarDocumentos(pagina, anonimizar);
    const capturadoEn = new Date().toISOString();
    const { archivos, auditoria } = await capturarEstado(
      pagina,
      carpeta,
      () => auditarEstado(pagina, declarados),
      anonimizar,
    );

    const auditados: ComponenteAuditado[] = [];
    for (const declarado of declarados) {
      const encontrados = await auditarComponentes(pagina, paso, declarado, carpeta, anonimizar);
      informarDiferencia(declarado, encontrados.length);
      auditados.push(...encontrados);
    }
    return { capturadoEn, direccion, documentos, archivos, auditoria, auditados };
  } finally {
    await restaurar();
  }
}

async function auditarPaso(
  alcanzado: PasoAlcanzado,
  idEjecucion: string,
  anonimizacion: AnonimizacionDelPortal,
): Promise<EstadoCapturado> {
  const { flujo, paso } = alcanzado;
  const carpeta = carpetaEstado(idEjecucion, flujo.codigo, paso.id);
  try {
    const estado = await capturarPaso(alcanzado, idEjecucion, carpeta, anonimizacion);
    const advertencias = await verificarEstado(carpeta, anonimizacion.valoresBuscados());
    for (const advertencia of advertencias) {
      console.warn(`  Aviso: ${describirAdvertencia(advertencia)}`);
    }
    return estado;
  } catch (error) {
    await rm(carpeta, { recursive: true, force: true });
    throw error;
  }
}

async function capturarPaso(
  { pagina, flujo, paso, conSesion, exigirSesionVigente }: PasoAlcanzado,
  idEjecucion: string,
  carpeta: string,
  anonimizacion: AnonimizacionDelPortal,
): Promise<EstadoCapturado> {
  if (conSesion) await anonimizacion.leerValores(pagina, paso.id);
  const { capturadoEn, direccion, documentos, archivos, auditoria, auditados } =
    await capturarYAuditar(pagina, paso, carpeta, anonimizacion).catch(async (error: unknown) => {
      await pagina.waitForLoadState('load').catch(() => {});
      await exigirSesionVigente();
      throw error;
    });
  await exigirSesionVigente();

  const estado: EstadoCapturado = {
    idEjecucion,
    portal: flujo.portal,
    flujo: flujo.codigo,
    paso: paso.id,
    descripcion: paso.descripcion,
    direccion: quitarParametros(direccion),
    requiereSesion: conSesion,
    accionesSinAuditar: (paso.accionesSinAuditar ?? []).map(prepararRegistro),
    capturadoEn,
    archivos: { ...archivos, axeCrudo: 'axe-crudo.json' },
    componentes: auditados.map(({ componente }) => componente),
    documentos,
    violaciones: [auditoria, ...auditados].flatMap(({ violaciones }) => violaciones),
  };
  await guardarEstado(
    estado,
    auditoria.axeCrudo,
    new Map(auditados.map(({ componente, axeCrudo }) => [componente.id, axeCrudo])),
  );
  return estado;
}

interface ComponenteAuditado {
  componente: ComponenteCapturado;
  violaciones: Violacion[];
  axeCrudo: AxeResults;
}

async function auditarComponentes(
  pagina: Page,
  paso: Paso,
  declarado: ComponenteDeclarado,
  carpeta: string,
  anonimizar: () => Promise<void>,
): Promise<ComponenteAuditado[]> {
  const auditar = async (elemento: Locator, indice: number) => {
    const id = `${declarado.prefijo}${indice + 1}`;
    const { archivos, textosAlternativos, auditoria } = await capturarComponente(
      elemento,
      carpeta,
      id,
      () => auditarComponente(elemento, id),
      anonimizar,
    );
    const { zona: selector, violaciones, axeCrudo } = auditoria;
    const componente: ComponenteCapturado = {
      id,
      tipo: declarado.tipo,
      zona: selector,
      textosAlternativos,
      archivos: { ...archivos, axeCrudo: `componentes/${id}/axe-crudo.json` },
    };
    return { componente, violaciones, axeCrudo };
  };

  if (declarado.tipo === 'carrusel') {
    return recorrerCarrusel(pagina, declarado, paso.controlesProhibidos, auditar);
  }
  const auditados: ComponenteAuditado[] = [];
  for (const [indice, afiche] of (await pagina.locator(declarado.zona).all()).entries()) {
    auditados.push(await auditar(afiche, indice));
  }
  return auditados;
}

function informarDiferencia(declarado: ComponenteDeclarado, cantidad: number): void {
  const { cantidadPrevista, tipo, prefijo } = declarado;
  if (cantidadPrevista === undefined || cantidadPrevista === cantidad) return;
  console.warn(
    `  Aviso: se encontraron ${cantidad} componentes ${prefijo} (${tipo}) y estaban previstos ${cantidadPrevista}`,
  );
}

function exigirPortal(nombre: string): Portal {
  const portal = PORTALES.find((conocido) => conocido === nombre);
  if (!portal) throw new Error(`el portal «${nombre}» no existe. Portales: ${PORTALES.join(', ')}`);
  return portal;
}

async function leerCatalogo(): Promise<Catalogo> {
  const carpeta = join(RAIZ, 'flujos');
  const archivos = (await readdir(carpeta)).filter((nombre) => nombre.endsWith('.ts'));
  const modulos = await Promise.all(
    archivos.map(
      (nombre) =>
        import(pathToFileURL(join(carpeta, nombre)).href) as Promise<{
          flujos?: Flujo[];
          sesion?: SesionDeclarada;
          anonimizacion?: AnonimizacionDeclarada;
        }>,
    ),
  );
  const flujos = modulos.flatMap((modulo) => modulo.flujos ?? []);
  const sesiones = modulos.flatMap(({ sesion }) => (sesion ? [sesion] : []));
  const anonimizaciones = modulos.flatMap(({ anonimizacion }) =>
    anonimizacion ? [anonimizacion] : [],
  );
  exigirSinRepetir(
    'el flujo',
    flujos.map(({ codigo }) => codigo),
  );
  exigirSinRepetir(
    'la sesión del portal',
    sesiones.map(({ portal }) => portal),
  );
  exigirSinRepetir(
    'la anonimización del portal',
    anonimizaciones.map(({ portal }) => portal),
  );
  return { flujos, sesiones, anonimizaciones };
}

function exigirSinRepetir(que: string, nombres: string[]): void {
  const repetido = nombres.find((nombre, indice) => nombres.indexOf(nombre) !== indice);
  if (repetido) throw new Error(`${que} «${repetido}» está declarado más de una vez`);
}

function elegirFlujos(declarados: Flujo[], codigos: string[], portal?: Portal): Flujo[] {
  for (const codigo of codigos) {
    if (declarados.some((flujo) => flujo.codigo === codigo)) continue;
    const disponibles = declarados.map((flujo) => flujo.codigo).join(', ');
    throw new Error(`el flujo «${codigo}» no está declarado. Disponibles: ${disponibles}`);
  }
  if (codigos.length > 0) return declarados.filter(({ codigo }) => codigos.includes(codigo));
  if (!portal) return declarados;
  const propios = declarados.filter((flujo) => flujo.portal === portal);
  if (propios.length === 0) throw new Error(`el portal «${portal}» no tiene flujos declarados`);
  return propios;
}

async function leerVersion(manifiesto: string): Promise<string> {
  const ruta = createRequire(import.meta.url).resolve(manifiesto);
  return (JSON.parse(await readFile(ruta, 'utf8')) as { version: string }).version;
}

function prepararRegistro(accion: AccionSinAuditar): AccionSinAuditar {
  return accion.tipo === 'navegar'
    ? { ...accion, direccion: quitarParametros(accion.direccion) }
    : accion;
}

function describirAccion(accion: AccionSinAuditar): string {
  switch (accion.tipo) {
    case 'navegar':
      return `navegar a ${quitarParametros(accion.direccion)}`;
    case 'clic':
      return `clic en el control ${describirControl(accion)}`;
    case 'esperar':
      return `esperar «${accion.selector}»`;
  }
}

function quitarParametros(direccion: string): string {
  const { origin, pathname } = new URL(direccion);
  return origin + pathname;
}

function quitarFragmentosDePagina(mensaje: string): string {
  const [primera = '', ...resto] = stripVTControlCharacters(mensaje).split('\n');
  const esperado = resto.find((linea) => /^\s*- waiting for (locator|getBy)/.test(linea));
  return esperado ? `${primera} (${esperado.trim().slice(2)})` : primera;
}

function describirError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

try {
  await principal();
} catch (error) {
  console.error(`Error: ${describirError(error)}`);
  process.exitCode = 1;
}
