import { AxeBuilder } from '@axe-core/playwright';
import type { AxeResults, NodeResult, Result } from 'axe-core';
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

export async function auditarEstado(
  pagina: Page,
  componentes: ComponenteDeclarado[] = [],
): Promise<ResultadoAuditoria> {
  const constructor = new AxeBuilder({ page: pagina });
  for (const componente of componentes) constructor.exclude(selectorDeElementos(componente));
  return ejecutarAxe(constructor);
}

export async function auditarComponente(
  zona: Locator,
  id: string,
): Promise<ResultadoAuditoria & { zona: string }> {
  const selector = await calcularSelectorUnico(zona);
  const { violaciones, axeCrudo } = await ejecutarAxe(
    new AxeBuilder({ page: zona.page() }).include(selector),
  );
  return {
    zona: selector,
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

function selectorDeElementos(componente: ComponenteDeclarado): string {
  return componente.tipo === 'carrusel'
    ? `:is(${componente.zona}) :is(${componente.diapositiva})`
    : componente.zona;
}

async function calcularSelectorUnico(zona: Locator): Promise<string> {
  return zona.evaluate((elemento) => {
    const tramos: string[] = [];
    for (let actual: Element | null = elemento; actual; actual = actual.parentElement) {
      const id = actual.id && `#${CSS.escape(actual.id)}`;
      if (id && document.querySelectorAll(id).length === 1) {
        tramos.unshift(id);
        break;
      }
      const posicion = [...(actual.parentElement?.children ?? [actual])].indexOf(actual) + 1;
      tramos.unshift(
        actual.parentElement ? `${actual.localName}:nth-child(${posicion})` : actual.localName,
      );
    }
    return tramos.join(' > ');
  });
}
