import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { release, type } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import {
  carpetaEjecucion,
  carpetaEstado,
  guardarEjecucion,
  guardarEstado,
} from './almacenamiento.ts';
import { auditarEstado, ETIQUETAS_AXE } from './auditoria.ts';
import { capturarEstado } from './captura.ts';
import { recorrerFlujo } from './recorrido.ts';
import type { Ejecucion, Flujo, Severidad } from './tipos.ts';

const RAIZ = resolve(import.meta.dirname, '..');
const VENTANA = { width: 1366, height: 768 };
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

  // El canal «chromium» usa el navegador completo y no su variante reducida.
  const navegador = await chromium.launch({ channel: 'chromium' });
  try {
    const contexto = await navegador.newContext({ viewport: VENTANA, locale: 'es-PY' });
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
      },
    };
    // Se guarda también al empezar: si algo falla, queda sin fecha de cierre.
    await guardarEjecucion(ejecucion);

    for await (const paso of recorrerFlujo(pagina, flujo, pausaMilisegundos)) {
      console.log(`Auditando ${paso.id}: ${paso.descripcion}`);
      const capturadoEn = new Date().toISOString();
      const { violaciones, axeCrudo } = await auditarEstado(pagina);
      const carpeta = carpetaEstado(ejecucion.id, flujo.codigo, paso.id);
      const archivos = await capturarEstado(pagina, carpeta);
      await guardarEstado(
        {
          idEjecucion: ejecucion.id,
          portal: flujo.portal,
          flujo: flujo.codigo,
          paso: paso.id,
          descripcion: paso.descripcion,
          direccion: quitarParametros(pagina.url()),
          requiereSesion: flujo.requiereSesion,
          capturadoEn,
          archivos: { ...archivos, axeCrudo: 'axe-crudo.json' },
          violaciones,
        },
        axeCrudo,
      );
      for (const { severidad } of violaciones) conteo[severidad] += 1;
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

/** Busca un flujo por su código en todos los archivos de la carpeta flujos/. */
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
  return flujo;
}

/** Lee la versión de un package.json, dado por su ruta o por su paquete. */
async function leerVersion(manifiesto: string): Promise<string> {
  const ruta = createRequire(import.meta.url).resolve(manifiesto);
  return (JSON.parse(await readFile(ruta, 'utf8')) as { version: string }).version;
}

/** Los parámetros pueden identificar al alumno: solo se guardan origen y ruta. */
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
