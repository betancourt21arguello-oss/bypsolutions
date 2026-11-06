// Tipos compartidos de la página /ingreso (Oferta Laboral).

/** Métodos de pago disponibles para el agente. */
export type MetodoPago = "" | "binance" | "usdt" | "pago_movil";

/**
 * Registro leído de la Google Sheet de reclutamiento.
 * Columnas: A Nombre · B Nombre completo · C Cargo · D Salario · E Fecha · F Frecuencia de pagos.
 */
export interface SheetRecord {
  /** Columna A — nombre corto usado en el enlace ?reclutador= */
  nombre: string;
  /** Columna B — nombre y apellido completos */
  nombreCompleto: string;
  /** Columna C */
  cargo: string;
  /** Columna D */
  salario: string;
  /** Columna E */
  fechaInicio: string;
  /** Columna F */
  frecuenciaPago: string;
  /** Índice de la fila en la hoja (1-based, incluyendo encabezado) para trazabilidad */
  rowNumber: number;
}

/** Datos de la oferta que se muestran (y pueden corregirse) en el documento. */
export interface OfertaData {
  nombreCompleto: string;
  cargo: string;
  salario: string;
  fechaInicio: string;
  frecuenciaPago: string;
}

/** Datos que aporta el agente en el formulario. */
export interface FormState {
  cedula: string;
  direccion: string;
  metodoPago: MetodoPago;
  binanceId: string;
  usdtWallet: string;
  pmCelular: string;
  pmBanco: string;
  pmCedula: string;
  /** Aceptación de la cláusula de la oferta (checkbox obligatorio). */
  acepto: boolean;
}

export type FormErrors = Partial<
  Record<keyof FormState | keyof OfertaData | "firma" | "acepto", string>
>;

/** Fila que se inserta en public.agentes_activos_bpo. */
export interface AgenteActivoPayload {
  folio: string;
  /** Columna A de la hoja (nombre corto) — usado para el enlace ?reclutador= */
  nombre: string | null;
  nombre_completo: string;
  cargo: string;
  salario: string;
  fecha_inicio: string;
  frecuencia_pago: string;
  cedula: string;
  direccion: string;
  metodo_pago: Exclude<MetodoPago, "">;
  binance_id: string | null;
  usdt_wallet: string | null;
  pm_celular: string | null;
  pm_banco: string | null;
  pm_cedula: string | null;
  firma_data_url: string;
  acepto_terminos: boolean;
  reclutador_param: string | null;
  sheet_row: number | null;
  fuente: string;
  user_agent: string | null;
}