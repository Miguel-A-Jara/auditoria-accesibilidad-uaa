import type { Flujo } from '../src/tipos.ts';

// Provisional: el resto de los pasos de T1 y todo T2 se agregan en T-05, con
// la tabla real de T-01.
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
      },
    ],
  },
] satisfies Flujo[];
