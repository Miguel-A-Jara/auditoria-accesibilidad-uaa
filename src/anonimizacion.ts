import type { Frame, Page } from 'playwright';
import { anonimizarCaptura, type ExpresionBuscada, LIMITE_POR_MARCO } from './captura.ts';
import { conLimite } from './recorrido.ts';
import type { Credenciales } from './sesion.ts';
import type {
  AnonimizacionDeclarada,
  DatoDeSesion,
  OrigenDelValor,
  PantallaSinDatos,
} from './tipos.ts';

const LIMITE_DE_LECTURA = 5_000;
const LIMITE_DE_LA_DIRECCION = 5_000;
const LARGO_MINIMO_DE_PARTE = 3;
const CIFRAS_CON_SEPARADOR_DE_MILES = 6;
const PARTICULAS = 'de del la las los y da do dos van von'.split(' ');
const VARIANTES_DE_LETRA: Record<string, string> = {
  a: 'aáàâäãå',
  c: 'cç',
  e: 'eéèêë',
  i: 'iíìîï',
  n: 'nñ',
  o: 'oóòôöõ',
  u: 'uúùûü',
  y: 'yýÿ',
};
const LETRA_CODIFICADA = [
  String.raw`%C3%[\dA-F]{2}`,
  String.raw`%[C-F][\dA-F]`,
  String.raw`\\u00[\dA-F]{2}`,
  String.raw`\\x[C-F][\dA-F]`,
  '&[a-z]{1,2}(?:acute|grave|circ|uml|tilde|ring|cedil|slash);',
  String.raw`&#(?:19[2-9]|2[0-4]\d|25[0-5]);`,
  String.raw`&#x[C-F][\dA-F];`,
].join('|');
const TRAS_UN_CODIGO = String.raw`(?<=%[\dA-Fa-f]{2})|(?<=\\u[\dA-Fa-f]{4})|(?<=\\x[\dA-Fa-f]{2})|(?<=\\[bfnrt])`;
const INICIO_DE_NUMERO = String.raw`(?:(?<!\d)|${TRAS_UN_CODIGO})`;
const FIN_DE_NUMERO = String.raw`(?!\d)`;
const INICIO_DE_PALABRA = String.raw`(?:(?<![\p{L}\p{M}\p{N}])|${TRAS_UN_CODIGO})`;
const FIN_DE_PALABRA = String.raw`(?![\p{L}\p{M}\p{N}])`;
const ENTRE_PALABRAS = String.raw`(?:[\s,.+_-]|%20|%2C|%A0|%C2%A0|&nbsp;|&#(?:32|160|x20|xA0);|\\u00[2A]0|\\x[2A]0|\\[nrt])+`;
const ENTRE_MILES = String.raw`(?:[.,\s]|%20|%2C|&nbsp;)?`;
const ATRIBUTOS_NO_ENMASCARABLES = ['id', 'src', 'srcset'];
const CAMPOS_DE_ORIGEN = ['selector', 'variable', 'almacenamiento'] as const;

export type DatoPersonal = DatoDeSesion | 'usuario' | 'contrasena' | 'curso' | 'parteDelNombre';

export interface ValorBuscado extends ExpresionBuscada {
  dato: DatoPersonal;
  detiene: boolean;
}

export interface DireccionLimpia {
  direccion: string;
  restaurar: () => Promise<void>;
}

export interface AnonimizacionDelPortal {
  leerValores: (pagina: Page, paso: string) => Promise<void>;
  anonimizar: (pagina: Page) => Promise<void>;
  limpiarDireccion: (pagina: Page) => Promise<DireccionLimpia>;
  valoresBuscados: () => ValorBuscado[];
  zonasSinCoincidencias: () => string[];
  zonasSinImagenes: () => string[];
}

export interface ValoresConocidos {
  credenciales?: Credenciales;
  curso?: string;
}

export function validarAnonimizacion({
  portal,
  zonas,
  pantallasSinDatos = [],
  valores,
}: AnonimizacionDeclarada): void {
  const origen = `la anonimización del portal «${portal}»`;
  for (const { selector, elementos, textos } of pantallasSinDatos) {
    if (![selector, textos, ...elementos].every((valor) => valor.trim()) || !elementos.length) {
      throw new Error(`${origen} declara una pantalla sin datos incompleta`);
    }
  }
  for (const { selector, texto, atributos = [], imagen } of zonas) {
    if (!selector.trim()) throw new Error(`${origen} declara una zona con «selector» vacío`);
    if (!texto && !imagen && atributos.length === 0) {
      throw new Error(`${origen} no dice qué se enmascara en la zona «${selector}»`);
    }
    const prohibido = atributos.find((atributo) =>
      ATRIBUTOS_NO_ENMASCARABLES.includes(atributo.toLowerCase()),
    );
    if (prohibido) {
      throw new Error(`${origen} no puede enmascarar «${prohibido}» en la zona «${selector}»`);
    }
  }
  for (const valor of valores ?? []) {
    const origenes = CAMPOS_DE_ORIGEN.filter((campo) => campo in valor);
    const [campo] = origenes;
    if (!campo || origenes.length > 1 || !(valor as Record<string, string>)[campo]?.trim()) {
      throw new Error(`${origen} debe declarar un solo origen para el dato «${valor.dato}»`);
    }
  }
}

export function prepararAnonimizacion(
  declarada: AnonimizacionDeclarada | undefined,
  { credenciales, curso }: ValoresConocidos,
  avisar: (mensaje: string) => void = () => {},
): AnonimizacionDelPortal {
  if (!declarada) return SIN_ANONIMIZAR;
  const { portal, zonas, pantallasSinDatos = [], valores = [] } = declarada;
  const coincidencias = zonas.map(() => ({ elementos: 0, imagenes: 0 }));
  const marcosAvisados = new WeakSet<Frame>();
  const conocidos = new Map<DatoPersonal, Set<string>>();
  let buscados: ValorBuscado[] = [];

  const agregar = (dato: DatoPersonal, valor: string | undefined) => {
    if (!valor?.trim() || enmascarar(valor) === valor) return;
    if (dato === 'nombre' && quedoEnmascaradoEnParte(valor)) return;
    const delDato = conocidos.get(dato) ?? new Set();
    if (delDato.has(valor)) return;
    conocidos.set(dato, delDato.add(valor));
    buscados = [...conocidos].flatMap(([otro, textos]) =>
      [...textos].flatMap((texto) => prepararBusqueda(otro, texto)),
    );
    buscados.sort(
      (a, b) =>
        Number(b.detiene) - Number(a.detiene) ||
        b.expresion.source.length - a.expresion.source.length,
    );
  };
  agregar('usuario', credenciales?.usuario);
  agregar('contrasena', credenciales?.contrasena);
  agregar('curso', curso);

  return {
    async leerValores(pagina, paso) {
      const leidos = await conLimite(
        pagina.evaluate(leerEnLaPagina, valores as OrigenDelValor[]),
        LIMITE_DE_LECTURA,
      );
      for (const [indice, { dato }] of valores.entries()) {
        agregar(dato, leidos[indice]?.replace(/\s+/g, ' ').trim());
      }
      const faltante = valores.find(({ dato }) => !conocidos.has(dato));
      if (faltante) {
        throw new Error(
          `no se pudo leer el dato «${NOMBRES_DE_DATOS[faltante.dato]}» del portal «${portal}» en el paso ${paso}, y sin él no se puede comprobar la anonimización`,
        );
      }
    },

    async anonimizar(pagina) {
      await exigirPantallasSinDatos(pagina, portal, pantallasSinDatos);
      const expresiones = buscados.map(({ expresion, esNumero }) => ({ expresion, esNumero }));
      const { porZona, marcosOmitidos } = await anonimizarCaptura(pagina, { zonas, expresiones });
      for (const [zona, { elementos, imagenes }] of porZona.entries()) {
        coincidencias[zona]!.elementos += elementos;
        coincidencias[zona]!.imagenes += imagenes;
      }
      for (const marco of marcosOmitidos) {
        if (marcosAvisados.has(marco)) continue;
        marcosAvisados.add(marco);
        avisar('se omitió un marco que no llegó a cargar su contenido');
      }
    },

    limpiarDireccion: (pagina) => limpiarDireccion(pagina, buscados),
    valoresBuscados: () => buscados,
    zonasSinCoincidencias: () =>
      zonas
        .filter((_, zona) => coincidencias[zona]!.elementos === 0)
        .map(({ selector }) => selector),
    zonasSinImagenes: () =>
      zonas
        .filter(({ imagen }, zona) => {
          const { elementos, imagenes } = coincidencias[zona]!;
          return imagen && elementos > 0 && imagenes === 0;
        })
        .map(({ selector }) => selector),
  };
}

async function exigirPantallasSinDatos(
  pagina: Page,
  portal: string,
  pantallas: PantallaSinDatos[],
): Promise<void> {
  if (pantallas.length === 0) return;
  const hallazgo = await conLimite(
    pagina.evaluate(buscarContenidoDesconocido, pantallas),
    LIMITE_POR_MARCO,
  );
  if (!hallazgo) return;
  throw new Error(
    `el portal «${portal}» muestra contenido que ninguna zona cubre: ${hallazgo}. El paso no se guarda: falta declarar su zona de anonimización`,
  );
}

function buscarContenidoDesconocido(pantallas: PantallaSinDatos[]): string | undefined {
  for (const { selector, elementos, textos } of pantallas) {
    const admitido = new RegExp(`^(?:${textos})$`, 'u');
    for (const pantalla of document.querySelectorAll(selector)) {
      const conocidos = new Set(
        elementos.flatMap((relativo) => [...pantalla.querySelectorAll(`:scope ${relativo}`)]),
      );
      const otro = [...pantalla.querySelectorAll('*')].find((elemento) => !conocidos.has(elemento));
      if (otro) return `un elemento «${otro.localName}» en «${selector}»`;
      const recorrido = document.createTreeWalker(pantalla, NodeFilter.SHOW_TEXT);
      while (recorrido.nextNode()) {
        const texto = recorrido.currentNode.nodeValue!.replace(/\s+/g, ' ').trim();
        if (texto && !admitido.test(texto)) return `un texto en «${selector}»`;
      }
    }
  }
  return undefined;
}

const SIN_ANONIMIZAR: AnonimizacionDelPortal = {
  leerValores: async () => {},
  anonimizar: async () => {},
  limpiarDireccion: async (pagina) => ({ direccion: pagina.url(), restaurar: async () => {} }),
  valoresBuscados: () => [],
  zonasSinCoincidencias: () => [],
  zonasSinImagenes: () => [],
};

export const NOMBRES_DE_DATOS: Record<DatoPersonal, string> = {
  usuario: 'usuario',
  contrasena: 'contraseña',
  curso: 'identificador del curso',
  nombre: 'nombre completo',
  parteDelNombre: 'parte del nombre',
  identificador: 'identificador de usuario',
  claveDeSesion: 'clave de sesión',
  documento: 'documento',
  correo: 'correo',
};

export function enmascarar(texto: string): string {
  return texto.replace(
    /&(?:nbsp|amp|quot|lt|gt|apos);|&(?:[a-z]{1,2}(?:acute|grave|circ|uml|tilde|ring|cedil|slash)|#\d+|#x[\da-f]+);|%[\da-f]{2}|\\u[\da-f]{4}|\\x[\da-f]{2}|[\p{L}\p{M}\p{N}]/giu,
    (parte: string): string => {
      if (/^&(?:nbsp|amp|quot|lt|gt|apos);$/i.test(parte)) return parte;
      if (parte.startsWith('&')) return '&#120;';
      if (parte.startsWith('%')) return '%30';
      if (parte.startsWith('\\u')) return '\\u0078';
      if (parte.startsWith('\\x')) return '\\x78';
      const caracter = /\p{N}/u.test(parte) ? '0' : /\p{Lu}/u.test(parte) ? 'X' : 'x';
      return caracter.repeat(parte.length);
    },
  );
}

export function prepararBusqueda(dato: DatoPersonal, valor: string): ValorBuscado[] {
  if (dato === 'nombre') return prepararNombre(valor);
  const esSecreto = dato === 'contrasena' || dato === 'claveDeSesion';
  const numero = esSecreto ? valor : valor.replace(/[.,\s]/g, '');
  const esNumero = /^\d+$/.test(numero);
  const expresion = esNumero
    ? prepararNumero(numero, numero !== valor || (!esSecreto && tieneMiles(numero)))
    : prepararTexto(valor, esSecreto);
  return [{ dato, expresion, esNumero, detiene: true }];
}

function tieneMiles(numero: string): boolean {
  return numero.length >= CIFRAS_CON_SEPARADOR_DE_MILES;
}

function prepararNumero(numero: string, admiteSeparadores: boolean): RegExp {
  const cifras = admiteSeparadores
    ? numero.replace(/\B(?=(?:\d{3})+$)/g, () => ENTRE_MILES)
    : numero;
  return new RegExp(INICIO_DE_NUMERO + cifras + FIN_DE_NUMERO, 'gu');
}

function prepararTexto(valor: string, esSecreto: boolean): RegExp {
  const formas = reunirFormas(valor).map(escapar).join('|');
  return esSecreto
    ? new RegExp(formas, 'gu')
    : new RegExp(`${INICIO_DE_PALABRA}(?:${formas})${FIN_DE_PALABRA}`, 'giu');
}

function prepararNombre(nombre: string): ValorBuscado[] {
  const palabras = separarPalabras(nombre);
  const ordenes = palabras.map((_, corte) =>
    [...palabras.slice(corte), ...palabras.slice(0, corte)].map(patronDePalabra),
  );
  const completo = ordenes.map((orden) => orden.join(ENTRE_PALABRAS)).join('|');
  const partes = new Set(palabras.map(quitarTildes).filter(esParteDelNombre));
  return [
    { dato: 'nombre', expresion: comoPalabra(completo), esNumero: false, detiene: true },
    ...[...partes].map((parte) => ({
      dato: 'parteDelNombre' as const,
      expresion: comoPalabra(patronDePalabra(parte)),
      esNumero: false,
      detiene: false,
    })),
  ];
}

function separarPalabras(nombre: string): string[] {
  return nombre.split(/[\s,-]+/).filter((palabra) => /\p{L}/u.test(palabra));
}

function esParteDelNombre(palabra: string): boolean {
  return palabra.length >= LARGO_MINIMO_DE_PARTE && !PARTICULAS.includes(palabra);
}

function quedoEnmascaradoEnParte(nombre: string): boolean {
  const partes = separarPalabras(nombre).filter((palabra) =>
    esParteDelNombre(quitarTildes(palabra)),
  );
  return partes.length > 0 && partes.every((parte) => enmascarar(parte) === parte);
}

function comoPalabra(patron: string): RegExp {
  return new RegExp(`${INICIO_DE_PALABRA}(?:${patron})${FIN_DE_PALABRA}`, 'giu');
}

function patronDePalabra(palabra: string): string {
  return quitarTildes(palabra).replace(/./gsu, (letra) => {
    const variantes = VARIANTES_DE_LETRA[letra];
    if (variantes) return String.raw`(?:[${variantes}]\p{M}*|${LETRA_CODIFICADA})`;
    return escapar(letra) + (/\p{L}/u.test(letra) ? String.raw`\p{M}*` : '');
  });
}

function quitarTildes(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function reunirFormas(valor: string): string[] {
  const enDireccion = encodeURIComponent(valor);
  const enHtml = valor.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const formas = [
    valor,
    enDireccion,
    enDireccion.replaceAll('%20', '+'),
    new URLSearchParams({ v: valor }).toString().slice(2),
    JSON.stringify(valor).slice(1, -1),
    enHtml,
    enHtml.replaceAll('"', '&quot;'),
    valor.replaceAll('&', '&amp;').replaceAll('"', '&quot;'),
  ];
  return [...new Set(formas)].sort((a, b) => b.length - a.length);
}

function escapar(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

function leerEnLaPagina(origenes: OrigenDelValor[]): (string | null)[] {
  const leer = (origen: OrigenDelValor): unknown => {
    if ('almacenamiento' in origen) {
      const guardado = localStorage.getItem(origen.almacenamiento);
      return guardado?.startsWith('"') ? JSON.parse(guardado) : guardado;
    }
    if ('variable' in origen) {
      return origen.variable
        .split('.')
        .reduce<unknown>((valor, campo) => (valor as Record<string, unknown>)?.[campo], window);
    }
    const elemento = document.querySelector(origen.selector);
    return origen.atributo ? elemento?.getAttribute(origen.atributo) : elemento?.textContent;
  };
  return origenes.map((origen) => {
    const valor = leer(origen);
    return typeof valor === 'string' || typeof valor === 'number' ? String(valor) : null;
  });
}

async function limpiarDireccion(pagina: Page, buscados: ValorBuscado[]): Promise<DireccionLimpia> {
  const original = pagina.url();
  const { origin, pathname, protocol } = new URL(original);
  if (!/^https?:$/.test(protocol)) return { direccion: original, restaurar: async () => {} };
  const ruta = buscados.reduce(
    (actual, { expresion }) => actual.replace(expresion, enmascarar),
    pathname,
  );
  const limpia = origin + ruta;
  await cambiarDireccion(pagina, original, limpia);
  return {
    direccion: limpia,
    restaurar: () => cambiarDireccion(pagina, limpia, original).catch(() => {}),
  };
}

async function cambiarDireccion(pagina: Page, actual: string, nueva: string): Promise<void> {
  if (actual === nueva) return;
  const cambio = pagina.evaluate(
    ([esperada, destino]) => {
      if (location.href === esperada) history.replaceState(history.state, '', destino);
    },
    [actual, nueva] as const,
  );
  await conLimite(cambio, LIMITE_DE_LA_DIRECCION);
}
