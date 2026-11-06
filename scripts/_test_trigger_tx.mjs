/**
 * Verifica el trigger de la cola dentro de una transaccion con ROLLBACK.
 * Inserta un comercio ficticio y comprueba que aparece en la cola de pendientes.
 */
import fs from "fs";

const env = fs.readFileSync(".env", "utf8").replace(/^\uFEFF/, "");
const g = (k) =>
  env.split(/\r?\n/).find((l) => l.startsWith(k + "="))?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
const TOKEN = g("SUPABASE_ACCESS_TOKEN");
const REF = (g("VITE_SUPABASE_URL").match(/https?:\/\/([a-z0-9]+)\./) || [])[1];

const sql = `
BEGIN;
INSERT INTO public.podio_comercios
  (fecha, nombre, vista, medida, horas_del_dia, empresa, empresa_id, agente_id)
VALUES
  (CURRENT_DATE, '__PRUEBA_TRIGGER__', 'empresa', 'apr', 3.5, 'Empresa Prueba', '__empresa_prueba__', '__agente_prueba__');
SELECT jsonb_build_object(
  'en_cola', (SELECT count(*) FROM public.podio_comercios_pendientes WHERE nombre = '__PRUEBA_TRIGGER__'),
  'motivo', (SELECT motivo FROM public.podio_comercios_pendientes WHERE nombre = '__PRUEBA_TRIGGER__'),
  'vacios_supervisor_nombre', (SELECT count(*) FROM public.podio_comercios_asignado
                                 WHERE supervisor_nombre IS NULL OR btrim(supervisor_nombre) = '')
) AS resultado;
ROLLBACK;
`;

const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: sql }),
});
const txt = await res.text();
console.log(res.ok ? txt : `HTTP ${res.status}: ${txt.slice(0, 1500)}`);
process.exit(res.ok ? 0 : 1);
