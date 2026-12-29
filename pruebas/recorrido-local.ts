import type { Browser, Page } from 'playwright';
import { prepararAnonimizacion } from '../src/anonimizacion.ts';
import { agruparPorPortal, recorrerPortal } from '../src/portales.ts';
import { accionarControl, type PasoPreparado, recorrerCarrusel } from '../src/recorrido.ts';
import type {
  AnonimizacionDeclarada,
  Flujo,
  PasoNoAlcanzado,
  SesionDeclarada,
} from '../src/tipos.ts';
import { CREDENCIALES, CURSO } from './portal-falso.ts';

export const PRIVADO = 'Secreto';
export const NUMERO_PRIVADO = '7391';

export interface PortalDeclarado {
  flujos: Flujo[];
  sesion?: SesionDeclarada;
  anonimizacion: AnonimizacionDeclarada;
}

export interface EstadoLocal {
  paso: string;
  conSesion: boolean;
  html: string;
  camposEscritos: string[];
  componentes: number;
  prohibidosAccionados: string[];
  prohibidosPresentes: number;
}

export interface RecorridoLocal {
  estados: EstadoLocal[];
  pedidos: string[];
  mensajes: string[];
  omitidos: PasoNoAlcanzado[];
  zonasSinCoincidencias: string[];
}

export async function recorrerEnLocal(
  navegador: Browser,
  { flujos, sesion, anonimizacion }: PortalDeclarado,
  responder: (direccion: URL) => string | undefined,
  mensajes: string[] = [],
): Promise<RecorridoLocal> {
  const pedidos: string[] = [];
  const estados: EstadoLocal[] = [];
  const omitidos: PasoNoAlcanzado[] = [];
  const conRespuestasLocales = {
    newContext: async (opciones: Parameters<Browser['newContext']>[0]) => {
      const contexto = await navegador.newContext(opciones);
      contexto.setDefaultTimeout(5_000);
      await contexto.route(/./, async (ruta) => {
        const pedido = ruta.request();
        const direccion = new URL(pedido.url());
        const body = responder(direccion);
        pedidos.push(`${pedido.method()} ${direccion.pathname}${direccion.search}`);
        await (body === undefined
          ? ruta.abort()
          : ruta.fulfill({ contentType: 'text/html; charset=utf-8', body }));
      });
      return contexto;
    },
  } as Browser;

  const valores = { credenciales: CREDENCIALES, curso: CURSO };
  const anonimo = prepararAnonimizacion(anonimizacion, sesion ? valores : {});
  const [grupo] = agruparPorPortal(flujos, sesion ? [sesion] : [], [anonimizacion]);
  const recorrido = recorrerPortal(conRespuestasLocales, grupo!, {
    ...valores,
    contexto: {},
    pausaMilisegundos: 0,
    informar: (mensaje) => mensajes.push(mensaje),
    alOmitir: (omitido) => omitidos.push(omitido),
  });
  for await (const { pagina, paso, conSesion } of recorrido) {
    if (conSesion) await anonimo.leerValores(pagina, paso.id);
    const { restaurar } = await anonimo.limpiarDireccion(pagina);
    await anonimo.anonimizar(pagina);
    const html = await pagina.content();
    await restaurar();
    const camposEscritos = await pagina
      .locator('input')
      .evaluateAll((campos) => campos.map((campo) => (campo as HTMLInputElement).value));
    estados.push({
      paso: paso.id,
      conSesion,
      html,
      camposEscritos: camposEscritos.filter(Boolean),
      componentes: await contarComponentes(pagina, paso),
      ...(await probarProhibidos(pagina, paso)),
    });
  }
  return {
    estados,
    pedidos,
    mensajes,
    omitidos,
    zonasSinCoincidencias: anonimo.zonasSinCoincidencias(),
  };
}

async function contarComponentes(pagina: Page, paso: PasoPreparado): Promise<number> {
  let cantidad = 0;
  for (const componente of paso.componentes ?? []) {
    cantidad +=
      componente.tipo === 'carrusel'
        ? (await recorrerCarrusel(pagina, componente, paso.controlesProhibidos, async () => {}))
            .length
        : await pagina.locator(componente.zona).count();
  }
  return cantidad;
}

async function probarProhibidos(
  pagina: Page,
  paso: PasoPreparado,
): Promise<Pick<EstadoLocal, 'prohibidosAccionados' | 'prohibidosPresentes'>> {
  const prohibidosAccionados: string[] = [];
  const presentes = pagina.locator('[data-prohibido]').filter({ visible: true });
  const marcas = await presentes.evaluateAll((elementos) =>
    elementos.map((elemento) => elemento.getAttribute('data-prohibido')!),
  );
  for (const marca of marcas) {
    const selector = `[data-prohibido="${marca}"]`;
    const control = { selector, posicion: 1, motivo: 'prueba' };
    const rechazo = await accionarControl(pagina, control, paso.controlesProhibidos).then(
      () => 'accionado',
      (error: unknown) => String(error),
    );
    if (!rechazo.includes('está prohibido')) prohibidosAccionados.push(marca);
  }
  return { prohibidosAccionados, prohibidosPresentes: marcas.length };
}
