export type Portal = 'sitio-institucional' | 'ecampus' | 'uaapp-web' | 'portal-pagos';
export type Severidad = 'critica' | 'grave' | 'moderada' | 'menor';
export type Nivel = 'A' | 'AA';

export interface Ejecucion {
  id: string;
  iniciadaEn: string;
  finalizadaEn: string | null;
  flujos: string[];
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
  flujo: string;
  paso: string;
  descripcion: string;
  direccion: string;
  requiereSesion: boolean;
  capturadoEn: string;
  archivos: {
    html: string;
    captura: string;
    axeCrudo: string;
  };
  violaciones: Violacion[];
}

export interface Violacion {
  regla: string;
  criterios: string[];
  nivel: Nivel | null;
  severidad: Severidad;
  selector: string;
  fragmentoHtml: string;
  resumenFalla: string;
  componente?: string;
}

export interface Flujo {
  codigo: string;
  portal: Portal;
  nombre: string;
  requiereSesion: boolean;
  provisional?: boolean;
  pasos: Paso[];
}

export interface Paso {
  id: string;
  descripcion: string;
  accion:
    | { tipo: 'navegar'; direccion: string }
    | { tipo: 'clic'; selector: string }
    | { tipo: 'esperar'; selector: string };
  esperar?: { selector?: string; milisegundos?: number };
  ultimoPermitido?: boolean;
}
