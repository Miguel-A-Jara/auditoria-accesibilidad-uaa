import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { release, type } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import type { AxeResults } from 'axe-core';
import { chromium, type Locator, type Page } from 'playwright';
import {
  carpetaEjecucion,
  carpetaEstado,
  guardarEjecucion,
  guardarEstado,
} from './almacenamiento.ts';
import { auditarComponente, auditarEstado, ETIQUETAS_AXE } from './auditoria.ts';
import { capturarComponente, capturarEstado, detectarDocumentos } from './captura.ts';
import { describirControl, recorrerCarrusel, recorrerFlujo, validarFlujo } from './recorrido.ts';
import type {
  Accion,
  ComponenteCapturado,
  ComponenteDeclarado,
  Ejecucion,
  EstadoCapturado,
  Flujo,
  Paso,
  Severidad,
  TemaColor,
  Violacion,
} from './tipos.ts';

const RAIZ = resolve(import.meta.dirname, '..');
const VENTANA = { width: 1366, height: 768 };
const TEMA_COLOR: TemaColor = 'claro';
const TEMAS_DEL_NAVEGADOR = { claro: 'light', oscuro: 'dark' } as const;
const PAUSA_PREDETERMINADA = 2000;
const USO = 'Uso: pnpm auditar --flujo <código> [--pausa <milisegundos>]';

async function principal(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      flujo: { type: 'string' },
      pausa: { type: 'string', default: String(PAUSA_PREDETERMINADA) },
    },
  });

  switch (positionals[0]) {
    case 'auditar': {
      const pausa = Number(values.pausa);
      if (!values.flujo || !Number.isInteger(pausa) || pausa < 0) throw new Error(USO);
      return auditar(values.flujo, pausa);
    }
    case 'corregir':
      throw new Error('no implementado: T-13');
    case 'informe':
      throw new Error('no implementado: T-14');
    default:
      throw new Error(USO);
  }
}

async function auditar(codigo: string, pausaMilisegundos: number): Promise<void> {
  const flujo = await buscarFlujo(codigo);
  console.log(`Flujo ${flujo.codigo}: ${flujo.nombre}${flujo.provisional ? ' (provisional)' : ''}`);

  const inicio = new Date().toISOString();
  const conteo: Record<Severidad, number> = { critica: 0, grave: 0, moderada: 0, menor: 0 };

  const navegador = await chromium.launch({ channel: 'chromium' });
  try {
    const contexto = await navegador.newContext({
      viewport: VENTANA,
      locale: 'es-PY',
      colorScheme: TEMAS_DEL_NAVEGADOR[TEMA_COLOR],
    });
    const pagina = await contexto.newPage();

    const ejecucion: Ejecucion = {
      id: inicio.replace(/[:.]/g, '-'),
      iniciadaEn: inicio,
      finalizadaEn: null,
      flujos: [flujo.codigo],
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
        agenteUsuario: await pagina.evaluate<string>('navigator.userAgent'),
        anchoVentana: VENTANA.width,
        altoVentana: VENTANA.height,
        temaColor: TEMA_COLOR,
      },
    };
    await guardarEjecucion(ejecucion);

    for await (const paso of recorrerFlujo(pagina, flujo, pausaMilisegundos)) {
      for (const accion of paso.accionesSinAuditar ?? []) {
        console.log(`Acción sin auditar, antes de ${paso.id}: ${describirAccion(accion)}`);
      }
      console.log(`Auditando ${paso.id}: ${paso.descripcion}`);
      const estado = await auditarPaso(pagina, flujo, paso, ejecucion.id);
      console.log(
        `  ${estado.violaciones.length} violaciones, ${estado.componentes.length} componentes, ${estado.documentos.length} documentos`,
      );
      for (const { severidad } of estado.violaciones) conteo[severidad] += 1;
    }

    ejecucion.finalizadaEn = new Date().toISOString();
    await guardarEjecucion(ejecucion);

    console.log('\nViolaciones por severidad (una por nodo afectado):');
    for (const [severidad, cantidad] of Object.entries(conteo)) {
      console.log(`  ${severidad.padEnd(9)} ${cantidad}`);
    }
    console.log(`\nResultados: ${relative(process.cwd(), carpetaEjecucion(ejecucion.id))}`);
  } finally {
    await navegador.close();
  }
}

async function auditarPaso(
  pagina: Page,
  flujo: Flujo,
  paso: Paso,
  idEjecucion: string,
): Promise<EstadoCapturado> {
  const carpeta = carpetaEstado(idEjecucion, flujo.codigo, paso.id);
  const declarados = paso.componentes ?? [];
  const documentos = await detectarDocumentos(pagina);
  const capturadoEn = new Date().toISOString();
  const { archivos, auditoria } = await capturarEstado(pagina, carpeta, () =>
    auditarEstado(pagina, declarados),
  );

  const auditados: ComponenteAuditado[] = [];
  for (const declarado of declarados) {
    const encontrados = await auditarComponentes(pagina, paso, declarado, carpeta);
    informarDiferencia(declarado, encontrados.length);
    auditados.push(...encontrados);
  }

  const estado: EstadoCapturado = {
    idEjecucion,
    portal: flujo.portal,
    flujo: flujo.codigo,
    paso: paso.id,
    descripcion: paso.descripcion,
    direccion: quitarParametros(pagina.url()),
    requiereSesion: flujo.requiereSesion,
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
): Promise<ComponenteAuditado[]> {
  const auditar = async (elemento: Locator, indice: number) => {
    const id = `${declarado.prefijo}${indice + 1}`;
    const { archivos, textosAlternativos, auditoria } = await capturarComponente(
      elemento,
      carpeta,
      id,
      () => auditarComponente(elemento, id),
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

async function buscarFlujo(codigo: string): Promise<Flujo> {
  const carpeta = join(RAIZ, 'flujos');
  const archivos = (await readdir(carpeta)).filter((nombre) => nombre.endsWith('.ts'));
  const modulos = await Promise.all(
    archivos.map(
      (nombre) => import(pathToFileURL(join(carpeta, nombre)).href) as Promise<{ flujos: Flujo[] }>,
    ),
  );
  const declarados = modulos.flatMap((modulo) => modulo.flujos);
  const [flujo, repetido] = declarados.filter((candidato) => candidato.codigo === codigo);
  if (!flujo) {
    const codigos = declarados.map((candidato) => candidato.codigo).join(', ');
    throw new Error(`el flujo «${codigo}» no está declarado. Disponibles: ${codigos}`);
  }
  if (repetido) throw new Error(`el flujo «${codigo}» está declarado más de una vez`);
  validarFlujo(flujo);
  return flujo;
}

async function leerVersion(manifiesto: string): Promise<string> {
  const ruta = createRequire(import.meta.url).resolve(manifiesto);
  return (JSON.parse(await readFile(ruta, 'utf8')) as { version: string }).version;
}

function prepararRegistro(accion: Accion): Accion {
  return accion.tipo === 'navegar'
    ? { ...accion, direccion: quitarParametros(accion.direccion) }
    : accion;
}

function describirAccion(accion: Accion): string {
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

try {
  await principal();
} catch (error) {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
