import { type Browser, chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { anonimizacion, flujos } from '../flujos/sitio-institucional.ts';
import {
  NUMERO_PRIVADO,
  PRIVADO,
  type RecorridoLocal,
  recorrerEnLocal,
} from './recorrido-local.ts';

const CORREO = `<a href="mailto:${PRIVADO}@portal.test">${PRIVADO}@portal.test</a>`;
const WHATSAPP = `<a href="https://wa.me/${NUMERO_PRIVADO}?text=Hola%20${PRIVADO}">(${NUMERO_PRIVADO})</a>`;
const ATENCION = `<main>
  <aside class="uaa-page-side-panel"><p class="uaa-page-eyebrow">Atención</p>
    <p class="mb-2">Contacto: ${PRIVADO}</p><p class="mb-2">Correo: ${CORREO}</p>
    <p class="mb-2">Horario: 08:00 a 20:00</p></aside>
  <article class="uaa-contact-card"><p class="uaa-contact-card__label">Biblioteca</p>
    <p class="uaa-contact-card__value">${CORREO} / ${WHATSAPP} (${PRIVADO})</p></article>
  <div class="uaa-faculty-schedule-item"><h4>${PRIVADO} - ${PRIVADO}@portal.test</h4>
    <table><thead><tr><th>Lunes</th><th>Móvil</th><th>Interno</th></tr></thead>
      <tbody><tr><td>07:30 - 12:00</td><td>${WHATSAPP}</td><td>${NUMERO_PRIVADO}</td></tr></tbody></table></div>
  </main>`;

describe('zonas de T2-02, con una página local que la imita', () => {
  let navegador: Browser;
  let recorrido: RecorridoLocal;

  beforeAll(async () => {
    navegador = await chromium.launch({ channel: 'chromium' });
    const tramites = flujos.find(({ codigo }) => codigo === 'T2')!;
    const pasos = tramites.pasos.filter(({ id }) => id === 'T2-02');
    recorrido = await recorrerEnLocal(
      navegador,
      { flujos: [{ ...tramites, pasos }], anonimizacion },
      ({ pathname }) => (pathname === '/atencion-alumnos' ? ATENCION : undefined),
    );
  }, 60_000);

  afterAll(async () => {
    await navegador.close();
  });

  it('no deja nombres, correos ni teléfonos en los textos ni en los enlaces', () => {
    const [{ html, conSesion }] = recorrido.estados as [RecorridoLocal['estados'][number]];
    expect(conSesion).toBe(false);
    expect(html).not.toContain(PRIVADO);
    expect(html).not.toContain(NUMERO_PRIVADO);
  });

  it('conserva el tipo de cada enlace y lo que no es un dato personal', () => {
    const [{ html }] = recorrido.estados as [RecorridoLocal['estados'][number]];
    expect(html.match(/href="mailto:/g)).toHaveLength(2);
    expect(html.match(/href="https:\/\/wa\.me\//g)).toHaveLength(2);
    for (const texto of ['Biblioteca', 'Horario: 08:00 a 20:00', '07:30 - 12:00']) {
      expect(html).toContain(texto);
    }
  });

  it('usa todas las zonas declaradas', () => {
    expect(recorrido.zonasSinCoincidencias).toEqual([]);
  });
});
