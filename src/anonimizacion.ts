import type { Page } from 'playwright';
import { anonimizarCaptura } from './captura.ts';
import { conLimite } from './recorrido.ts';
import type { Credenciales } from './sesion.ts';
import type { AnonimizacionDeclarada, DatoDeSesion, OrigenDelValor } from './tipos.ts';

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
const LETRA_CODIFICADA = String.raw`%C3%[\dA-F]{2}|\\u00[\dA-F]{2}`;
const TRAS_UN_CODIGO = String.raw`(?<=%[\dA-Fa-f]{2})|(?<=\\u[\dA-Fa-f]{4})|(?<=\\[bfnrt])`;
const INICIO_DE_NUMERO = String.raw`(?:(?<!\d)|${TRAS_UN_CODIGO})`;
const FIN_DE_NUMERO = String.raw`(?!\d)`;
const INICIO_DE_PALABRA = String.raw`(?:(?<![\p{L}\p{M}\p{N}])|${TRAS_UN_CODIGO})`;
const FIN_DE_PALABRA = String.raw`(?![\p{L}\p{M}\p{N}])`;
const ENTRE_PALABRAS = String.raw`(?:[\s,.+_-]|%20|%2C|&nbsp;|\\u0020|\\[nrt])+`;
const ENTRE_MILES = String.raw`(?:[.,\s]|%20|%2C|&nbsp;)?`;
const ATRIBUTOS_NO_ENMASCARABLES = ['id', 'src', 'srcset'];
const CAMPOS_DE_ORIGEN = ['selector', 'variable', 'almacenamiento'] as const;

export type DatoPersonal = DatoDeSesion | 'usuario' | 'contrasena' | 'curso' | 'parteDelNombre';

export interface ValorBuscado {
  dato: DatoPersonal;
  expresion: RegExp;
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
}

export interface ValoresConocidos {
  credenciales?: Credenciales;
  curso?: string;
}

export function validarAnonimizacion({ portal, zonas, valores }: AnonimizacionDeclarada): void {
  const origen = `la anonimización del portal «${portal}»`;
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
): AnonimizacionDelPortal {
  if (!declarada) return SIN_ANONIMIZAR;
  const { portal, zonas, valores = [] } = declarada;
  const coincidencias = zonas.map(() => 0);
  const conocidos = new Map<DatoPersonal, Set<string>>();
  let buscados: ValorBuscado[] = [];

  const agregar = (dato: DatoPersonal, valor: string | undefined) => {
    if (!valor?.trim() || enmascarar(valor) === valor) return;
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
      const expresiones = buscados.map(({ expresion }) => expresion);
      const cantidades = await anonimizarCaptura(pagina, { zonas, expresiones });
      for (const [zona, cantidad] of cantidades.entries()) coincidencias[zona]! += cantidad;
    },

    limpiarDireccion: (pagina) => limpiarDireccion(pagina, buscados),
    valoresBuscados: () => buscados,
    zonasSinCoincidencias: () =>
      zonas.filter((_, zona) => coincidencias[zona] === 0).map(({ selector }) => selector),
  };
}

const SIN_ANONIMIZAR: AnonimizacionDelPortal = {
  leerValores: async () => {},
  anonimizar: async () => {},
  limpiarDireccion: async (pagina) => ({ direccion: pagina.url(), restaurar: async () => {} }),
  valoresBuscados: () => [],
  zonasSinCoincidencias: () => [],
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
    /%[\dA-Fa-f]{2}|\\u[\dA-Fa-f]{4}|[\p{L}\p{M}\p{N}]/gu,
    (parte: string): string => {
      if (parte.startsWith('%')) return '%30';
      if (parte.startsWith('\\')) return '\\u0078';
      const caracter = /\p{N}/u.test(parte) ? '0' : /\p{Lu}/u.test(parte) ? 'X' : 'x';
      return caracter.repeat(parte.length);
    },
  );
}

export function prepararBusqueda(dato: DatoPersonal, valor: string): ValorBuscado[] {
  if (dato === 'nombre') return prepararNombre(valor);
  return [{ dato, expresion: prepararExpresion(dato, valor), detiene: true }];
}

function prepararExpresion(dato: DatoPersonal, valor: string): RegExp {
  const esSecreto = dato === 'contrasena' || dato === 'claveDeSesion';
  if (/^\d+$/.test(valor)) {
    const cifras =
      esSecreto || valor.length < CIFRAS_CON_SEPARADOR_DE_MILES
        ? valor
        : valor.replace(/\B(?=(?:\d{3})+$)/g, () => ENTRE_MILES);
    return new RegExp(INICIO_DE_NUMERO + cifras + FIN_DE_NUMERO, 'gu');
  }
  const formas = reunirFormas(valor).map(escapar).join('|');
  return esSecreto
    ? new RegExp(formas, 'gu')
    : new RegExp(`${INICIO_DE_PALABRA}(?:${formas})${FIN_DE_PALABRA}`, 'giu');
}

function prepararNombre(nombre: string): ValorBuscado[] {
  const palabras = nombre.split(/[\s,-]+/).filter((palabra) => /\p{L}/u.test(palabra));
  const ordenes = palabras.map((_, corte) =>
    [...palabras.slice(corte), ...palabras.slice(0, corte)].map(patronDePalabra),
  );
  const completo = ordenes.map((orden) => orden.join(ENTRE_PALABRAS)).join('|');
  const partes = new Set(
    palabras
      .map(quitarTildes)
      .filter((parte) => parte.length >= LARGO_MINIMO_DE_PARTE && !PARTICULAS.includes(parte)),
  );
  return [
    { dato: 'nombre', expresion: comoPalabra(completo), detiene: true },
    ...[...partes].map((parte) => ({
      dato: 'parteDelNombre' as const,
      expresion: comoPalabra(patronDePalabra(parte)),
      detiene: false,
    })),
  ];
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
