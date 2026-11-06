/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** ID de la Google Sheet de ofertas laborales (Hoja 1). */
  readonly VITE_OFERTA_SHEET_ID?: string;
  /** Nombre de la pestaña a leer (por defecto "Hoja 1"). */
  readonly VITE_OFERTA_SHEET_NAME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}