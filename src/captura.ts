import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'playwright';
import type { EstadoCapturado } from './tipos.ts';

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

export function anonimizarCaptura(): never {
  throw new Error('no implementado: T-08');
}
