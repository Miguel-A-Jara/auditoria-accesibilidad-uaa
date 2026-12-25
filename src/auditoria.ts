import { AxeBuilder } from '@axe-core/playwright';
import type { AxeResults, NodeResult, Result } from 'axe-core';
import type { Page } from 'playwright';
import type { Nivel, Severidad, Violacion } from './tipos.ts';

/** Reglas de niveles A y AA de las Pautas 2.2, que incluyen las de 2.0 y 2.1. */
export const ETIQUETAS_AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const ETIQUETAS_NIVEL_A = ['wcag2a', 'wcag21a'];
const ETIQUETAS_NIVEL_AA = ['wcag2aa', 'wcag21aa', 'wcag22aa'];

const SEVERIDADES: Record<NonNullable<Result['impact']>, Severidad> = {
  critical: 'critica',
  serious: 'grave',
  moderate: 'moderada',
  minor: 'menor',
};

/**
 * Ejecuta axe-core sobre el estado actual. Devuelve las violaciones, una por
 * nodo afectado, y la salida completa de axe-core sin transformar.
 */
export async function auditarEstado(
  pagina: Page,
): Promise<{ violaciones: Violacion[]; axeCrudo: AxeResults }> {
  const axeCrudo = await new AxeBuilder({ page: pagina }).withTags(ETIQUETAS_AXE).analyze();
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

/**
 * Traduce una regla de axe-core a sus criterios de éxito, su nivel y su
 * severidad. Los criterios vienen en las etiquetas: 'wcag1410' es el 1.4.10.
 */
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

/**
 * axe-core entrega el selector como lista: un elemento por cada marco (iframe)
 * atravesado y, dentro de cada uno, otra lista si hay árbol en la sombra
 * (shadow DOM). Lo habitual es un único selector, que queda igual.
 */
function unirSelector(destino: NodeResult['target']): string {
  return destino.map((parte) => (Array.isArray(parte) ? parte.join(' >>> ') : parte)).join(' | ');
}
