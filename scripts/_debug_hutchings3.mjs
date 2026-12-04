import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
const env = fs.readFileSync('.env','utf8');
const get = (k) => { const m = env.match(new RegExp('^'+k+'=(.*)$','m')); return m ? m[1].trim() : ''; };
const sb = createClient(get('VITE_SUPABASE_URL'), get('SUPABASE_SERVICE_ROLE_KEY'));

const { data: ajustes, error: e1 } = await sb.from('ajustes_manuales_podio').select('*').ilike('nombre','%Hutchings%');
console.log('AJUSTES:', JSON.stringify(ajustes, null, 2), e1?.message || '');

const { data: overrides, error: e2 } = await sb.from('pagos_override_mensuales').select('*').ilike('nombre','%Hutchings%');
console.log('OVERRIDES:', JSON.stringify(overrides, null, 2), e2?.message || '');

const { data: t2daily, error: e3 } = await sb.from('equipo_tier2_daily').select('*').or('nombre.ilike.%Hutchings%,email.ilike.%hutchings%');
console.log('T2 DAILY:', JSON.stringify(t2daily, null, 2), e3?.message || '');

const { data: snap, error: e4 } = await sb.from('equipo_snapshot').select('fecha,horas_aprobadas,en_espera_qc,no_aprobadas,nombre').ilike('nombre','%Hutchings%').gte('fecha','2026-11-01').lt('fecha','2026-12-01').order('fecha');
console.log('SNAP NOV:', JSON.stringify(snap, null, 2), e4?.message || '');

const { data: semanal, error: e5 } = await sb.from('podio_semanal').select('*').ilike('nombre','%Hutchings%').gte('semana_inicio','2026-10-25').lte('semana_inicio','2026-11-30').order('semana_inicio');
console.log('SEMANAL:', JSON.stringify(semanal, null, 2), e5?.message || '');

const { data: fn } = await sb.rpc('get_podio_mes', { p_mes: '2026-11-01' });
const r = (fn||[]).find(x=>(x.nombre||'').toLowerCase().includes('hutchings'));
console.log('MES ROW AGAIN:', JSON.stringify(r));

const { data: rpcDef, error: e6 } = await sb.rpc('sql', { q: "select prosrc from pg_proc where proname='get_podio_mes'" });
console.log('RPCDEF err:', e6?.message || '');
