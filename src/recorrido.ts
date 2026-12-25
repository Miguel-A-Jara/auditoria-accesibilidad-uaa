import { setTimeout as pausar } from 'node:timers/promises';
import type { Page } from 'playwright';
import type { Flujo, Paso } from './tipos.ts';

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
  if (accion.tipo !== 'navegar') {
    throw new Error(`no implementado: T-05 (acción «${accion.tipo}» del paso ${paso.id})`);
  }

  const respuesta = await pagina.goto(accion.direccion, { waitUntil: 'load' });
  if (respuesta && !respuesta.ok()) {
    throw new Error(`el paso ${paso.id} respondió con el código HTTP ${respuesta.status()}`);
  }

  await pagina.locator('body').waitFor({ state: 'visible' });
  if (paso.esperar?.selector) {
    await pagina.locator(paso.esperar.selector).first().waitFor({ state: 'visible' });
  }
  if (paso.esperar?.milisegundos) await pausar(paso.esperar.milisegundos);
}
