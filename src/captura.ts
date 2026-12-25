import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Locator, Page } from 'playwright';
import type { ComponenteCapturado, DocumentoDetectado, EstadoCapturado } from './tipos.ts';

const EXTENSION_DE_DOCUMENTO = /\.(pdf|docx?|xlsx?|pptx?|od[tsp]|rtf|csv|zip|rar|7z)$/i;

export async function capturarEstado<T>(
  pagina: Page,
  carpeta: string,
  auditar: () => Promise<T>,
): Promise<{ archivos: Pick<EstadoCapturado['archivos'], 'html' | 'captura'>; auditoria: T }> {
  const archivos = { html: 'pagina.html', captura: 'captura.png' };
  await mkdir(carpeta, { recursive: true });
  await writeFile(join(carpeta, archivos.html), await pagina.content());
  const auditoria = await auditar();
  await pagina.screenshot({ path: join(carpeta, archivos.captura), fullPage: true });
  return { archivos, auditoria };
}

export async function capturarComponente<T>(
  componente: Locator,
  carpetaEstado: string,
  id: string,
  auditar: () => Promise<T>,
): Promise<{
  archivos: Pick<ComponenteCapturado['archivos'], 'html' | 'captura'>;
  textosAlternativos: ComponenteCapturado['textosAlternativos'];
  auditoria: T;
}> {
  const carpeta = `componentes/${id}`;
  const archivos = { html: `${carpeta}/fragmento.html`, captura: `${carpeta}/captura.png` };
  await mkdir(join(carpetaEstado, carpeta), { recursive: true });
  const { html, textosAlternativos } = await componente.evaluate((elemento) => ({
    html: elemento.outerHTML,
    textosAlternativos: [
      ...(elemento.matches('img') ? [elemento] : []),
      ...elemento.querySelectorAll('img'),
    ].map((imagen) => imagen.getAttribute('alt')),
  }));
  await writeFile(join(carpetaEstado, archivos.html), html);
  const auditoria = await auditar();
  await guardarImagen(componente, join(carpetaEstado, archivos.captura));
  return { archivos, textosAlternativos, auditoria };
}

export async function detectarDocumentos(pagina: Page): Promise<DocumentoDetectado[]> {
  const enlaces = await pagina.locator('a[href]').evaluateAll((elementos) =>
    elementos
      .filter((elemento) => elemento instanceof HTMLAnchorElement)
      .map((enlace) => ({
        texto: enlace.innerText.replace(/\s+/g, ' ').trim(),
        direccion: enlace.href,
      })),
  );
  const documentos = new Map<string, DocumentoDetectado>();
  for (const { texto, direccion } of enlaces) {
    if (!URL.canParse(direccion)) continue;
    const { origin, pathname, protocol } = new URL(direccion);
    if (!/^https?:$/.test(protocol) || !EXTENSION_DE_DOCUMENTO.test(pathname)) continue;
    const documento = { texto, direccion: origin + pathname };
    documentos.set(JSON.stringify(documento), documento);
  }
  return [...documentos.values()];
}

async function guardarImagen(componente: Locator, ruta: string): Promise<void> {
  const zona = await componente.evaluate((elemento) => {
    const { x, y, width, height } = elemento.getBoundingClientRect();
    return { x: x + scrollX, y: y + scrollY, width, height };
  });
  await componente.page().screenshot({ path: ruta, fullPage: true, clip: zona });
}

export function anonimizarCaptura(): never {
  throw new Error('no implementado: T-08');
}
