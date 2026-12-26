import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Flujo, SesionDeclarada } from '../src/tipos.ts';

export const CREDENCIALES = { usuario: 'alumno-falso', contrasena: 'clave falsa & "1"' };
export const CURSO = '987654';

const ALUMNO = '<a href="#">Alumno Apellido-Falso</a>';
const FORMULARIO = `<form method="post" action="/entrar">
  <label>Usuario <input name="usuario"></label>
  <input type="password" name="contrasena" placeholder="Contraseña">
  <button>Acceder</button></form>`;

export interface PortalFalso {
  origen: string;
  pedidos: string[];
  sesiones: Set<string>;
  caducar: () => void;
  mostrarEnElInicio: (html: string) => void;
  mostrarAlEntrar: (html: string) => void;
  mostrarAlLlegar: (html: string) => void;
  mostrarEnLasNotas: (html: string) => void;
  abrirSesionSin: (falta: 'respuesta' | 'avance') => void;
  cerrar: () => Promise<void>;
}

export async function abrirPortalFalso(): Promise<PortalFalso> {
  const pedidos: string[] = [];
  const sesiones = new Set<string>();
  let agregadoAlInicio = '';
  let alEntrar = '';
  let agregadoAlLlegar = '';
  let agregadoALasNotas = '';
  let faltaAlEntrar: 'respuesta' | 'avance' | undefined;

  const servidor = createServer((pedido, respuesta) => {
    void responder(pedido, respuesta);
  });

  async function responder(pedido: IncomingMessage, respuesta: ServerResponse): Promise<void> {
    const { pathname, searchParams } = new URL(pedido.url!, 'http://localhost');
    if (pathname === '/favicon.ico') return void respuesta.writeHead(204).end();
    pedidos.push(`${pedido.method} ${pathname}`);
    const clave = /sesion=([\w-]+)/.exec(pedido.headers.cookie ?? '')?.[1] ?? '';
    const mostrar = (html: string, codigo = 200) => {
      respuesta.writeHead(codigo, { 'content-type': 'text/html; charset=utf-8' });
      respuesta.end(`<!doctype html><html lang="es"><title>Portal</title><main>${html}</main>`);
    };
    const redirigir = (destino: string, cookie?: string) => {
      respuesta.writeHead(303, { location: destino, ...(cookie && { 'set-cookie': cookie }) });
      respuesta.end();
    };

    if (pathname === '/') return mostrar('<h1 id="portada">Portada pública</h1>');
    if (pathname === '/login') return mostrar(FORMULARIO + agregadoAlInicio);
    if (pathname === '/entrar') {
      let cuerpo = '';
      for await (const trozo of pedido) cuerpo += String(trozo);
      const datos = new URLSearchParams(cuerpo);
      if (alEntrar) return mostrar(alEntrar);
      if (
        datos.get('usuario') !== CREDENCIALES.usuario ||
        datos.get('contrasena') !== CREDENCIALES.contrasena
      ) {
        return redirigir('/login?errorcode=3');
      }
      const nueva = randomUUID();
      sesiones.add(nueva);
      if (faltaAlEntrar === 'respuesta') return;
      const destino = faltaAlEntrar === 'avance' ? '/login' : '/inicio';
      return redirigir(destino, `sesion=${nueva}; Path=/`);
    }
    if (!sesiones.has(clave)) return redirigir('/login?errorcode=4');
    if (pathname === '/salir') {
      sesiones.delete(clave);
      return redirigir('/');
    }
    const pie = '<footer><a href="/salir">Cerrar sesión</a></footer>';
    if (pathname === '/inicio') {
      return mostrar(`<h1 id="inicio">Mis cursos</h1>${pie}${agregadoAlLlegar}`);
    }
    if (pathname === '/curso' && searchParams.get('id') === CURSO) {
      return mostrar(`<h1 id="curso">Curso</h1><img src="data:," width="9" height="9">${pie}`);
    }
    if (pathname === '/sin-respuesta') return;
    if (pathname === '/notas') {
      return mostrar(`<h1 id="notas">Notas</h1>${ALUMNO}${ALUMNO}${pie}${agregadoALasNotas}`);
    }
    return mostrar(`<h1>Error</h1>${pie}`, 500);
  }

  await new Promise<void>((listo) => {
    servidor.listen(0, '127.0.0.1', listo);
  });
  return {
    origen: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`,
    pedidos,
    sesiones,
    caducar: () => sesiones.clear(),
    mostrarEnElInicio: (html) => (agregadoAlInicio = html),
    mostrarAlEntrar: (html) => (alEntrar = html),
    mostrarAlLlegar: (html) => (agregadoAlLlegar = html),
    mostrarEnLasNotas: (html) => (agregadoALasNotas = html),
    abrirSesionSin: (falta) => (faltaAlEntrar = falta),
    cerrar: () =>
      new Promise((listo) => {
        servidor.close(() => listo());
        servidor.closeAllConnections();
      }),
  };
}

export function declararSesion(origen: string): SesionDeclarada {
  return {
    portal: 'ecampus',
    inicio: {
      direccion: `${origen}/login`,
      usuario: { nombre: 'Usuario' },
      contrasena: { nombre: 'Contraseña' },
      enviar: { rol: 'button', nombre: 'Acceder' },
      llegada: '#inicio',
    },
    caducada: { direccion: `${origen}/login?errorcode=4` },
    cierre: {
      control: { rol: 'link', nombre: 'Cerrar sesión' },
      direccion: `${origen}/inicio`,
      llegada: '#portada',
    },
  };
}

export function declararFlujos(origen: string): Record<'publico' | 'inicio' | 'notas', Flujo> {
  const comun = { portal: 'ecampus', nombre: 'Flujo de prueba' } as const;
  return {
    publico: {
      ...comun,
      codigo: 'P3',
      requiereSesion: false,
      pasos: [
        {
          id: 'P3-01',
          descripcion: 'Portada pública',
          accion: { tipo: 'navegar', direccion: `${origen}/` },
          esperar: { selector: '#portada' },
        },
      ],
    },
    inicio: {
      ...comun,
      codigo: 'P4',
      requiereSesion: true,
      pasos: [
        {
          id: 'P4-01',
          descripcion: 'Formulario vacío',
          accion: { tipo: 'navegar', direccion: `${origen}/login` },
          esperar: { selector: 'form' },
        },
        {
          id: 'P4-02',
          descripcion: 'Pantalla que se abre al entrar',
          accion: { tipo: 'iniciarSesion' },
          esperar: { selector: '#inicio' },
        },
        {
          id: 'P4-03',
          descripcion: 'Página del curso',
          accion: { tipo: 'navegar', direccion: `${origen}/curso?id={curso}` },
          esperar: { selector: '#curso' },
        },
      ],
    },
    notas: {
      ...comun,
      codigo: 'P5',
      requiereSesion: true,
      pasos: [
        {
          id: 'P5-01',
          descripcion: 'Notas',
          accion: { tipo: 'navegar', direccion: `${origen}/notas` },
          esperar: { selector: '#notas' },
        },
      ],
    },
  };
}
