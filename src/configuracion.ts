import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { setTimeout as esperar } from 'node:timers/promises';
import { parseEnv } from 'node:util';
import { z } from 'zod';

const ESQUEMA = z.object({
  UAA_USUARIO: z.string().trim().min(1, 'está vacía'),
  UAA_CONTRASENA: z.string().min(1, 'está vacía'),
  UAA_CURSO_ID: z
    .string()
    .trim()
    .regex(/^\d+$/, 'debe ser el número que identifica al curso en la dirección'),
});

const PREGUNTAS: Record<Variable, { texto: string; oculta: boolean }> = {
  UAA_USUARIO: { texto: 'Usuario de los portales', oculta: false },
  UAA_CONTRASENA: { texto: 'Contraseña de los portales (no se muestra)', oculta: true },
  UAA_CURSO_ID: { texto: 'Número del curso de eCampus', oculta: false },
};

const ESPERA_DE_LO_PEGADO = 50;

export type Variable = keyof z.infer<typeof ESQUEMA>;
export type Configuracion = Partial<z.infer<typeof ESQUEMA>>;

export interface Terminal {
  entrada: NodeJS.ReadableStream;
  salida: NodeJS.WritableStream;
  esInteractiva: boolean;
}

export async function leerConfiguracion(
  necesarias: Variable[],
  archivo: string,
  terminal: Terminal,
  entorno: NodeJS.ProcessEnv = process.env,
): Promise<Configuracion> {
  if (necesarias.length === 0) return {};
  const declaradas = { ...(await leerArchivo(archivo)), ...descartarVacias(entorno) };
  const valores: Partial<Record<Variable, string>> = {};
  for (const variable of necesarias) valores[variable] = declaradas[variable];

  const faltantes = necesarias.filter((variable) => !valores[variable]?.trim());
  if (faltantes.length > 0) {
    if (!terminal.esInteractiva) {
      throw new Error(`faltan variables en el archivo .env: ${faltantes.join(', ')}`);
    }
    Object.assign(valores, await preguntar(faltantes, terminal));
  }
  return validar(necesarias, valores);
}

export function ocultarValores(texto: string, configuracion: Configuracion): string {
  return Object.entries(configuracion)
    .flatMap(([variable, valor]) =>
      [valor, encodeURIComponent(valor), JSON.stringify(valor).slice(1, -1)].map((forma) => ({
        variable,
        forma,
      })),
    )
    .sort((a, b) => b.forma.length - a.forma.length)
    .reduce((oculto, { variable, forma }) => oculto.replaceAll(forma, `[${variable}]`), texto);
}

function validar(
  necesarias: Variable[],
  valores: Partial<Record<Variable, string>>,
): Configuracion {
  const { success, data, error } = ESQUEMA.partial().safeParse(valores);
  if (success) return data;
  const problemas = necesarias.flatMap((variable) =>
    error.issues
      .filter(({ path }) => path[0] === variable)
      .map(({ message }) => `${variable} ${message}`),
  );
  throw new Error(`la configuración no es válida: ${problemas.join('; ')}`);
}

async function leerArchivo(archivo: string): Promise<NodeJS.Dict<string>> {
  try {
    return parseEnv(await readFile(archivo, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw new Error('no se pudo leer el archivo .env');
  }
}

function descartarVacias(entorno: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(entorno).filter(([, valor]) => valor?.trim()));
}

async function preguntar(
  faltantes: Variable[],
  { entrada, salida }: Terminal,
): Promise<Partial<Record<Variable, string>>> {
  let mostrar = false;
  const eco = new Writable({
    write(trozo, _codificacion, listo) {
      if (mostrar) salida.write(trozo);
      listo();
    },
  });
  const cancelacion = new AbortController();
  const { signal } = cancelacion;
  const lector = createInterface({ input: entrada, output: eco, terminal: true, historySize: 0 });
  lector.once('close', () => cancelacion.abort());
  lector.on('line', () => (mostrar = false));

  salida.write(
    'Faltan datos en el archivo .env. Se usan solo en esta ejecución y no se guardan.\n',
  );
  const respuestas: Partial<Record<Variable, string>> = {};
  try {
    for (const variable of faltantes) {
      const { texto, oculta } = PREGUNTAS[variable];
      await esperar(ESPERA_DE_LO_PEGADO, undefined, { signal });
      lector.write(null, { ctrl: true, name: 'u' });

      const respuesta = once(lector, 'line', { signal }) as Promise<[string]>;
      mostrar = true;
      lector.setPrompt(`${texto}: `);
      lector.prompt();
      mostrar = !oculta;
      [respuestas[variable]] = await respuesta;
      if (oculta) salida.write('\n');
    }
  } catch {
    salida.write('\n');
    throw new Error('se canceló la carga de los datos que faltan');
  } finally {
    lector.close();
  }
  return respuestas;
}
