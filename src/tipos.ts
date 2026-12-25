// Tipos compartidos: datos guardados (sección 5 de la definición) y
// declaración de flujos (sección 6).

export type Portal = 'sitio-institucional' | 'ecampus' | 'uaapp-web' | 'portal-pagos';
export type Severidad = 'critica' | 'grave' | 'moderada' | 'menor';
export type Nivel = 'A' | 'AA';

export interface Ejecucion {
  /** Fecha y hora de inicio, apta para nombre de carpeta. */
  id: string;
  /** ISO 8601. */
  iniciadaEn: string;
  /** ISO 8601; nulo si la ejecución no terminó. */
  finalizadaEn: string | null;
  /** Códigos recorridos: 'T1', 'T2', ... */
  flujos: string[];
  /** Etiquetas de axe-core que activan las reglas. */
  etiquetasAxe: string[];
  versiones: {
    herramienta: string;
    node: string;
    playwright: string;
    axeCore: string;
    navegador: string;
  };
  entorno: {
    sistemaOperativo: string;
    agenteUsuario: string;
    anchoVentana: number;
    altoVentana: number;
  };
}

export interface EstadoCapturado {
  idEjecucion: string;
  portal: Portal;
  /** 'T1' a 'T11'. */
  flujo: string;
  /** 'T1-01'. */
  paso: string;
  /** Descripción estable del estado. */
  descripcion: string;
  /** Sin parámetros que identifiquen al alumno. */
  direccion: string;
  requiereSesion: boolean;
  /** ISO 8601. */
  capturadoEn: string;
  /** Nombres de archivo, relativos a la carpeta del estado. */
  archivos: {
    /** HTML renderizado. */
    html: string;
    /** Imagen de pantalla. */
    captura: string;
    /** Salida completa de axe-core, sin transformar. */
    axeCrudo: string;
  };
  violaciones: Violacion[];
}

/** Un registro por cada nodo afectado, no por regla. */
export interface Violacion {
  /** Identificador de axe-core, por ejemplo 'image-alt'. */
  regla: string;
  /** Criterios de éxito, por ejemplo ['1.1.1']. */
  criterios: string[];
  nivel: Nivel | null;
  severidad: Severidad;
  selector: string;
  fragmentoHtml: string;
  resumenFalla: string;
  /** Afiche, banner o carrusel auditado aparte (T-05). */
  componente?: string;
}

export interface Flujo {
  /** 'T1'. */
  codigo: string;
  portal: Portal;
  nombre: string;
  requiereSesion: boolean;
  /** Verdadero mientras T-01 no confirme los pasos. */
  provisional?: boolean;
  pasos: Paso[];
}

export interface Paso {
  /** 'T1-01'. */
  id: string;
  descripcion: string;
  accion:
    | { tipo: 'navegar'; direccion: string }
    | { tipo: 'clic'; selector: string }
    | { tipo: 'esperar'; selector: string };
  /** Condición de «ya renderizó». */
  esperar?: { selector?: string; milisegundos?: number };
  /** T8, T10 y T11: no hay pasos después de este. */
  ultimoPermitido?: boolean;
}
