import type { BrowserContext } from 'playwright';

const METODOS_DE_LECTURA = ['GET', 'HEAD', 'OPTIONS'];

export async function permitirSoloLecturas(
  contexto: BrowserContext,
  permitidas: string[],
): Promise<() => void> {
  let rechazado: string | undefined;
  contexto.on('request', (pedido) => {
    if (esLecturaPermitida(pedido.method(), pedido.url(), permitidas)) return;
    rechazado ??= describirPedido(pedido.method(), pedido.url());
  });
  await contexto.route(/^https?:/, async (ruta) => {
    const pedido = ruta.request();
    if (esLecturaPermitida(pedido.method(), pedido.url(), permitidas)) return ruta.fallback();
    await ruta.abort('blockedbyclient');
  });
  return () => {
    if (!rechazado) return;
    throw new Error(
      `la ejecución se detuvo por un pedido que no está permitido después del inicio de sesión: ${rechazado}`,
    );
  };
}

export function esLecturaPermitida(
  metodo: string,
  direccion: string,
  permitidas: string[],
): boolean {
  if (!/^https?:/i.test(direccion)) return true;
  const { origin, pathname } = new URL(direccion);
  const destino = origin + pathname;
  return (
    METODOS_DE_LECTURA.includes(metodo.toUpperCase()) &&
    permitidas.some((permitida) =>
      permitida.endsWith('/') ? destino.startsWith(permitida) : destino === permitida,
    )
  );
}

function describirPedido(metodo: string, direccion: string): string {
  const { origin, pathname } = new URL(direccion);
  return `${metodo} ${origin}${pathname.replace(/\d/g, '0')}`;
}
