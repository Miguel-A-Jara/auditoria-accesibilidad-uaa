import { type Browser, chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import * as uaapp from '../flujos/uaapp-web.ts';
import { CREDENCIALES, CURSO } from './portal-falso.ts';
import {
  NUMERO_PRIVADO,
  PRIVADO,
  type RecorridoLocal,
  recorrerEnLocal,
} from './recorrido-local.ts';

const PERSONA = {
  username: 'Perengano, Zutano',
  id_alumno: '48213',
  token: 'cLaVeFaLsA',
  nro_documento: '4821937',
  email: 'zutano@correo.test',
};
const IMAGEN = '<img src="data:," width="9" height="9" alt="Noticia">';
const boton = (nombre: string, atributos = '') =>
  `<ion-button ${atributos}><button>${nombre}</button></ion-button>`;
const SIGUIENTE = (destino: string) => boton('Siguiente', `data-abre="${destino}"`);
const CURSO_CON_OPCION = `<ion-card><ion-card-subtitle><ion-label>${PRIVADO}</ion-label></ion-card-subtitle>
  <ion-card-content><ion-label class="label-horarios lista"><p>${PRIVADO}</p></ion-label>
  <ion-label class="lista">${PRIVADO}</ion-label></ion-card-content></ion-card>`;

const PANTALLAS: Record<string, [etiqueta: string, contenido: string]> = {
  login: [
    'app-login',
    `<input name="username"><input name="password" type="password">${boton('Iniciar Sesión', 'data-entra')}`,
  ],
  ayuda: ['app-ayuda', '<a href="/instructivo.pdf">Instructivo</a>'],
  home: [
    'app-home',
    `<ion-label class="texto-usuario">${PRIVADO}</ion-label><ion-label class="custom-label">${PERSONA.username}</ion-label>
    <div hidden><app-noticias><ion-card>${IMAGEN}</ion-card></app-noticias></div>
    <app-noticias><ion-card>${IMAGEN}</ion-card></app-noticias>`,
  ],
  horarioclases: [
    'app-horarioclases',
    `<div class="main-content"><ion-card><h2><b>${NUMERO_PRIVADO}</b></h2><ion-row><ion-col><ion-text><span><b>${PRIVADO}</b></span>
    <span>${PRIVADO}</span></ion-text></ion-col></ion-row><h5><b>${PRIVADO}</b></h5></ion-card></div>`,
  ],
  miscursos: [
    'app-miscursos',
    `<div class="content-container"><ion-card><ion-card-header><ion-label>${PRIVADO}</ion-label><ion-icon data-despliega></ion-icon></ion-card-header>
    <ion-card-content hidden><ion-item><ion-label><strong>Profesor</strong></ion-label></ion-item>
      <ion-item><ion-label>${PRIVADO}</ion-label></ion-item>${boton('Participantes', 'data-prohibido="participantes"')}</ion-card-content></ion-card></div>`,
  ],
  carrera: [
    'app-carrera',
    `<ion-card class="booking-form"><ion-card-title>${PRIVADO}</ion-card-title><ion-card-subtitle>${PRIVADO}</ion-card-subtitle>
    <ion-col class="adult"><span>Promoción ${NUMERO_PRIVADO}</span></ion-col>
    ${boton('Agregar Matricula', 'data-prohibido="matricula"')}${boton('Nueva Carrera', 'data-prohibido="carrera"')}
    ${boton('Agregar Inscripción', 'data-abre="malla"')}${boton('Ver Inscripciones 1', 'data-abre="inscripciones"')}</ion-card>`,
  ],
  malla: [
    'app-mallacurricular',
    `<ion-card-title>${PRIVADO}</ion-card-title><ion-card-subtitle>${PRIVADO}</ion-card-subtitle>
    <ion-card-content><ion-text>${NUMERO_PRIVADO}</ion-text></ion-card-content>${boton('Otras Materias', 'data-prohibido="otras"')}
    <ion-row class="title"><ion-col>Materia</ion-col></ion-row>
    <ion-row style="background: rgb(1, 2, 3)"><ion-col>1</ion-col><ion-col>Materia</ion-col><ion-col>4</ion-col><ion-col>${NUMERO_PRIVADO}</ion-col>
      <ion-col class="info">${boton('', 'data-abre="cursos"')}</ion-col></ion-row>`,
  ],
  cursos: [
    'app-convocatoriacursos',
    `<div class="content-container">${[1, 2]
      .map(
        () => `<ion-card><ion-card-title>${PRIVADO}</ion-card-title><ion-card-content>
      <ion-list><ion-item><ion-label>${PRIVADO}</ion-label></ion-item><ion-item><ion-label>Modalidad</ion-label></ion-item></ion-list></ion-card-content>
      ${boton('Agregar', 'data-abre="detalle"')}</ion-card>`,
      )
      .join('')}</div>`,
  ],
  detalle: [
    'app-detalleconvocatoriacurso',
    `<div class="main-content"><ion-card-content><ion-item><ion-text>${PRIVADO}</ion-text></ion-item>
    <ion-item><ion-label class="ion-text-end">${PRIVADO}</ion-label></ion-item></ion-card-content>
    ${boton('INSCRIBIRME', 'data-prohibido="inscribirme"')}</div>`,
  ],
  inscripciones: [
    'app-inscripciones',
    `<button role="tab" data-prohibido="por-confirmar">Por Confirmar 1</button>
    ${boton('Guardar', 'data-prohibido="guardar"')}${boton('Cancelar', 'data-prohibido="cancelar"')}
    <div class="main-content"><div><ion-card><ion-grid><ion-row class="header"><ion-col></ion-col><ion-col>L</ion-col></ion-row>
      <ion-row><ion-col>M</ion-col><ion-col><ion-badge>0</ion-badge></ion-col></ion-row></ion-grid></ion-card></div>
      <div></div><ion-card><ion-card-content><ion-list><ion-item class="section"><ion-icon></ion-icon><ion-label>RESUMEN</ion-label></ion-item></ion-list></ion-card-content></ion-card>
      <app-contrato></app-contrato></div>`,
  ],
  estadocuenta: [
    'app-estadocuenta',
    `<ion-row class="row title"><ion-col class="col">Débito</ion-col></ion-row>
    <ion-row class="row"><ion-col class="col">${PRIVADO}</ion-col></ion-row>
    <ion-row class="row" data-tarda><ion-col class="col"><ion-skeleton-text>…</ion-skeleton-text></ion-col></ion-row>
    <ion-grid><h6>Vencimientos</h6><ion-row class="row title"><ion-col>Saldo</ion-col></ion-row>
      <ion-row class="row"><ion-col class="col">${NUMERO_PRIVADO}</ion-col></ion-row></ion-grid>`,
  ],
  vencimientocuota: [
    'app-vencimientocuota',
    `<div class="main-content"><div><ion-grid><ion-row class="header"><ion-col>Saldo</ion-col></ion-row>
      <ion-row><ion-col>${NUMERO_PRIVADO}</ion-col></ion-row></ion-grid></div></div>`,
  ],
  solicitudes: [
    'app-solicitudes',
    `<ion-list><ion-item data-abre="examenes"><button>Examen Extraordinario</button></ion-item></ion-list>`,
  ],
  examenes: [
    'app-examenes-extraordinario',
    `<div class="main-content"><div><ion-grid></ion-grid><ion-card><ion-label class="label_sin_registro">¡No tiene solicitudes!</ion-label></ion-card></div></div>
    ${boton('Agregar solicitud', 'data-abre="examen"')}`,
  ],
  examen: [
    'app-examen-extraordinario',
    `<ion-radio data-marca></ion-radio>${CURSO_CON_OPCION}${SIGUIENTE('parcial')}`,
  ],
  parcial: [
    'app-examen-extraordinario-parcial',
    `<ion-radio data-marca></ion-radio>1${SIGUIENTE('confirmacion')}`,
  ],
  confirmacion: [
    'app-examen-extraordinario-confirmacion',
    `${CURSO_CON_OPCION}<ion-card-content><ion-item>Arancel</ion-item></ion-card-content>${boton('Confirmar', 'data-prohibido="confirmar"')}`,
  ],
};

function preparar({ pantallas, persona, movimiento }: Record<string, unknown>): void {
  const todas = pantallas as typeof PANTALLAS;
  const salida = document.querySelector('ion-router-outlet')!;
  const abrir = (nombre: string) => {
    const anteriores = [...salida.children];
    const aviso = document.createElement('ion-loading');
    aviso.textContent = 'Cargando';
    document.body.append(aviso);
    salida.setAttribute('aria-hidden', 'true');
    const vencida = todas[nombre]![1].includes('data-vencida');
    if (vencida) localStorage.clear();
    setTimeout(() => {
      if (vencida) return;
      aviso.remove();
      salida.removeAttribute('aria-hidden');
    }, 200);
    setTimeout(() => {
      for (const anterior of anteriores) {
        anterior.classList.add('ion-page-hidden');
        anterior.setAttribute('aria-hidden', 'true');
      }
    }, 400);
    const [etiqueta, contenido] = todas[nombre]!;
    const pantalla = document.createElement(etiqueta);
    pantalla.className = 'ion-page';
    pantalla.innerHTML = `${localStorage.getItem('token') ? '<app-header><ion-button data-sale><ion-icon name="log-out-sharp"></ion-icon></ion-button></app-header>' : ''}${contenido}`;
    for (const elemento of pantalla.querySelectorAll('ion-grid, ion-row, ion-col, ion-item')) {
      elemento.attachShadow({ mode: 'open' }).innerHTML = '<slot></slot>';
    }
    salida.append(pantalla);
    history.pushState(null, '', `/uaapp/${nombre}`);
    const tarda = pantalla.querySelector('[data-tarda]');
    if (tarda) setTimeout(() => (tarda.outerHTML = movimiento as string), 600);
  };
  document.addEventListener('click', ({ target }) => {
    const pulsado = (target as Element).closest('[data-abre], [data-entra], [data-sale], ion-icon');
    const pantalla = (target as Element).closest('ion-router-outlet > *');
    if ((target as Element).matches('[data-marca]')) pantalla!.setAttribute('data-elegida', '');
    if (!pulsado) return;
    if (pulsado.matches('[data-despliega]'))
      pantalla!.querySelector('ion-card-content')!.removeAttribute('hidden');
    const destino = pulsado.getAttribute('data-abre');
    const faltaElegir =
      pantalla!.querySelector('[data-marca]') && !pantalla!.matches('[data-elegida]');
    if (destino && !faltaElegir) abrir(destino);
    if (pulsado.closest('[data-entra]')) {
      Object.assign(localStorage, persona);
      abrir('home');
    }
    if (pulsado.closest('[data-sale]')) {
      localStorage.clear();
      abrir('login');
    }
  });
  const pedida = location.pathname.split('/').at(-1)!;
  abrir(pedida === 'home' && !localStorage.getItem('token') ? 'login' : pedida);
}

const armarAplicacion = (cambios: typeof PANTALLAS = {}) => {
  const datos = Buffer.from(
    JSON.stringify({
      pantallas: { ...PANTALLAS, ...cambios },
      persona: PERSONA,
      movimiento: `<ion-row class="row"><ion-col class="col">${PRIVADO} ${NUMERO_PRIVADO}</ion-col></ion-row>`,
    }),
  ).toString('base64');
  return `<title>UAApp</title><style>
    .ion-page-hidden { display: none !important }
    ion-button, ion-radio, ion-icon, button { display: inline-block; min-width: 12px; min-height: 12px }
  </style><ion-router-outlet></ion-router-outlet>
  <script>(${preparar.toString()})(JSON.parse(new TextDecoder().decode(
    Uint8Array.from(atob('${datos}'), (letra) => letra.charCodeAt(0)))));</script>`;
};

const SOPORTE =
  '<form class="needs-validation"><input name="nombre"><button data-prohibido="enviar">Enviar</button></form>';

describe(
  'flujos de la UAApp web, con una aplicación local que la imita',
  { timeout: 60_000 },
  () => {
    let navegador: Browser;
    let recorrido: RecorridoLocal;

    const recorrer = (codigos: string[], cambios?: typeof PANTALLAS) => {
      const aplicacion = armarAplicacion(cambios);
      const flujos = uaapp.flujos.filter(({ codigo }) => codigos.includes(codigo));
      return recorrerEnLocal(navegador, { ...uaapp, flujos }, ({ pathname }) =>
        pathname.startsWith('/uaapp/')
          ? aplicacion
          : pathname === '/infouaapp/Home/Soporte'
            ? SOPORTE
            : undefined,
      );
    };

    beforeAll(async () => {
      navegador = await chromium.launch({ channel: 'chromium' });
      recorrido = await recorrer(['T6', 'T7', 'T8', 'T9', 'T10']);
    }, 60_000);

    afterAll(async () => {
      await navegador.close();
    });

    it('recorre T6 a T10 en orden, y T6 antes de iniciar sesión', () => {
      const pasos = { T6: 3, T7: 4, T8: 5, T9: 2, T10: 5 };
      expect(recorrido.estados.map(({ paso, conSesion }) => [paso, conSesion])).toEqual(
        Object.entries(pasos).flatMap(([flujo, cantidad]) =>
          Array.from({ length: cantidad }, (_, indice) => [
            `${flujo}-0${indice + 1}`,
            flujo !== 'T6',
          ]),
        ),
      );
      expect(recorrido.mensajes.at(-1)).toBe('Sesión cerrada en el portal «uaapp-web»');
    });

    it('no deja datos personales en ninguna pantalla, tampoco en las ocultas', () => {
      const datos = [
        PRIVADO,
        NUMERO_PRIVADO,
        ...Object.values(PERSONA),
        ...Object.values(CREDENCIALES),
        CURSO,
      ];
      for (const { paso, html } of recorrido.estados) {
        for (const dato of datos) expect(html.includes(dato), `${paso}: ${dato}`).toBe(false);
      }
      const resumen = recorrido.estados.at(-1)!.html;
      expect(/<app-examen-extraordinario [^>]*ion-page-hidden/.test(resumen)).toBe(true);
    });

    it('audita cada pantalla sin aviso de carga, sin relleno y sin la pantalla anterior a la vista', () => {
      for (const { paso, conSesion, html } of recorrido.estados) {
        if (!conSesion) continue;
        expect(/<ion-loading|<ion-skeleton-text/.test(html), paso).toBe(false);
        const pantallas = html.match(/<app-[a-z-]+ [^>]*class="ion-page[^>]*>/g) ?? [];
        const visibles = pantallas.filter((pantalla) => !pantalla.includes('ion-page-hidden'));
        expect(visibles, paso).toHaveLength(1);
      }
    });

    it.concurrent.each([
      ['T8', 'inscripciones', '<div></div>', `<div><p>${PRIVADO}</p></div>`],
      ['T8', 'inscripciones', '</app-contrato>', `<p>${PRIVADO}</p></app-contrato>`],
      ['T8', 'inscripciones', '<ion-badge>0</ion-badge>', `<span>${PRIVADO}</span>`],
      ['T8', 'inscripciones', '<ion-badge>0</ion-badge>', PRIVADO],
      ['T8', 'inscripciones', '0</ion-badge>', `0</ion-badge> ${PRIVADO}`],
      ['T8', 'inscripciones', '<ion-col></ion-col>', `<ion-col>${PRIVADO}</ion-col>`],
      ['T8', 'inscripciones', '<div></div>', `<div></div><ion-card>${PRIVADO}</ion-card>`],
      ['T8', 'inscripciones', '<app-contrato>', `<ion-card>${PRIVADO}</ion-card><app-contrato>`],
      [
        'T8',
        'inscripciones',
        '</ion-item></ion-list>',
        `</ion-item><ion-item class="section">${PRIVADO}</ion-item></ion-list>`,
      ],
    ])('%s se detiene si «%s» muestra datos sin zona', async (flujo, nombre, vacio, conDatos) => {
      const [etiqueta, contenido] = PANTALLAS[nombre]!;
      const cambiado = contenido.replace(vacio, conDatos);
      expect(cambiado).not.toBe(contenido);
      const error = await recorrer([flujo], { [nombre]: [etiqueta, cambiado] }).then(
        () => 'terminó',
        String,
      );
      expect(error).toContain('muestra contenido que ninguna zona cubre');
      expect(error).not.toContain(PRIVADO);
    });

    it('recorre T10 y enmascara las solicitudes si el semestre tiene alguna', async () => {
      const [etiqueta, contenido] = PANTALLAS.examenes!;
      const conSolicitud = contenido
        .replace('<ion-grid></ion-grid>', `<ion-grid><ion-row>${PRIVADO}</ion-row></ion-grid>`)
        .replace(/<ion-card>.*<\/ion-card>/, `<ion-item>${NUMERO_PRIVADO}</ion-item>`);
      const { estados } = await recorrer(['T10'], { examenes: [etiqueta, conSolicitud] });
      expect(estados.map(({ paso }) => paso)).toHaveLength(5);
      expect(estados[1]!.html).toContain('<ion-row>Xxxxxxx</ion-row>');
      expect(estados[1]!.html).toContain('<ion-item>0000</ion-item>');
    });

    it('T9 enmascara las cuotas y conserva los encabezados', () => {
      const [cuenta, vencimientos] = recorrido.estados
        .filter(({ paso }) => paso.startsWith('T9'))
        .map(({ html }) => html);
      expect(cuenta).toContain('<h6>Vencimientos</h6>');
      expect(cuenta).toContain('<ion-col class="col">0000</ion-col>');
      expect(vencimientos).toContain('<ion-col>Saldo</ion-col>');
      expect(vencimientos).toContain('<ion-col>0000</ion-col>');
    });

    it.concurrent('T9 se audita vacío si no hay cuotas', async () => {
      const vaciar = (nombre: string, fila: RegExp): [string, string] => {
        const [etiqueta, contenido] = PANTALLAS[nombre]!;
        expect(contenido).toMatch(fila);
        return [etiqueta, contenido.replace(fila, '</ion-grid>')];
      };
      const { estados, mensajes, omitidos } = await recorrer(['T9'], {
        estadocuenta: vaciar(
          'estadocuenta',
          /<ion-row class="row"><ion-col class="col">\d+<\/ion-col><\/ion-row><\/ion-grid>/,
        ),
        vencimientocuota: vaciar(
          'vencimientocuota',
          /<ion-row><ion-col>\d+<\/ion-col><\/ion-row><\/ion-grid>/,
        ),
      });
      expect(estados.map(({ paso }) => paso)).toEqual(['T9-01', 'T9-02']);
      expect(mensajes).toContain('Paso T9-01 sin datos: sin cuota pendiente');
      expect(mensajes).toContain('Paso T9-02 sin datos: sin cuota pendiente');
      expect(omitidos).toEqual([]);
    });

    it.concurrent('informa la sesión vencida si T9-01 no termina de cargar', async () => {
      const vencida: [string, string] = ['app-estadocuenta', '<p data-vencida>Vencimientos</p>'];
      await expect(recorrer(['T9'], { estadocuenta: vencida })).rejects.toThrow(
        'la sesión del portal «uaapp-web» caducó en el paso T9-01',
      );
    });

    it.concurrent('no confunde una carga que no termina con una sesión vencida', async () => {
      const sinCuotas: [string, string] = ['app-estadocuenta', '<p>Vencimientos</p>'];
      await expect(recorrer(['T9'], { estadocuenta: sinCuotas })).rejects.toThrow('Timeout');
    });

    it('conserva el color de las filas de la malla', () => {
      const malla = recorrido.estados.find(({ paso }) => paso === 'T8-02')!.html;
      expect(malla).toContain('background: rgb(1, 2, 3)');
    });

    it('usa todas las zonas declaradas', () => {
      expect(recorrido.zonasSinCoincidencias).toEqual([]);
    });

    it('se niega a accionar los controles prohibidos después de anonimizar', () => {
      expect(recorrido.estados.flatMap(({ prohibidosAccionados }) => prohibidosAccionados)).toEqual(
        [],
      );
      const presentes = recorrido.estados.flatMap(({ paso, prohibidosPresentes }) =>
        prohibidosPresentes > 0 ? [[paso, prohibidosPresentes]] : [],
      );
      expect(presentes).toEqual([
        ['T6-03', 1],
        ['T7-04', 1],
        ['T8-01', 2],
        ['T8-02', 1],
        ['T8-04', 1],
        ['T8-05', 3],
        ['T10-05', 1],
      ]);
    });
  },
);
