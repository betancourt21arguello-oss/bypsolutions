/**
 * E2E de la auto-asignacion, en una transaccion con ROLLBACK:
 *   1. crea una empresa productiva nueva con un asesor nuevo,
 *   2. crea el lead que la refiere con referrer='carian',
 *   3. corre aplicar_auto_asignacion_comercios(),
 *   4. comprueba que el asesor quedo asignado a Carian y que el bono respeta
 *      el umbral de 51 h.
 */
import fs from "fs";

const env = fs.readFileSync(".env", "utf8").replace(/^\uFEFF/, "");
const g = (k) =>
  env.split(/\r?\n/).find((l) => l.startsWith(k + "="))?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
const TOKEN = g("SUPABASE_ACCESS_TOKEN");
const REF = (g("VITE_SUPABASE_URL").match(/https?:\/\/([a-z0-9]+)\./) || [])[1];

const sql = `
BEGIN;
-- empresa nueva con 60 h del mes (supera el umbral) repartidas en 2 asesores
INSERT INTO public.leads_empresas_ia
  (owner_name, email, business_name, rif, address, motivation, situation, sector,
   activities, worker_count, hours_per_worker, estimated_hours, estimated_revenue,
   has_volume, guarantees_voluntary, guarantees_authenticity, fit_score, qualified, status, referrer)
VALUES
  ('Prueba Uno', 'prueba1@example.com', 'Empresa E2E', 'J-1', 'Dir', 'mot', 'idle', 'sec',
   '{}', 1, 60, 60, 100, true, true, true, 90, true, 'qualified', 'carian');

INSERT INTO public.podio_comercios
  (fecha, nombre, vista, medida, horas_del_dia, empresa, empresa_id, agente_id)
VALUES
  (CURRENT_DATE, '__E2E_ASESOR_A__', 'empresa', 'apr', 35, 'Empresa E2E', '__e2e_empresa__', '__e2e_agente_a__'),
  (CURRENT_DATE, '__E2E_ASESOR_B__', 'empresa', 'apr', 25, 'Empresa E2E', '__e2e_empresa__', '__e2e_agente_b__');

SELECT public.aplicar_auto_asignacion_comercios() AS apply;

SELECT jsonb_build_object(
  'asignados', (SELECT jsonb_agg(jsonb_build_object('nombre', nombre_comercio, 'sup', supervisor_nombre))
                  FROM public.podio_comercios_asignado
                 WHERE nombre_comercio LIKE '__E2E_ASESOR%'),
  'pendientes_del_test', (SELECT count(*) FROM public.podio_comercios_pendientes
                           WHERE nombre LIKE '__E2E_ASESOR%' AND resuelto_at IS NULL),
  'empresa_test', (SELECT to_jsonb(e) FROM public.get_empresas_podio(NULL, NULL) e
                    WHERE e.empresa = 'Empresa E2E'),
  'linea_a', (SELECT linea FROM public.agente_linea WHERE nombre = '__E2E_ASESOR_A__')
) AS resultado;
ROLLBACK;
`;

const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: sql }),
});
const txt = await res.text();
console.log(res.ok ? txt : `HTTP ${res.status}: ${txt.slice(0, 2000)}`);
process.exit(res.ok ? 0 : 1);
