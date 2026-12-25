import { AxeBuilder } from '@axe-core/playwright';
import type { AxeResults, NodeResult, Result, SerialFrameSelector } from 'axe-core';
import type { Locator, Page } from 'playwright';
import type { ComponenteDeclarado, Nivel, Severidad, Violacion } from './tipos.ts';

export const ETIQUETAS_AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const ETIQUETAS_NIVEL_A = ['wcag2a', 'wcag21a'];
const ETIQUETAS_NIVEL_AA = ['wcag2aa', 'wcag21aa', 'wcag22aa'];

const SEVERIDADES: Record<NonNullable<Result['impact']>, Severidad> = {
  critical: 'critica',
  serious: 'grave',
  moderate: 'moderada',
  minor: 'menor',
};

interface ResultadoAuditoria {
  violaciones: Violacion[];
  axeCrudo: AxeResults;
}

type RutaDeSelectores = [string, ...string[]];

export async function auditarEstado(
  pagina: Page,
  componentes: ComponenteDeclarado[] = [],
): Promise<ResultadoAuditoria> {
  const calcularExclusiones = async () => {
    const rutas = await Promise.all(
      componentes.map((componente) =>
        calcularSelectoresUnicos(ubicarElementos(pagina, componente)),
      ),
    );
    return rutas.flat();
  };

  const exclusiones = await calcularExclusiones();
  const constructor = new AxeBuilder({ page: pagina });
  for (const ruta of exclusiones) constructor.exclude(paraAxe(ruta));
  const resultado = await ejecutarAxe(constructor);
  if (JSON.stringify(await calcularExclusiones()) !== JSON.stringify(exclusiones)) {
    throw new Error('los componentes cambiaron de lugar en la página mientras se auditaba');
  }
  return resultado;
}

export async function auditarComponente(
  zona: Locator,
  id: string,
): Promise<ResultadoAuditoria & { zona: string }> {
  const [ruta, otra] = await calcularSelectoresUnicos(zona);
  if (!ruta || otra) throw new Error(`el componente ${id} no corresponde a un solo elemento`);
  const { violaciones, axeCrudo } = await ejecutarAxe(
    new AxeBuilder({ page: zona.page() }).include(paraAxe(ruta)),
  );
  return {
    zona: ruta.join(' >>> '),
    violaciones: violaciones.map((violacion) => ({ ...violacion, componente: id })),
    axeCrudo,
  };
}

async function ejecutarAxe(constructor: AxeBuilder): Promise<ResultadoAuditoria> {
  const axeCrudo = await constructor.withTags(ETIQUETAS_AXE).analyze();
  const violaciones = axeCrudo.violations.flatMap((regla) => {
    const criterio = mapearCriterio(regla);
    return regla.nodes.map((nodo) => ({
      regla: regla.id,
      ...criterio,
      selector: unirSelector(nodo.target),
      fragmentoHtml: nodo.html,
      resumenFalla: nodo.failureSummary ?? '',
    }));
  });
  return { violaciones, axeCrudo };
}

export function mapearCriterio(
  regla: Pick<Result, 'id' | 'tags' | 'impact'>,
): Pick<Violacion, 'criterios' | 'nivel' | 'severidad'> {
  if (!regla.impact) {
    throw new Error(`axe-core no informó la severidad de la regla «${regla.id}»`);
  }

  const criterios = regla.tags.flatMap((etiqueta) => {
    const partes = /^wcag(\d)(\d)(\d{1,2})$/.exec(etiqueta);
    return partes ? [partes.slice(1).join('.')] : [];
  });

  let nivel: Nivel | null = null;
  if (regla.tags.some((etiqueta) => ETIQUETAS_NIVEL_A.includes(etiqueta))) nivel = 'A';
  else if (regla.tags.some((etiqueta) => ETIQUETAS_NIVEL_AA.includes(etiqueta))) nivel = 'AA';

  return { criterios, nivel, severidad: SEVERIDADES[regla.impact] };
}

function unirSelector(destino: NodeResult['target']): string {
  return destino.map((parte) => (Array.isArray(parte) ? parte.join(' >>> ') : parte)).join(' | ');
}

function ubicarElementos(pagina: Page, componente: ComponenteDeclarado): Locator {
  const zona = pagina.locator(componente.zona);
  return componente.tipo === 'carrusel' ? zona.locator(componente.diapositiva) : zona;
}

function paraAxe([primero, segundo, ...resto]: RutaDeSelectores): SerialFrameSelector {
  return segundo === undefined ? primero : { fromShadowDom: [primero, segundo, ...resto] };
}

async function calcularSelectoresUnicos(elementos: Locator): Promise<RutaDeSelectores[]> {
  return elementos.evaluateAll((encontrados) =>
    encontrados.map((elemento) => {
      const tramoHasta = (raiz: Document | ShadowRoot, destino: Element): string => {
        const tramos: string[] = [];
        for (let actual: Element | null = destino; actual; actual = actual.parentElement) {
          const id = actual.id && `#${CSS.escape(actual.id)}`;
          if (id && raiz.querySelectorAll(id).length === 1) return [id, ...tramos].join(' > ');
          const posicion = [...(actual.parentNode?.children ?? [])].indexOf(actual) + 1;
          tramos.unshift(
            actual === document.documentElement
              ? actual.localName
              : `${actual.localName}:nth-child(${posicion})`,
          );
        }
        return [...(raiz instanceof ShadowRoot ? [':host'] : []), ...tramos].join(' > ');
      };

      let raiz = elemento.getRootNode() as Document | ShadowRoot;
      const ruta: [string, ...string[]] = [tramoHasta(raiz, elemento)];
      while (raiz instanceof ShadowRoot) {
        const anfitrion = raiz.host;
        raiz = anfitrion.getRootNode() as Document | ShadowRoot;
        ruta.unshift(tramoHasta(raiz, anfitrion));
      }
      return ruta;
    }),
  );
}
