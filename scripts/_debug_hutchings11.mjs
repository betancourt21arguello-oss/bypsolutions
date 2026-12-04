import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
const env = fs.readFileSync('.env','utf8');
const get = (k) => { const m = env.match(new RegExp('^'+k+'=(.*)$','m')); return m ? m[1].trim() : ''; };
const sb = createClient(get('VITE_SUPABASE_URL'), get('SUPABASE_SERVICE_ROLE_KEY'));

// Check the v_daily_podio view definition indirectly by looking at the RPC
const { data, error } = await sb.rpc('get_podio_mes', { p_mes: '2026-11-01' });
// also look up all Hutchings-like rows in the RPC response
const rows = (data||[]).filter(r => /hutch|andres eduardo h/i.test(r.nombre||''));
console.log(JSON.stringify(rows, null, 2));

// check horas_aprobadas_mes is 18 or 36.6? user says "36.6 horas de noviembre 2026 que es lo que figura en supabase"
// Check any other table that may hold 36.6
const { data: eq } = await sb.from('equipo_empowerlink').select('nombre,horas_aprobadas,prev_month,no_aprobadas,en_espera_qc').ilike('nombre','%Hutchings%');
console.log('eq:', JSON.stringify(eq));

// check the view definition via pg_get_viewdef workaround not available; check migration 052 again
// Also check the actual verificado status from daily_podio
const { data: dp } = await sb.from('daily_podio').select('fecha,horas_del_dia,horas_aprobadas_dia,fuente_verif').ilike('nombre','%Hutchings%').gte('fecha','2026-11-01').lt('fecha','2026-12-01');
const sum = dp?.reduce((s,r)=>s+Number(r.horas_del_dia||0),0);
const sumA = dp?.reduce((s,r)=>s+Number(r.horas_aprobadas_dia||0),0);
const anyVerif = dp?.some(r=>r.fuente_verif);
console.log('nov sum del', sum, 'sum aprob_dia', sumA, 'any verif', anyVerif, 'count', dp?.length);

// Check get_podio_mes definition in latest migrations - 051 had it, 052 replaced it
console.log('RPC returns horas_aprobadas_mes =', rows[0]?.horas_aprobadas_mes);
