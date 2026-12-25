import type { Flujo } from '../src/tipos.ts';

export const flujos = [
  {
    codigo: 'T1',
    portal: 'sitio-institucional',
    nombre: 'Informarse sobre convocatoria e inscripcion y explorar carreras',
    requiereSesion: false,
    provisional: true,
    pasos: [
      {
        id: 'T1-01',
        descripcion: 'Portada del sitio institucional',
        accion: { tipo: 'navegar', direccion: 'https://www.uaa.edu.py/' },
        esperar: { selector: 'main .home-news-card' },
      },
    ],
  },
] satisfies Flujo[];
