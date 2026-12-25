import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { AxeResults } from 'axe-core';
import type { Ejecucion, EstadoCapturado } from './tipos.ts';

const CARPETA_RESULTADOS = resolve(import.meta.dirname, '../resultados');

/** resultados/<idEjecucion>/ */
export function carpetaEjecucion(idEjecucion: string): string {
  return join(CARPETA_RESULTADOS, idEjecucion);
}

/** resultados/<idEjecucion>/<flujo>/<paso>/ */
export function carpetaEstado(idEjecucion: string, flujo: string, paso: string): string {
  return join(carpetaEjecucion(idEjecucion), flujo, paso);
}

/** Escribe los metadatos de una ejecución. Si ya existen, los reemplaza. */
export async function guardarEjecucion(ejecucion: Ejecucion): Promise<void> {
  const carpeta = carpetaEjecucion(ejecucion.id);
  await mkdir(carpeta, { recursive: true });
  await escribirJson(join(carpeta, 'ejecucion.json'), ejecucion);
}

/** Escribe el resultado de un estado capturado y la salida cruda de axe-core. */
export async function guardarEstado(estado: EstadoCapturado, axeCrudo: AxeResults): Promise<void> {
  const carpeta = carpetaEstado(estado.idEjecucion, estado.flujo, estado.paso);
  await mkdir(carpeta, { recursive: true });
  await escribirJson(join(carpeta, estado.archivos.axeCrudo), axeCrudo);
  await escribirJson(join(carpeta, 'estado.json'), estado);
}

/** Lee una ejecución guardada, para indicadores, corrección e informe. */
export function leerEjecucion(): never {
  throw new Error('no implementado: T-11');
}

async function escribirJson(ruta: string, datos: unknown): Promise<void> {
  await writeFile(ruta, `${JSON.stringify(datos, null, 2)}\n`);
}
