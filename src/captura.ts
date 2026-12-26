import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Frame, Locator, Page } from 'playwright';
import { conLimite } from './recorrido.ts';
import type {
  ComponenteCapturado,
  DocumentoDetectado,
  EstadoCapturado,
  ZonaPersonal,
} from './tipos.ts';

const LIMITE_POR_MARCO = 10_000;
const INTENTOS_POR_MARCO = 2;
const EXTENSION_DE_DOCUMENTO = /\.(pdf|docx?|xlsx?|pptx?|od[tsp]|rtf|csv|zip|rar|7z)$/i;

export interface ReglasDeAnonimizacion {
  zonas: ZonaPersonal[];
  expresiones: RegExp[];
}

const sinAnonimizar = async () => {};

export async function capturarEstado<T>(
  pagina: Page,
  carpeta: string,
  auditar: () => Promise<T>,
  anonimizar: () => Promise<void> = sinAnonimizar,
): Promise<{ archivos: Pick<EstadoCapturado['archivos'], 'html' | 'captura'>; auditoria: T }> {
  const archivos = { html: 'pagina.html', captura: 'captura.png' };
  await mkdir(carpeta, { recursive: true });
  await anonimizar();
  await writeFile(join(carpeta, archivos.html), await pagina.content());
  const auditoria = await auditar();
  await anonimizar();
  await pagina.screenshot({ path: join(carpeta, archivos.captura), fullPage: true });
  return { archivos, auditoria };
}

export async function capturarComponente<T>(
  componente: Locator,
  carpetaEstado: string,
  id: string,
  auditar: () => Promise<T>,
  anonimizar: () => Promise<void> = sinAnonimizar,
): Promise<{
  archivos: Pick<ComponenteCapturado['archivos'], 'html' | 'captura'>;
  textosAlternativos: ComponenteCapturado['textosAlternativos'];
  auditoria: T;
}> {
  const carpeta = `componentes/${id}`;
  const archivos = { html: `${carpeta}/fragmento.html`, captura: `${carpeta}/captura.png` };
  await mkdir(join(carpetaEstado, carpeta), { recursive: true });
  await anonimizar();
  const { html, textosAlternativos } = await componente.evaluate((elemento) => ({
    html: elemento.outerHTML,
    textosAlternativos: [
      ...(elemento.matches('img') ? [elemento] : []),
      ...elemento.querySelectorAll('img'),
    ].map((imagen) => imagen.getAttribute('alt')),
  }));
  await writeFile(join(carpetaEstado, archivos.html), html);
  const auditoria = await auditar();
  await anonimizar();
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

export async function anonimizarCaptura(
  pagina: Page,
  reglas: ReglasDeAnonimizacion,
): Promise<number[]> {
  const porMarco = await Promise.all(
    pagina.frames().map((marco) => anonimizarMarco(marco, reglas, marco === pagina.mainFrame())),
  );
  return reglas.zonas.map((_, zona) =>
    porMarco.reduce((total, cantidades) => total + (cantidades[zona] ?? 0), 0),
  );
}

async function anonimizarMarco(
  marco: Frame,
  reglas: ReglasDeAnonimizacion,
  esPrincipal: boolean,
): Promise<number[]> {
  for (let intento = 1; ; intento += 1) {
    try {
      return await conLimite(marco.evaluate(anonimizarEnLaPagina, reglas), LIMITE_POR_MARCO);
    } catch (error) {
      if (!esPrincipal && marco.isDetached()) return [];
      if (esPrincipal || intento === INTENTOS_POR_MARCO) throw error;
    }
  }
}

async function anonimizarEnLaPagina({
  zonas,
  expresiones,
}: ReglasDeAnonimizacion): Promise<number[]> {
  const ESPERA_DE_IMAGEN = 1_000;
  const SIN_VALOR_ESCRITO = /^(hidden|checkbox|radio|button|submit|reset|image|file)$/;
  const ATRIBUTOS_QUE_PIDEN = /^(src|srcset|data|poster)$/;

  const enmascarar = (texto: string): string =>
    texto.replace(/%[\dA-Fa-f]{2}|\\u[\dA-Fa-f]{4}|[\p{L}\p{M}\p{N}]/gu, (parte) => {
      if (parte.startsWith('%')) return '%30';
      if (parte.startsWith('\\')) return '\\u0078';
      const caracter = /\p{N}/u.test(parte) ? '0' : /\p{Lu}/u.test(parte) ? 'X' : 'x';
      return caracter.repeat(parte.length);
    });

  const enmascararAtributo = (nombre: string, valor: string): string => {
    if (nombre === 'style') return valor.replace(/\p{N}/gu, '0');
    const [conservado = ''] =
      nombre === 'href' ? (/^[a-z][a-z\d+.-]*:(\/\/[^/?#]*)?/i.exec(valor) ?? []) : [];
    return conservado + enmascarar(valor.slice(conservado.length));
  };

  const reemplazar = (texto: string): string =>
    expresiones.reduce((actual, expresion) => actual.replace(expresion, enmascarar), texto);

  const reunirRaices = (inicio: Document | Element): ParentNode[] => {
    const raices: ParentNode[] = [inicio];
    for (const raiz of raices) {
      const propios = raiz instanceof Element ? [raiz] : [];
      for (const elemento of [...propios, ...raiz.querySelectorAll('*')]) {
        if (elemento.shadowRoot) raices.push(elemento.shadowRoot);
        if (elemento instanceof HTMLTemplateElement) raices.push(elemento.content);
      }
    }
    return raices;
  };

  const recorrerTextos = (
    raices: ParentNode[],
    cambiar: (texto: string) => string,
    incluirCodigo: boolean,
  ): void => {
    for (const raiz of raices) {
      const recorrido = document.createTreeWalker(
        raiz,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT,
      );
      while (recorrido.nextNode()) {
        const nodo = recorrido.currentNode as CharacterData;
        if (!incluirCodigo && nodo.parentElement?.matches('script, style')) continue;
        const cambiado = cambiar(nodo.data);
        if (cambiado !== nodo.data) nodo.data = cambiado;
      }
    }
  };

  const esCampoEscrito = (elemento: Element): elemento is HTMLInputElement | HTMLTextAreaElement =>
    elemento instanceof HTMLTextAreaElement ||
    (elemento instanceof HTMLInputElement && !SIN_VALOR_ESCRITO.test(elemento.type));

  const vaciar = (campo: HTMLInputElement | HTMLTextAreaElement): void => {
    if (campo.getAttribute('value')) campo.setAttribute('value', '');
    if (campo.value) campo.value = '';
  };

  const neutralizar = async (imagen: HTMLImageElement): Promise<void> => {
    const ancho = imagen.naturalWidth || imagen.width || 1;
    const alto = imagen.naturalHeight || imagen.height || 1;
    const neutra = `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}"><rect width="100%" height="100%" fill="#ccc"/></svg>`,
    )}`;
    if (imagen.getAttribute('src') === neutra) return;
    const fuentes = imagen.closest('picture')?.querySelectorAll('source[srcset]') ?? [];
    for (const fuente of fuentes) fuente.setAttribute('srcset', neutra);
    if (imagen.hasAttribute('srcset')) imagen.setAttribute('srcset', neutra);
    imagen.setAttribute('src', neutra);
    await Promise.race([
      imagen.decode().catch(() => {}),
      new Promise((listo) => setTimeout(listo, ESPERA_DE_IMAGEN)),
    ]);
  };

  const imagenes = new Set<HTMLImageElement>();
  const raices = reunirRaices(document);

  const cantidades = zonas.map(({ selector, texto, atributos = [], imagen }) => {
    const elementos = raices.flatMap((raiz) => [...raiz.querySelectorAll(selector)]);
    for (const elemento of elementos) {
      if (texto) {
        recorrerTextos(reunirRaices(elemento), enmascarar, false);
        for (const interno of [elemento, ...elemento.querySelectorAll('input, textarea')]) {
          if (esCampoEscrito(interno)) vaciar(interno);
        }
      }
      for (const nombre of atributos) {
        const valor = elemento.getAttribute(nombre);
        if (valor === null) continue;
        const enmascarado = enmascararAtributo(nombre, valor);
        if (enmascarado !== valor) elemento.setAttribute(nombre, enmascarado);
      }
      if (!imagen) continue;
      if (elemento instanceof HTMLImageElement) imagenes.add(elemento);
      for (const interna of elemento.querySelectorAll('img')) imagenes.add(interna);
    }
    return elementos.length;
  });

  if (expresiones.length > 0) {
    recorrerTextos(raices, reemplazar, true);
    for (const elemento of raices.flatMap((raiz) => [...raiz.querySelectorAll('*')])) {
      if (esCampoEscrito(elemento) && reemplazar(elemento.value) !== elemento.value) {
        vaciar(elemento);
      }
      for (const atributo of elemento.attributes) {
        const cambiado = reemplazar(atributo.value);
        if (cambiado === atributo.value) continue;
        const pideOtraVez =
          (ATRIBUTOS_QUE_PIDEN.test(atributo.name) && !(elemento instanceof HTMLScriptElement)) ||
          (atributo.name === 'href' && elemento instanceof HTMLLinkElement);
        if (!pideOtraVez) atributo.value = cambiado;
        else if (elemento instanceof HTMLImageElement) imagenes.add(elemento);
        else if (elemento instanceof HTMLSourceElement) {
          const imagen = elemento.closest('picture')?.querySelector('img');
          if (imagen) imagenes.add(imagen);
        }
      }
    }
  }

  await Promise.all([...imagenes].map(neutralizar));
  return cantidades;
}
