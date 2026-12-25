import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'playwright';
import type { EstadoCapturado } from './tipos.ts';

/**
 * Guarda en la carpeta indicada el HTML renderizado y la captura de pantalla de
 * la página completa. Devuelve los nombres de los archivos creados.
 */
export async function capturarEstado(
  pagina: Page,
  carpeta: string,
): Promise<Pick<EstadoCapturado['archivos'], 'html' | 'captura'>> {
  const archivos = { html: 'pagina.html', captura: 'captura.png' };
  await mkdir(carpeta, { recursive: true });
  await writeFile(join(carpeta, archivos.html), await pagina.content());
  await pagina.screenshot({ path: join(carpeta, archivos.captura), fullPage: true });
  return archivos;
}

/**
 * Reemplaza datos personales en el HTML y enmascara esas zonas en la imagen,
 * antes de guardar.
 */
export function anonimizarCaptura(): never {
  throw new Error('no implementado: T-08');
}
