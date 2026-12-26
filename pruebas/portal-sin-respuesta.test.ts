import { chromium } from 'playwright';
import { expect, it } from 'vite-plus/test';
import { recorrerFlujo } from '../src/recorrido.ts';
import { prepararSesion } from '../src/sesion.ts';
import { abrirPortalFalso, CREDENCIALES, declararFlujos, declararSesion } from './portal-falso.ts';

it('no se queda esperando si el portal deja de responder en un paso con sesión', async () => {
  const portal = await abrirPortalFalso();
  const navegador = await chromium.launch({ channel: 'chromium' });
  try {
    const pagina = await navegador.newPage();
    pagina.setDefaultTimeout(1000);
    portal.mostrarEnLasNotas('<a href="/sin-respuesta">Seguir</a>');
    const { notas } = declararFlujos(portal.origen);
    notas.pasos.push({
      id: 'P5-02',
      descripcion: 'Pantalla que no llega',
      accion: { tipo: 'clic', rol: 'link', nombre: 'Seguir' },
      esperar: { selector: '#otra' },
    });

    const sesion = prepararSesion(pagina, declararSesion(portal.origen), CREDENCIALES);
    await sesion.iniciar([]);
    const recorrido = recorrerFlujo(pagina, notas, 0, { sesion });
    await recorrido.next();
    await expect(recorrido.next()).rejects.toThrow('no respondió en el paso P5-02');
    expect(await sesion.cerrar([])).toBe('cerrada');
    expect(portal.sesiones.size).toBe(0);
  } finally {
    await navegador.close();
    await portal.cerrar();
  }
}, 20_000);
