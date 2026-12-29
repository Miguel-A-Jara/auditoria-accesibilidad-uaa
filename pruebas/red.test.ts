import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vite-plus/test';
import { permitirSoloLecturas } from '../src/red.ts';

const servidores: Server[] = [];
let navegador: Browser;

beforeAll(async () => {
  navegador = await chromium.launch({ channel: 'chromium' });
});

afterAll(async () => {
  await navegador?.close();
  for (const servidor of servidores) {
    servidor.close();
    servidor.closeAllConnections();
  }
});

async function servir(responder: RequestListener): Promise<string> {
  const servidor = createServer(responder);
  servidores.push(servidor);
  await new Promise<void>((listo) => {
    servidor.listen(0, '127.0.0.1', listo);
  });
  return `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
}

test('una redirección a una dirección no permitida no se corta, pero se detecta', async () => {
  const pedidosAjenos: string[] = [];
  const ajeno = await servir((pedido, respuesta) => {
    pedidosAjenos.push(`${pedido.method} ${pedido.url}`);
    respuesta.end();
  });
  const portal = await servir((pedido, respuesta) => {
    if (pedido.url === '/salta')
      respuesta.writeHead(302, { location: `${ajeno}/destino?id=48213` });
    respuesta.end();
  });
  const contexto = await navegador.newContext();
  const comprobar = await permitirSoloLecturas(contexto, [`${portal}/`]);
  const pagina = await contexto.newPage();

  await pagina.goto(`${portal}/`);
  expect(comprobar).not.toThrow();

  await pagina.goto(`${portal}/salta`);
  expect(pedidosAjenos).toContain('GET /destino?id=48213');
  expect(comprobar).toThrow(
    new Error(
      `la ejecución se detuvo por un pedido que no está permitido después del inicio de sesión: GET ${ajeno}/destino`,
    ),
  );
  await contexto.close();
});
