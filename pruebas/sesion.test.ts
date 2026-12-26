import { type Browser, chromium } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vite-plus/test';
import {
  agruparPorPortal,
  type OpcionesDelPortal,
  type PortalPorRecorrer,
  prepararPrueba,
  probarSesion,
  recorrerPortal,
  requiereCurso,
  requiereSesion,
} from '../src/portales.ts';
import { validarFlujo } from '../src/recorrido.ts';
import { validarSesion } from '../src/sesion.ts';
import type { ControlProhibido, Flujo, SesionDeclarada } from '../src/tipos.ts';
import {
  abrirPortalFalso,
  CREDENCIALES,
  CURSO,
  declararAnonimizacion,
  declararFlujos,
  declararSesion,
  type PortalFalso,
} from './portal-falso.ts';

const ORIGEN = 'http://127.0.0.1:1';
const { publico, inicio, notas } = declararFlujos(ORIGEN);
const sesion = declararSesion(ORIGEN);
const anonimizacion = declararAnonimizacion();

describe('agruparPorPortal', () => {
  it('ordena los portales y, en cada uno, lo público, el inicio de sesión y el resto', () => {
    const institucional: Flujo = { ...publico, codigo: 'P9', portal: 'sitio-institucional' };
    const decimo: Flujo = { ...notas, codigo: 'P10' };
    const grupos = agruparPorPortal(
      [decimo, notas, inicio, publico, institucional],
      [sesion],
      [anonimizacion],
    );
    expect(
      grupos.map(({ portal, flujos }) => [portal, flujos.map(({ codigo }) => codigo)]),
    ).toEqual([
      ['sitio-institucional', ['P9']],
      ['ecampus', ['P3', 'P4', 'P5', 'P10']],
    ]);
    expect(grupos.map(requiereSesion)).toEqual([false, true]);
    expect(grupos.map(requiereCurso)).toEqual([false, true]);
  });

  it('aplica los prohibidos del portal a todos sus flujos', () => {
    const delPortal = { ...sesion, controlesProhibidos: [{ selector: '#salir' }] };
    const [grupo] = agruparPorPortal(
      [{ ...notas, controlesProhibidos: ['Pagar'] }, inicio],
      [delPortal],
      [anonimizacion],
    );
    expect(grupo!.flujos.map((flujo) => flujo.controlesProhibidos)).toEqual([
      [{ selector: '#salir' }],
      [{ selector: '#salir' }, 'Pagar'],
    ]);
    const conClic: Flujo = {
      ...notas,
      pasos: [
        {
          ...notas.pasos[0]!,
          accion: { tipo: 'clic', selector: '#salir', posicion: 1, motivo: 'sin nombre' },
        },
      ],
    };
    expect(() => agruparPorPortal([conClic], [delPortal], [anonimizacion])).toThrow(
      'está prohibido',
    );
  });

  it('no exige la sesión si solo hay flujos públicos', () => {
    expect(() => agruparPorPortal([publico], [])).not.toThrow();
  });

  it.each<[string, Flujo[], SesionDeclarada[], string]>([
    ['el portal no declara su sesión', [notas], [], 'no declara su inicio y cierre de sesión'],
    [
      'dos flujos inician sesión',
      [inicio, { ...inicio, codigo: 'P6' }],
      [sesion],
      'en más de un flujo (P4, P6)',
    ],
    [
      'el paso que inicia sesión prohíbe el control que envía',
      [{ ...inicio, controlesProhibidos: ['Acceder'] }],
      [sesion],
      '«Acceder» está prohibido',
    ],
  ])('falla antes de abrir el navegador si %s', (_caso, flujos, sesiones, mensaje) => {
    expect(() => agruparPorPortal(flujos, sesiones, [anonimizacion])).toThrow(mensaje);
  });

  it('exige declarar de dónde se leen los datos personales si hay flujos con sesión', () => {
    const { valores: _, ...sinValores } = anonimizacion;
    for (const anonimizaciones of [[], [sinValores], [{ ...anonimizacion, valores: [] }]]) {
      expect(() => agruparPorPortal([notas], [sesion], anonimizaciones)).toThrow(
        'no declara en flujos/ de dónde se leen los datos personales',
      );
    }
  });
});

describe('validarFlujo con inicio de sesión y marcadores', () => {
  const paso = inicio.pasos[1]!;

  it.each<[string, Partial<Flujo>, string]>([
    ['inicia sesión dos veces', { pasos: [paso, paso] }, 'en más de un paso'],
    ['inicia sesión sin requerirla', { requiereSesion: false }, 'no declara «requiereSesion»'],
    [
      'usa un marcador que no existe',
      { pasos: [{ ...paso, accion: { tipo: 'navegar', direccion: `${ORIGEN}/?id={alumno}` } }] },
      '«{alumno}», que no existe',
    ],
  ])('rechaza un flujo que %s', (_caso, cambios, mensaje) => {
    expect(() => validarFlujo({ ...inicio, ...cambios })).toThrow(mensaje);
  });
});

describe('validarSesion', () => {
  it.each<[string, Partial<SesionDeclarada>, string]>([
    [
      'un campo vacío',
      { inicio: { ...sesion.inicio, usuario: { nombre: ' ' } } },
      '«nombre» vacío',
    ],
    ['una llegada vacía', { cierre: { ...sesion.cierre, llegada: '' } }, '«llegada» vacío'],
    ['una dirección mal escrita', { caducada: { direccion: '/login' } }, 'no es válida'],
    ['una señal incompleta', { caducada: { visible: 'form', ausente: '' } }, '«ausente» vacío'],
    ['un envío prohibido', { controlesProhibidos: ['acceder'] }, 'está prohibido'],
  ])('rechaza %s', (_caso, cambios, mensaje) => {
    expect(() => validarSesion({ ...sesion, ...cambios })).toThrow(mensaje);
  });
});

describe('recorrerPortal con un portal falso', () => {
  let navegador: Browser;
  let portal: PortalFalso;
  let flujos: ReturnType<typeof declararFlujos>;
  let mensajes: string[];

  beforeAll(async () => {
    navegador = await chromium.launch({ channel: 'chromium' });
  });

  afterAll(async () => {
    await navegador.close();
  });

  beforeEach(async () => {
    portal = await abrirPortalFalso();
    flujos = declararFlujos(portal.origen);
    mensajes = [];
  });

  afterEach(async () => {
    expect(navegador.contexts()).toEqual([]);
    expect(mensajes.join('\n')).not.toContain(CREDENCIALES.contrasena);
    await portal.cerrar();
  });

  const agrupar = (elegidos: Flujo[], cambios: Partial<SesionDeclarada> = {}) =>
    agruparPorPortal(
      elegidos,
      [{ ...declararSesion(portal.origen), ...cambios }],
      [anonimizacion],
    )[0]!;

  const crearOpciones = (cambios: Partial<OpcionesDelPortal> = {}): OpcionesDelPortal => ({
    contexto: {},
    pausaMilisegundos: 0,
    credenciales: CREDENCIALES,
    curso: CURSO,
    informar: (mensaje) => mensajes.push(mensaje),
    ...cambios,
  });

  async function recorrer(
    grupo: PortalPorRecorrer,
    opciones = crearOpciones(),
    alLlegar: (id: string) => unknown = () => {},
  ): Promise<[string, boolean][]> {
    const alcanzados: [string, boolean][] = [];
    for await (const { pagina, paso, conSesion, exigirSesionVigente } of recorrerPortal(
      navegador,
      grupo,
      opciones,
    )) {
      pagina.setDefaultTimeout(1000);
      alcanzados.push([paso.id, conSesion]);
      await alLlegar(paso.id);
      await exigirSesionVigente();
    }
    return alcanzados;
  }

  const contar = (pedido: string) => portal.pedidos.filter((otro) => otro === pedido).length;

  it('inicia sesión una sola vez, después de lo público, y la cierra al terminar', async () => {
    const pedidosAlLlegar: Record<string, number> = {};
    const alcanzados = await recorrer(
      agrupar([flujos.notas, flujos.inicio, flujos.publico]),
      crearOpciones(),
      (id) => (pedidosAlLlegar[id] = contar('POST /entrar')),
    );
    expect(alcanzados).toEqual([
      ['P3-01', false],
      ['P4-01', false],
      ['P4-02', true],
      ['P4-03', true],
      ['P5-01', true],
    ]);
    expect(pedidosAlLlegar).toMatchObject({ 'P3-01': 0, 'P4-01': 0, 'P4-02': 1, 'P5-01': 1 });
    expect(contar('GET /salir')).toBe(1);
    expect(portal.sesiones.size).toBe(0);
    expect(mensajes.at(-1)).toBe('Sesión cerrada en el portal «ecampus»');
  });

  it('inicia sesión sin entregar esa pantalla si el flujo se pide aislado', async () => {
    expect(await recorrer(agrupar([flujos.notas]))).toEqual([['P5-01', true]]);
    expect(mensajes[1]).toContain('Inicio de sesión sin auditar');
    expect(portal.sesiones.size).toBe(0);
  });

  it('no inicia sesión si solo se piden flujos públicos', async () => {
    await recorrer(agrupar([flujos.publico]), crearOpciones({ credenciales: undefined }));
    expect(portal.pedidos).toEqual(['GET /']);
  });

  it('cierra la sesión si falla el recorrido', async () => {
    const roto = structuredClone(flujos.notas);
    roto.pasos[0]!.accion = { tipo: 'navegar', direccion: `${portal.origen}/roto` };
    await expect(recorrer(agrupar([roto]))).rejects.toThrow('código HTTP 500');
    expect(portal.sesiones.size).toBe(0);
  });

  it('cierra la sesión si falla la auditoría de un paso', async () => {
    const fallar = () => Promise.reject(new Error('fallo al auditar'));
    await expect(recorrer(agrupar([flujos.notas]), crearOpciones(), fallar)).rejects.toThrow(
      'fallo al auditar',
    );
    expect(portal.sesiones.size).toBe(0);
  });

  it('falla con un mensaje claro si la sesión caduca entre dos pasos', async () => {
    await expect(
      recorrer(agrupar([flujos.inicio]), crearOpciones(), (id) => {
        if (id === 'P4-02') portal.caducar();
      }),
    ).rejects.toThrow('la sesión del portal «ecampus» caducó en el paso P4-03');
    expect(contar('GET /salir')).toBe(0);
  });

  it('no da por buena la pantalla si la sesión caduca mientras se audita', async () => {
    const recorrido = recorrerPortal(navegador, agrupar([flujos.notas]), crearOpciones());
    const { value } = await recorrido.next();
    portal.caducar();
    await value!.pagina.reload();
    await expect(value!.exigirSesionVigente()).rejects.toThrow('caducó en el paso P5-01');
    await recorrido.return(undefined);
  });

  it('no reintenta si las credenciales no sirven', async () => {
    const credenciales = { ...CREDENCIALES, usuario: 'otro' };
    const grupo = agrupar([flujos.notas]);
    const contexto = { ...crearOpciones({ credenciales }) };
    const recorrido = conLimite(() => recorrer(grupo, contexto));
    await expect(recorrido).rejects.toThrow(
      /no llegó a la pantalla que sigue.*respondió al envío con el código HTTP 303$/,
    );
    expect(contar('POST /entrar')).toBe(1);
    expect(mensajes.join()).not.toContain('Aviso');
  });

  it.each(['<div class="cf-turnstile">Verifica</div>', '<input autocomplete="one-time-code">'])(
    'no escribe las credenciales si el formulario muestra %s',
    async (html) => {
      portal.mostrarEnElInicio(html);
      await expect(recorrer(agrupar([flujos.notas]))).rejects.toThrow('verificación contra robots');
      expect(contar('POST /entrar')).toBe(0);
    },
  );

  it('se detiene si el portal pide un código después de enviar', async () => {
    portal.mostrarAlEntrar('<input autocomplete="one-time-code">');
    await expect(conLimite(() => recorrer(agrupar([flujos.notas])))).rejects.toThrow(
      'código adicional',
    );
    expect(mensajes.join()).not.toContain('Aviso');
  });

  it(
    'avisa que la sesión pudo quedar abierta si el portal no respondió al inicio',
    { timeout: 15_000 },
    async () => {
      portal.abrirSesionSin('respuesta');
      await expect(conLimite(() => recorrer(agrupar([flujos.notas])))).rejects.toThrow(
        /no llegó a la pantalla que sigue.*El portal no respondió al envío$/,
      );
      expect(contar('POST /entrar')).toBe(1);
      expect(mensajes.at(-1)).toContain('pudo quedar abierta. Revísala a mano');
    },
  );

  it('dice que no hubo envío si el botón no manda el formulario', async () => {
    portal.mostrarEnElInicio(
      '<script>document.forms[0].onsubmit = (evento) => evento.preventDefault();</script>',
    );
    await expect(conLimite(() => recorrer(agrupar([flujos.notas])))).rejects.toThrow(
      /No se registró ningún envío del formulario$/,
    );
    expect(contar('POST /entrar')).toBe(0);
  });

  it('cierra la sesión que se abrió aunque siga a la vista el formulario', async () => {
    portal.abrirSesionSin('avance');
    await expect(conLimite(() => recorrer(agrupar([flujos.notas])))).rejects.toThrow(
      'no llegó a la pantalla que sigue',
    );
    expect(portal.sesiones.size).toBe(0);
    expect(mensajes.at(-1)).toBe('Sesión cerrada en el portal «ecampus»');
  });

  it('cierra la sesión aunque un diálogo tape la última pantalla', async () => {
    portal.mostrarEnLasNotas('<div style="position:fixed;inset:0;z-index:9">Diálogo</div>');
    await conLimite(() => recorrer(agrupar([flujos.notas])));
    expect(portal.sesiones.size).toBe(0);
  });

  it('termina bien si la sesión caducó después del último paso', async () => {
    await conLimite(() =>
      recorrer(agrupar([flujos.notas]), crearOpciones(), () => portal.caducar()),
    );
    expect(mensajes.at(-1)).toContain('ya no estaba abierta');
  });

  it('termina bien si la sesión caduca justo al cerrarla', async () => {
    portal.mostrarAlLlegar(`<script>
      if (sessionStorage.visto) document.cookie = 'sesion=; Max-Age=0; Path=/';
      sessionStorage.visto = 1;
    </script>`);
    const { cierre } = declararSesion(portal.origen);
    const grupo = agrupar([{ ...flujos.inicio, pasos: flujos.inicio.pasos.slice(0, 2) }], {
      cierre,
    });
    await conLimite(() => recorrer(grupo));
    expect(contar('GET /salir')).toBe(1);
    expect(mensajes.at(-1)).toContain('ya no estaba abierta');
  });

  it('no muestra la contraseña si no puede completar el campo', async () => {
    portal.mostrarEnElInicio(
      '<script>document.querySelector("[type=password]").disabled=1</script>',
    );
    const error: Error = await conLimite(() => recorrer(agrupar([flujos.notas]))).then(
      () => expect.unreachable(),
      (motivo) => motivo,
    );
    expect(error.message).toContain('no se pudo completar el campo «contrasena»');
    expect(String(error.stack)).not.toContain(CREDENCIALES.contrasena);
    expect(error.cause).toBeUndefined();
  });

  it.each<[string, ControlProhibido]>([
    ['el envío del formulario', { selector: 'form button' }],
    ['el cierre de sesión', { selector: 'footer' }],
  ])('comprueba los prohibidos sobre el elemento real en %s', async (_caso, prohibido) => {
    const grupo = agrupar([flujos.notas], { controlesProhibidos: [prohibido] });
    await expect(recorrer(grupo)).rejects.toThrow('está prohibido');
    expect(contar('GET /salir')).toBe(0);
  });

  it('cierra con un control que está prohibido durante el recorrido', async () => {
    const control = { selector: 'footer a', posicion: 1, motivo: 'sin rol' } as const;
    const grupo = agrupar([flujos.notas], {
      cierre: { control, llegada: '#portada' },
      controlesProhibidos: [{ selector: 'footer a' }, { selector: '#otro' }],
    });
    await recorrer(grupo);
    expect(contar('GET /salir')).toBe(1);
  });

  it('no elige si el selector del cierre coincide con más de un elemento', async () => {
    const control = { selector: 'main *', posicion: 1, motivo: 'sin rol' } as const;
    const grupo = agrupar([flujos.notas], { cierre: { control, llegada: '#portada' } });
    await expect(recorrer(grupo)).rejects.toThrow('strict mode violation');
    expect(contar('GET /salir')).toBe(0);
  });

  it('falla si no puede cerrar la sesión aunque el recorrido haya terminado', async () => {
    const declarada = declararSesion(portal.origen);
    const cierre = { ...declarada.cierre, control: { rol: 'link', nombre: 'Salir' } } as const;
    await expect(conLimite(() => recorrer(agrupar([flujos.notas], { cierre })))).rejects.toThrow(
      'Timeout',
    );
    expect(mensajes.at(-1)).toContain('Ciérrala a mano');
  });

  it('prueba el inicio y el cierre sin recorrer flujos', async () => {
    const grupo = prepararPrueba('ecampus', [declararSesion(portal.origen)]);
    await probarSesion(navegador, grupo, crearOpciones());
    expect(portal.pedidos).toEqual([
      'GET /login',
      'POST /entrar',
      'GET /inicio',
      'GET /inicio',
      'GET /salir',
      'GET /',
    ]);
    expect(() => prepararPrueba('portal-pagos', [])).toThrow('no declara su inicio');
  });

  it('la prueba falla si el portal vuelve al formulario antes del cierre', async () => {
    portal.mostrarAlLlegar('<script>setTimeout(() => (location.href = "/login"), 50)</script>');
    const grupo = prepararPrueba('ecampus', [declararSesion(portal.origen)]);
    const prueba = probarSesion(navegador, grupo, crearOpciones({ pausaMilisegundos: 500 }));
    await expect(prueba).rejects.toThrow('volvió al inicio de sesión antes de cerrarla');
    expect(mensajes.join()).not.toContain('Sesión cerrada');
  });

  async function conLimite<T>(tarea: () => Promise<T>): Promise<T> {
    const original = navegador.newContext.bind(navegador);
    navegador.newContext = async (opciones) => {
      const contexto = await original(opciones);
      contexto.setDefaultTimeout(1000);
      return contexto;
    };
    try {
      return await tarea();
    } finally {
      navegador.newContext = original;
    }
  }
});
