import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
const env = fs.readFileSync('.env','utf8');
const get = (k) => { const m = env.match(new RegExp('^'+k+'=(.*)$','m')); return m ? m[1].trim() : ''; };
const sb = createClient(get('VITE_SUPABASE_URL'), get('SUPABASE_SERVICE_ROLE_KEY'));

const { data, error } = await sb.from('daily_podio')
  .select('fecha,horas_del_dia,horas_aprobadas_dia,fuente_verif,en_espera_qc,nombre')
  .ilike('nombre','%Hutchings%')
  .gte('fecha','2026-11-01').lt('fecha','2026-12-01')
  .order('fecha');
if (error) { console.log(error.message); process.exit(1); }
for (const r of data) console.log(`${r.fecha}\tdel=${r.horas_del_dia}\taprob=${r.horas_aprobadas_dia}\tqc=${r.en_espera_qc}\tverif=${r.fuente_verif}`);

const { data: rpc } = await sb.rpc('get_podio_mes', { p_mes: '2026-11-01' });
const row = (rpc||[]).find(r => (r.nombre||'').toLowerCase().includes('hutchings'));
console.log('RPC MES:', JSON.stringify(row));

const { data: rpcDaily } = await sb.rpc('get_podio_daily', { p_dias: 180 });
const rows = (Array.isArray(rpcDaily) ? rpcDaily : (rpcDaily?.get_podio_daily || [])).filter(r => (r.nombre||'').toLowerCase().includes('hutchings') && r.fecha >= '2026-11-01' && r.fecha < '2026-12-01').sort((a,b)=>a.fecha.localeCompare(b.fecha));
console.log('RPC DAILY NOV COUNT:', rows.length, 'SUM del:', rows.reduce((s,r)=>s+Number(r.horas_del_dia||0),0), 'SUM aprob_dia:', rows.reduce((s,r)=>s+Number(r.horas_aprobadas_dia||0),0));
console.log('RPC DAILY SAMPLE:', JSON.stringify(rows.slice(0,2)));
