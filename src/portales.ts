import { setTimeout as pausar } from 'node:timers/promises';
import type { Browser, BrowserContextOptions, Page } from 'playwright';
import { validarAnonimizacion } from './anonimizacion.ts';
import {
  exigirControlPermitido,
  iniciaSesion,
  type PasoPreparado,
  recorrerFlujo,
  reunirProhibidos,
  usaCurso,
  validarFlujo,
} from './recorrido.ts';
import {
  type Cierre,
  type Credenciales,
  prepararSesion,
  type SesionDelPortal,
  validarSesion,
} from './sesion.ts';
import type {
  AnonimizacionDeclarada,
  ControlProhibido,
  Flujo,
  PasoNoAlcanzado,
  Portal,
  SesionDeclarada,
} from './tipos.ts';

export const PORTALES: Portal[] = ['sitio-institucional', 'ecampus', 'uaapp-web', 'portal-pagos'];

export interface PortalPorRecorrer {
  portal: Portal;
  flujos: Flujo[];
  sesion?: SesionDeclarada;
  anonimizacion?: AnonimizacionDeclarada;
}

export interface OpcionesDelPortal {
  contexto: BrowserContextOptions;
  pausaMilisegundos: number;
  credenciales?: Credenciales;
  curso?: string;
  informar: (mensaje: string) => void;
  alOmitir?: (omitido: PasoNoAlcanzado) => void;
}

export interface PasoAlcanzado {
  pagina: Page;
  flujo: Flujo;
  paso: PasoPreparado;
  conSesion: boolean;
  exigirSesionVigente: () => Promise<void>;
}

export function agruparPorPortal(
  flujos: Flujo[],
  sesiones: SesionDeclarada[],
  anonimizaciones: AnonimizacionDeclarada[] = [],
): PortalPorRecorrer[] {
  return PORTALES.flatMap((portal) => {
    const propios = flujos.filter((flujo) => flujo.portal === portal);
    if (propios.length === 0) return [];
    const sesion = sesiones.find((declarada) => declarada.portal === portal);
    const anonimizacion = anonimizaciones.find((declarada) => declarada.portal === portal);
    const flujosEnOrden = propios
      .toSorted(compararFlujos)
      .map((flujo) => agregarProhibidos(flujo, sesion?.controlesProhibidos));
    const grupo = {
      portal,
      flujos: flujosEnOrden,
      ...(sesion && { sesion }),
      ...(anonimizacion && { anonimizacion }),
    };
    validarPortal(grupo);
    return [grupo];
  });
}

export function prepararPrueba(portal: Portal, sesiones: SesionDeclarada[]): PortalPorRecorrer {
  const sesion = sesiones.find((declarada) => declarada.portal === portal);
  if (!sesion) throw errorSinSesion(portal);
  validarSesion(sesion);
  return { portal, flujos: [], sesion };
}

export function requiereSesion({ flujos }: PortalPorRecorrer): boolean {
  return flujos.some((flujo) => flujo.requiereSesion);
}

export function requiereCurso({ flujos }: PortalPorRecorrer): boolean {
  return flujos.some(usaCurso);
}

export async function* recorrerPortal(
  navegador: Browser,
  grupo: PortalPorRecorrer,
  opciones: OpcionesDelPortal,
): AsyncGenerator<PasoAlcanzado> {
  const { portal, flujos } = grupo;
  const { alOmitir, curso, informar, pausaMilisegundos } = opciones;
  const contexto = await navegador.newContext({
    ...opciones.contexto,
    ...(grupo.sesion?.lecturasPermitidas && { serviceWorkers: 'block' }),
  });
  try {
    const pagina = await contexto.newPage();
    const sesion = requiereSesion(grupo) ? abrirSesion(pagina, grupo, opciones) : undefined;
    let terminado = false;
    try {
      for (const [indice, flujo] of flujos.entries()) {
        if (indice > 0) await pausar(pausaMilisegundos);
        informar(
          `Flujo ${flujo.codigo}: ${flujo.nombre}${flujo.provisional ? ' (provisional)' : ''}`,
        );
        if (sesion && flujo.requiereSesion && !iniciaSesion(flujo) && !sesion.estaAbierta()) {
          informar(
            `Inicio de sesión sin auditar en el portal «${portal}», antes de ${flujo.codigo}`,
          );
          await sesion.iniciar([]);
          await pausar(pausaMilisegundos);
        }
        const recursos = {
          informar,
          ...(alOmitir && { alOmitir }),
          ...(curso && { curso }),
          ...(sesion && { sesion }),
        };
        for await (const paso of recorrerFlujo(pagina, flujo, pausaMilisegundos, recursos)) {
          yield {
            pagina,
            flujo,
            paso,
            conSesion: sesion?.estaAbierta() ?? false,
            exigirSesionVigente: async () => sesion?.exigirVigente(paso),
          };
        }
      }
      terminado = true;
    } finally {
      if (sesion) await cerrarSesion(sesion, grupo, opciones, terminado);
      if (terminado) sesion?.exigirSoloLecturas();
    }
  } finally {
    await contexto.close();
  }
}

export async function probarSesion(
  navegador: Browser,
  grupo: PortalPorRecorrer,
  opciones: OpcionesDelPortal,
): Promise<void> {
  const contexto = await navegador.newContext(opciones.contexto);
  try {
    const sesion = abrirSesion(await contexto.newPage(), grupo, opciones);
    let terminado = false;
    let cierre: Cierre;
    try {
      await sesion.iniciar([]);
      opciones.informar(`Sesión iniciada en el portal «${grupo.portal}»`);
      terminado = true;
    } finally {
      cierre = await cerrarSesion(sesion, grupo, opciones, terminado);
    }
    if (cierre !== 'cerrada') {
      throw new Error(
        `la sesión del portal «${grupo.portal}» se inició, pero el portal volvió al inicio de sesión antes de cerrarla`,
      );
    }
  } finally {
    await contexto.close();
  }
}

function abrirSesion(
  pagina: Page,
  { portal, sesion }: PortalPorRecorrer,
  { credenciales, informar }: OpcionesDelPortal,
): SesionDelPortal {
  if (!sesion) throw errorSinSesion(portal);
  if (!credenciales) throw new Error(`faltan las credenciales del portal «${portal}»`);
  return prepararSesion(pagina, sesion, credenciales, informar);
}

async function cerrarSesion(
  sesion: SesionDelPortal,
  { portal, flujos }: PortalPorRecorrer,
  { informar, pausaMilisegundos }: OpcionesDelPortal,
  terminado: boolean,
): Promise<Cierre> {
  try {
    await pausar(pausaMilisegundos);
    const cierre = await sesion.cerrar(flujos.flatMap(prohibidosDe));
    if (cierre !== 'sin sesión') informar(describirCierre(cierre, portal));
    return cierre;
  } catch (error) {
    informar(`Aviso: no se pudo cerrar la sesión del portal «${portal}». Ciérrala a mano`);
    if (terminado) throw error;
    return 'dudosa';
  }
}

function describirCierre(cierre: Exclude<Cierre, 'sin sesión'>, portal: Portal): string {
  if (cierre === 'cerrada') return `Sesión cerrada en el portal «${portal}»`;
  if (cierre === 'perdida') return `La sesión del portal «${portal}» ya no estaba abierta`;
  return `Aviso: la sesión del portal «${portal}» pudo quedar abierta. Revísala a mano`;
}

function validarPortal({ portal, flujos, sesion, anonimizacion }: PortalPorRecorrer): void {
  for (const flujo of flujos) validarFlujo(flujo);
  if (anonimizacion) validarAnonimizacion(anonimizacion);
  if (!flujos.some((flujo) => flujo.requiereSesion)) return;
  if (!sesion) throw errorSinSesion(portal);
  validarSesion(sesion);
  if (!anonimizacion?.valores?.length) {
    throw new Error(
      `el portal «${portal}» no declara en flujos/ de dónde se leen los datos personales de la sesión, así que no se pueden auditar sus flujos con sesión`,
    );
  }

  const conInicio = flujos.filter(iniciaSesion);
  if (conInicio.length > 1) {
    const codigos = conInicio.map(({ codigo }) => codigo).join(', ');
    throw new Error(
      `el portal «${portal}» inicia sesión en más de un flujo (${codigos}) y solo se permite un inicio por ejecución`,
    );
  }
  for (const flujo of conInicio) {
    const indice = flujo.pasos.findIndex(({ accion }) => accion.tipo === 'iniciarSesion');
    const { controlesProhibidos } = reunirProhibidos(flujo, indice);
    exigirControlPermitido(sesion.inicio.enviar, controlesProhibidos);
  }
}

function errorSinSesion(portal: Portal): Error {
  return new Error(
    `el portal «${portal}» no declara su inicio y cierre de sesión en flujos/, así que no se pueden recorrer sus flujos con sesión`,
  );
}

function agregarProhibidos(flujo: Flujo, delPortal: ControlProhibido[] = []): Flujo {
  if (delPortal.length === 0) return flujo;
  return { ...flujo, controlesProhibidos: [...delPortal, ...(flujo.controlesProhibidos ?? [])] };
}

function prohibidosDe({ controlesProhibidos = [], pasos }: Flujo): ControlProhibido[] {
  return [...controlesProhibidos, ...pasos.flatMap((paso) => paso.controlesProhibidos ?? [])];
}

function compararFlujos(a: Flujo, b: Flujo): number {
  return (
    ordenDeSesion(a) - ordenDeSesion(b) || a.codigo.localeCompare(b.codigo, 'es', { numeric: true })
  );
}

function ordenDeSesion(flujo: Flujo): number {
  if (!flujo.requiereSesion) return 0;
  return iniciaSesion(flujo) ? 1 : 2;
}
