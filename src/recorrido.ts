import { setTimeout as pausar } from 'node:timers/promises';
import type { Page } from 'playwright';
import type { Flujo, Paso } from './tipos.ts';

export function validarFlujo(flujo: Flujo): void {
  for (const paso of flujo.pasos) exigirSelectorDeRenderizado(paso);
}

export async function* recorrerFlujo(
  pagina: Page,
  flujo: Flujo,
  pausaMilisegundos: number,
): AsyncGenerator<Paso> {
  for (const [indice, paso] of flujo.pasos.entries()) {
    if (indice > 0) await pausar(pausaMilisegundos);
    await ejecutarPaso(pagina, paso);
    yield paso;
    if (paso.ultimoPermitido) return;
  }
}

export async function ejecutarPaso(pagina: Page, paso: Paso): Promise<void> {
  const { accion } = paso;
  const selectorDeRenderizado = exigirSelectorDeRenderizado(paso);
  if (accion.tipo !== 'navegar') {
    throw new Error(`no implementado: T-05 (acción «${accion.tipo}» del paso ${paso.id})`);
  }

  const respuesta = await pagina.goto(accion.direccion, { waitUntil: 'load' });
  if (respuesta && !respuesta.ok()) {
    throw new Error(`el paso ${paso.id} respondió con el código HTTP ${respuesta.status()}`);
  }

  await pagina.locator(selectorDeRenderizado).first().waitFor({ state: 'visible' });
  if (paso.esperar?.milisegundos) await pausar(paso.esperar.milisegundos);
}

function exigirSelectorDeRenderizado(paso: Paso): string {
  const selector = paso.esperar?.selector?.trim();
  if (!selector) {
    throw new Error(
      `el paso ${paso.id} no declara «esperar.selector», la condición que prueba que el estado está renderizado`,
    );
  }
  return selector;
}
