import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import {
  type DatoPersonal,
  enmascarar,
  NOMBRES_DE_DATOS,
  type ValorBuscado,
} from './anonimizacion.ts';
import { PATRONES_DE_CSS } from './captura.ts';

const UBICACIONES_POR_AVISO = 3;
const ARCHIVO_DE_TEXTO = /\.(html|json)$/;
const FECHA_PROPIA = /\d{4}-\d\d-\d\dT\d\d[:-]\d\d[:-]\d\d[.-]\d{3}Z/g;
const CODIGO = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi;
const HOJA_DE_ESTILO = /<style\b[^>]*>[\s\S]*?<\/style>/gi;
const ATRIBUTO = /(?<=\s)([\w-]+)="([^"]*)"/g;
const COLOR_INFORMADO = /(?<=\bcolor: )#[\da-f]{3,8}\b|^#[\da-f]{3,8}$/gi;
const DATOS_INCRUSTADOS = /data:[\w/+.-]+;base64,[\w+/=]+/g;

const PATRONES_GENERALES = [
  {
    tipo: 'correo',
    incluyeCodigo: true,
    expresion:
      /[\p{L}\p{N}._+-]{1,64}(?:@|%40)[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63}){0,4}\.(?!(?:avif|css|gif|jpe?g|js|png|svg|webp)\b)\p{L}{2,}/giu,
  },
  {
    tipo: 'número largo',
    incluyeCodigo: false,
    expresion:
      /(?<!\p{N}[\p{L}\p{N}]{0,20}|\p{N}[.,])(?:\d{6,}|\+\d[\d\s().-]{6,}\d)(?![\p{L}\p{N}])/gu,
  },
  {
    tipo: 'monto',
    incluyeCodigo: false,
    expresion:
      /(?<![\p{N}.,])[1-9]\d{0,2}(?:[.,]\d{3})+(?![\p{L}\p{N}%])|(?:\bGs\.?|₲|\bUSD|US\$)\s*[1-9][\d.,]*/gu,
  },
];

export interface Advertencia {
  tipo: string;
  archivo: string;
  cantidad: number;
  ubicaciones: string[];
}

interface Fragmento {
  texto: string;
  ubicar: (posicion: number) => string;
}

export async function verificarEstado(
  carpeta: string,
  buscados: ValorBuscado[],
): Promise<Advertencia[]> {
  const encontrados = new Set<string>();
  const advertencias: Advertencia[] = [];
  for (const archivo of await listarArchivos(carpeta)) {
    const fragmentos = separar(archivo, await readFile(join(carpeta, archivo), 'utf8'));
    const sinMedidas = fragmentos.map(quitarMedidas);
    for (const { dato, expresion, esNumero, detiene } of buscados) {
      const ubicaciones = buscar(esNumero ? sinMedidas : fragmentos, expresion);
      if (ubicaciones.length === 0) continue;
      if (detiene) encontrados.add(`${NOMBRES_DE_DATOS[dato]} en ${archivo}`);
      else agregarAdvertencia(advertencias, nombrar(dato), archivo, ubicaciones);
    }
    const sinCodigo = sinMedidas.map(quitarCodigo);
    for (const { tipo, incluyeCodigo, expresion } of PATRONES_GENERALES) {
      const ubicaciones = buscar(incluyeCodigo ? fragmentos : sinCodigo, expresion);
      if (ubicaciones.length > 0) agregarAdvertencia(advertencias, tipo, archivo, ubicaciones);
    }
  }
  if (encontrados.size > 0) {
    throw new Error(
      `quedaron datos de la sesión sin anonimizar y el estado no se conserva: ${[...encontrados].join('; ')}`,
    );
  }
  return advertencias;
}

export function describirAdvertencia({
  tipo,
  archivo,
  cantidad,
  ubicaciones,
}: Advertencia): string {
  const resto = cantidad > ubicaciones.length ? ' y otras' : '';
  return `posible dato personal, ${tipo}: ${cantidad} en ${archivo} (${ubicaciones.join(', ')}${resto})`;
}

function nombrar(dato: DatoPersonal): string {
  return NOMBRES_DE_DATOS[dato];
}

function agregarAdvertencia(
  advertencias: Advertencia[],
  tipo: string,
  archivo: string,
  ubicaciones: string[],
): void {
  const anterior = advertencias.find((otra) => otra.tipo === tipo && otra.archivo === archivo);
  const distintas = [...new Set([...(anterior?.ubicaciones ?? []), ...ubicaciones])];
  const actual = {
    tipo,
    archivo,
    cantidad: (anterior?.cantidad ?? 0) + ubicaciones.length,
    ubicaciones: distintas.slice(0, UBICACIONES_POR_AVISO),
  };
  if (anterior) Object.assign(anterior, actual);
  else advertencias.push(actual);
}

async function listarArchivos(carpeta: string): Promise<string[]> {
  const entradas = await readdir(carpeta, { recursive: true, withFileTypes: true });
  return entradas
    .filter((entrada) => entrada.isFile() && ARCHIVO_DE_TEXTO.test(entrada.name))
    .map((entrada) => relative(carpeta, join(entrada.parentPath, entrada.name)))
    .sort();
}

function separar(archivo: string, contenido: string): Fragmento[] {
  if (archivo.endsWith('.json')) return reunirTextos(JSON.parse(contenido), '');
  return [
    {
      texto: contenido,
      ubicar: (posicion) => `línea ${contenido.slice(0, posicion).split('\n').length}`,
    },
  ];
}

function reunirTextos(valor: unknown, ruta: string): Fragmento[] {
  if (typeof valor === 'string') {
    return [{ texto: valor.replace(FECHA_PROPIA, ''), ubicar: () => ruta }];
  }
  if (Array.isArray(valor)) {
    return valor.flatMap((elemento, indice) => reunirTextos(elemento, `${ruta}[${indice}]`));
  }
  if (typeof valor !== 'object' || valor === null) return [];
  return Object.entries(valor).flatMap(([campo, contenido]) =>
    reunirTextos(contenido, ruta ? `${ruta}.${campo}` : campo),
  );
}

function borrar(texto: string): string {
  return texto.replace(/[^\n]/g, ' ');
}

function borrarMedidas(css: string): string {
  return css.replaceAll('&quot;', '      ').replace(PATRONES_DE_CSS.medidas, (medida) =>
    medida
      .split(PATRONES_DE_CSS.direccion)
      .map((parte, indice) => (indice % 2 === 1 ? parte : borrar(parte)))
      .join(''),
  );
}

function quitarMedidas({ texto, ubicar }: Fragmento): Fragmento {
  return {
    texto: texto
      .replace(HOJA_DE_ESTILO, borrarMedidas)
      .replace(ATRIBUTO, (atributo: string, nombre: string, valor: string) => {
        if (nombre === 'style') return `style="${borrarMedidas(valor)}"`;
        return PATRONES_DE_CSS.atributos.test(nombre) ? borrar(atributo) : atributo;
      })
      .replace(COLOR_INFORMADO, borrar),
    ubicar,
  };
}

function quitarCodigo({ texto, ubicar }: Fragmento): Fragmento {
  return {
    texto: texto.replace(CODIGO, borrar).replace(DATOS_INCRUSTADOS, borrar),
    ubicar,
  };
}

function buscar(fragmentos: Fragmento[], expresion: RegExp): string[] {
  return fragmentos.flatMap(({ texto, ubicar }) =>
    [...texto.matchAll(expresion)]
      .filter(([encontrado]) => enmascarar(encontrado) !== encontrado)
      .map(({ index }) => ubicar(index)),
  );
}
