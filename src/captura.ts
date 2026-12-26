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

export const LIMITE_POR_MARCO = 10_000;
const LIMITE_PARA_RECIBIR_UN_DOCUMENTO = 2_000;
const INTENTOS_POR_MARCO = 2;
const EXTENSION_DE_DOCUMENTO = /\.(pdf|docx?|xlsx?|pptx?|od[tsp]|rtf|csv|zip|rar|7z)$/i;

export const PATRONES_DE_CSS = {
  medidas: /@(?:media|container|supports)[^{]*|:(?:url\([^)]*\)|[^;{}])*(?=[;}]|$)/gi,
  direccion: /(url\([^)]*\))/gi,
  atributos: /^(?:bgcolor|color|fill|stroke|width|height|size|d|points|transform|viewbox)$/i,
};

export interface ExpresionBuscada {
  expresion: RegExp;
  esNumero: boolean;
}

export interface ReglasDeAnonimizacion {
  zonas: ZonaPersonal[];
  expresiones: ExpresionBuscada[];
}

export interface Coincidencias {
  elementos: number;
  imagenes: number;
}

export interface ResultadoDeAnonimizar {
  porZona: Coincidencias[];
  marcosOmitidos: Frame[];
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

export async function detectarDocumentos(
  pagina: Page,
  anonimizar: () => Promise<void> = sinAnonimizar,
): Promise<DocumentoDetectado[]> {
  const documentos = await pagina.evaluateHandle((extension) => {
    const leer = (enlace: HTMLAnchorElement) => {
      const { origin, pathname } = new URL(enlace.href);
      return {
        texto: enlace.innerText.replace(/\s+/g, ' ').trim(),
        direccion: origin + pathname,
      };
    };
    const raices: ParentNode[] = [document];
    for (const raiz of raices) {
      for (const { shadowRoot } of raiz.querySelectorAll('*')) {
        if (shadowRoot) raices.push(shadowRoot);
      }
    }
    const distintos = new Map<string, HTMLAnchorElement>();
    for (const enlace of raices.flatMap((raiz) => [...raiz.querySelectorAll('a[href]')])) {
      if (!(enlace instanceof HTMLAnchorElement) || !URL.canParse(enlace.href)) continue;
      const { pathname, protocol } = new URL(enlace.href);
      if (!/^https?:$/.test(protocol) || !extension.test(pathname)) continue;
      const clave = JSON.stringify(leer(enlace));
      if (!distintos.has(clave)) distintos.set(clave, enlace);
    }
    return { enlaces: [...distintos.values()], leer };
  }, EXTENSION_DE_DOCUMENTO);
  await anonimizar();
  return documentos.evaluate(({ enlaces, leer }) =>
    enlaces.filter(({ isConnected }) => isConnected).map(leer),
  );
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
): Promise<ResultadoDeAnonimizar> {
  const marcosOmitidos: Frame[] = [];
  const recorrer = async (marco: Frame): Promise<Coincidencias[][]> => {
    const propias = await anonimizarMarco(marco, reglas);
    if (!propias) {
      if (!marco.isDetached()) marcosOmitidos.push(marco);
      return [];
    }
    const internas = await Promise.all(marco.childFrames().map(recorrer));
    return [propias, ...internas.flat()];
  };
  const porMarco = await recorrer(pagina.mainFrame());
  const porZona = reglas.zonas.map((_, zona) => {
    const delMarco = porMarco.map((coincidencias) => coincidencias[zona]!);
    return {
      elementos: delMarco.reduce((total, { elementos }) => total + elementos, 0),
      imagenes: delMarco.reduce((total, { imagenes }) => total + imagenes, 0),
    };
  });
  return { porZona, marcosOmitidos };
}

async function anonimizarMarco(
  marco: Frame,
  reglas: ReglasDeAnonimizacion,
): Promise<Coincidencias[] | undefined> {
  const esSecundario = marco.parentFrame() !== null;
  const sinDocumento = () => esSecundario && marco.url() === '';
  const argumentos = { ...reglas, css: PATRONES_DE_CSS, extension: EXTENSION_DE_DOCUMENTO };
  for (let intento = 1; ; intento += 1) {
    const limite = sinDocumento() ? LIMITE_PARA_RECIBIR_UN_DOCUMENTO : LIMITE_POR_MARCO;
    try {
      return await conLimite(marco.evaluate(anonimizarEnLaPagina, argumentos), limite);
    } catch (error) {
      if (marco.isDetached() || sinDocumento()) return undefined;
      if (!esSecundario || intento === INTENTOS_POR_MARCO) throw error;
    }
  }
}

async function anonimizarEnLaPagina({
  zonas,
  expresiones,
  css,
  extension,
}: ReglasDeAnonimizacion & {
  css: typeof PATRONES_DE_CSS;
  extension: RegExp;
}): Promise<Coincidencias[]> {
  const ESPERA_DE_CARGA = 1_000;
  const VALOR_EN_EL_ATRIBUTO = /^(hidden|checkbox|radio|button|submit|reset)$/;
  const SIN_TEXTO_ESCRITO = /^(hidden|checkbox|radio|button|submit|reset|image|file)$/;
  const ATRIBUTOS_QUE_PIDEN = /^(src|srcset|data|poster)$/;
  const MEMORIA = Symbol.for('auditoria.zonas');

  const enmascarar = (texto: string): string =>
    texto.replace(
      /&(?:nbsp|amp|quot|lt|gt|apos);|&(?:[a-z]{1,2}(?:acute|grave|circ|uml|tilde|ring|cedil|slash)|#\d+|#x[\da-f]+);|%[\da-f]{2}|\\u[\da-f]{4}|\\x[\da-f]{2}|[\p{L}\p{M}\p{N}]/giu,
      (parte) => {
        if (/^&(?:nbsp|amp|quot|lt|gt|apos);$/i.test(parte)) return parte;
        if (parte.startsWith('&')) return '&#120;';
        if (parte.startsWith('%')) return '%30';
        if (parte.startsWith('\\u')) return '\\u0078';
        if (parte.startsWith('\\x')) return '\\x78';
        const caracter = /\p{N}/u.test(parte) ? '0' : /\p{Lu}/u.test(parte) ? 'X' : 'x';
        return caracter.repeat(parte.length);
      },
    );

  const enmascararDireccion = (direccion: string): string => {
    const [sitio = ''] = /^[a-z][a-z\d+.-]*:(\/\/[^/?#]*)?/i.exec(direccion) ?? [];
    const [ruta = ''] = /^[^?#]*/.exec(direccion.slice(sitio.length)) ?? [];
    const [final = ''] = extension.exec(ruta) ?? [];
    const resto = direccion.slice(sitio.length + ruta.length);
    return (
      sitio + enmascarar(ruta.slice(0, ruta.length - final.length)) + final + enmascarar(resto)
    );
  };

  const enmascararAtributo = (nombre: string, valor: string): string => {
    if (nombre === 'style') return valor.replace(/\p{N}/gu, '0');
    return nombre === 'href' ? enmascararDireccion(valor) : enmascarar(valor);
  };

  const aplicar = (texto: string, numeros: boolean): string =>
    expresiones
      .filter(({ esNumero }) => esNumero === numeros)
      .reduce((actual, { expresion }) => actual.replace(expresion, enmascarar), texto);

  const reemplazar = (texto: string): string => aplicar(aplicar(texto, false), true);

  const reemplazarEnCss = (texto: string): string => {
    const hoja = aplicar(texto, false);
    let resultado = '';
    let fin = 0;
    for (const medida of hoja.matchAll(css.medidas)) {
      resultado += aplicar(hoja.slice(fin, medida.index), true);
      resultado += medida[0].replace(css.direccion, (direccion) => aplicar(direccion, true));
      fin = medida.index + medida[0].length;
    }
    return resultado + aplicar(hoja.slice(fin), true);
  };

  const reemplazarAtributo = ({ name, value }: Attr): string => {
    if (name === 'style') return reemplazarEnCss(value);
    return css.atributos.test(name) ? aplicar(value, false) : reemplazar(value);
  };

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

  const reunirInternos = (elemento: Element, selector: string): Element[] => [
    ...(elemento.matches(selector) ? [elemento] : []),
    ...reunirRaices(elemento).flatMap((raiz) => [...raiz.querySelectorAll(selector)]),
  ];

  const recorrerTextos = (
    raices: ParentNode[],
    cambiar: (texto: string, contenedor: Element | null) => string,
  ): void => {
    for (const raiz of raices) {
      const recorrido = document.createTreeWalker(
        raiz,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT,
      );
      while (recorrido.nextNode()) {
        const nodo = recorrido.currentNode as CharacterData;
        const cambiado = cambiar(nodo.data, nodo.parentElement);
        if (cambiado !== nodo.data) nodo.data = cambiado;
      }
    }
  };

  const esCampoEscrito = (elemento: Element): elemento is HTMLInputElement | HTMLTextAreaElement =>
    elemento instanceof HTMLTextAreaElement ||
    (elemento instanceof HTMLInputElement && !SIN_TEXTO_ESCRITO.test(elemento.type));

  const vaciar = (campo: HTMLInputElement | HTMLTextAreaElement): void => {
    if (campo.getAttribute('value')) campo.setAttribute('value', '');
    if (campo.value) campo.value = '';
  };

  const cambiarAtributo = (elemento: Element, nombre: string): void => {
    const valor = elemento.getAttribute(nombre);
    if (valor === null) return;
    const enmascarado = enmascararAtributo(nombre, valor);
    if (enmascarado !== valor) elemento.setAttribute(nombre, enmascarado);
  };

  const enmascararTexto = (elemento: Element): void => {
    recorrerTextos(reunirRaices(elemento), (texto, contenedor) =>
      contenedor?.matches('script, style') ? texto : enmascarar(texto),
    );
    for (const campo of reunirInternos(elemento, 'input, textarea')) {
      if (esCampoEscrito(campo)) vaciar(campo);
      else if (VALOR_EN_EL_ATRIBUTO.test((campo as HTMLInputElement).type)) {
        cambiarAtributo(campo, 'value');
      }
    }
  };

  const esperarCarga = (carga: Promise<unknown>): Promise<unknown> =>
    Promise.race([carga, new Promise((listo) => setTimeout(listo, ESPERA_DE_CARGA))]);

  const medir = (imagen: HTMLImageElement, visible: Document | null): [number, number] => {
    const fuente = imagen.getAttribute('src');
    const medida =
      imagen.ownerDocument === document
        ? imagen
        : ([...(visible?.images ?? [])].find((otra) => otra.getAttribute('src') === fuente) ??
          imagen);
    return [medida.naturalWidth || medida.width || 1, medida.naturalHeight || medida.height || 1];
  };

  const neutralizar = async (imagen: HTMLImageElement, visible: Document | null): Promise<void> => {
    const [ancho, alto] = medir(imagen, visible);
    const neutra = `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}"><rect width="100%" height="100%" fill="#ccc"/></svg>`,
    )}`;
    if (imagen.getAttribute('src') === neutra) return;
    const fuentes = imagen.closest('picture')?.querySelectorAll('source[srcset]') ?? [];
    for (const fuente of fuentes) fuente.setAttribute('srcset', neutra);
    if (imagen.hasAttribute('srcset')) imagen.setAttribute('srcset', neutra);
    imagen.setAttribute('src', neutra);
    if (imagen.ownerDocument === document) await esperarCarga(imagen.decode().catch(() => {}));
  };

  const recordar = (selector: string, encontrados: Element[]): Element[] => {
    if (!(MEMORIA in window)) Object.defineProperty(window, MEMORIA, { value: new Map() });
    const memoria = (window as unknown as Record<symbol, Map<string, Set<Element>>>)[MEMORIA]!;
    const recordados = memoria.get(selector) ?? new Set();
    memoria.set(selector, recordados);
    for (const elemento of encontrados) recordados.add(elemento);
    return [...recordados].filter(({ isConnected }) => isConnected);
  };

  const serializar = (contenido: Document): string =>
    (contenido.doctype ? '<!doctype html>' : '') + contenido.documentElement.outerHTML;

  const anonimizarIncrustado = async (marco: HTMLIFrameElement): Promise<void> => {
    const contenido = new DOMParser().parseFromString(marco.srcdoc, 'text/html');
    const anterior = serializar(contenido);
    await anonimizarDocumento(contenido, marco.contentDocument);
    const actual = serializar(contenido);
    if (actual === anterior) return;
    const carga = new Promise((listo) => marco.addEventListener('load', listo, { once: true }));
    marco.setAttribute('srcdoc', actual);
    if (marco.ownerDocument === document) await esperarCarga(carga);
  };

  const anonimizarDocumento = async (
    documento: Document,
    visible: Document | null,
  ): Promise<Coincidencias[]> => {
    const raices = reunirRaices(documento);
    const imagenes = new Set<HTMLImageElement>();
    const porZona = zonas.map((zona) => {
      const encontrados = raices.flatMap((raiz) => [...raiz.querySelectorAll(zona.selector)]);
      const elementos = documento === document ? recordar(zona.selector, encontrados) : encontrados;
      return { zona, elementos };
    });

    const coincidencias = porZona.map(({ zona, elementos }) => {
      const propias = zona.imagen
        ? elementos.flatMap((elemento) => reunirInternos(elemento, 'img') as HTMLImageElement[])
        : [];
      for (const imagen of propias) imagenes.add(imagen);
      for (const elemento of elementos) {
        if (zona.texto) enmascararTexto(elemento);
        for (const nombre of zona.atributos ?? []) cambiarAtributo(elemento, nombre);
      }
      return { elementos: elementos.length, imagenes: propias.length };
    });

    if (expresiones.length > 0) {
      recorrerTextos(raices, (texto, contenedor) =>
        contenedor?.matches('style') ? reemplazarEnCss(texto) : reemplazar(texto),
      );
      for (const elemento of raices.flatMap((raiz) => [...raiz.querySelectorAll('*')])) {
        if (esCampoEscrito(elemento) && reemplazar(elemento.value) !== elemento.value) {
          vaciar(elemento);
        }
        for (const atributo of elemento.attributes) {
          if (atributo.name === 'srcdoc') continue;
          const cambiado = reemplazarAtributo(atributo);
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

    const incrustados = raices.flatMap((raiz) => [
      ...raiz.querySelectorAll<HTMLIFrameElement>('iframe[srcdoc]'),
    ]);
    await Promise.all([
      ...[...imagenes].map((imagen) => neutralizar(imagen, visible)),
      ...incrustados.map(anonimizarIncrustado),
    ]);
    return coincidencias;
  };

  return anonimizarDocumento(document, null);
}
