import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { AxeResults } from 'axe-core';
import type { Ejecucion, EstadoCapturado } from './tipos.ts';

const CARPETA_RESULTADOS = resolve(import.meta.dirname, '../resultados');

export function carpetaEjecucion(idEjecucion: string): string {
  return join(CARPETA_RESULTADOS, idEjecucion);
}

export function carpetaEstado(idEjecucion: string, flujo: string, paso: string): string {
  return join(carpetaEjecucion(idEjecucion), flujo, paso);
}

export async function guardarEjecucion(ejecucion: Ejecucion): Promise<void> {
  const carpeta = carpetaEjecucion(ejecucion.id);
  await mkdir(carpeta, { recursive: true });
  await escribirJson(join(carpeta, 'ejecucion.json'), ejecucion);
}

export async function guardarEstado(
  estado: EstadoCapturado,
  axeCrudo: AxeResults,
  axeCrudoPorComponente: Map<string, AxeResults> = new Map(),
): Promise<void> {
  const carpeta = carpetaEstado(estado.idEjecucion, estado.flujo, estado.paso);
  await mkdir(carpeta, { recursive: true });
  await escribirJson(join(carpeta, estado.archivos.axeCrudo), axeCrudo);
  for (const { id, archivos } of estado.componentes) {
    await escribirJson(join(carpeta, archivos.axeCrudo), axeCrudoPorComponente.get(id));
  }
  await escribirJson(join(carpeta, 'estado.json'), estado);
}

export function leerEjecucion(): never {
  throw new Error('no implementado: T-11');
}

async function escribirJson(ruta: string, datos: unknown): Promise<void> {
  await writeFile(ruta, `${JSON.stringify(datos, null, 2)}\n`);
}
