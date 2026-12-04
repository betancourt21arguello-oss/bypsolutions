import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
const env = fs.readFileSync('.env','utf8');
const get = (k) => { const m = env.match(new RegExp('^'+k+'=(.*)$','m')); return m ? m[1].trim() : ''; };
const url = get('VITE_SUPABASE_URL');
const key = get('SUPABASE_SERVICE_ROLE_KEY');
const sb = createClient(url, key);
const nombre = 'Andres Eduardo Hutchings Hernandez';

const { data: mes, error: e1 } = await sb.rpc('get_podio_mes', { p_mes: '2026-11-01' });
if (e1) console.log('mes err', e1.message);
else {
  const row = (mes||[]).find(r => (r.nombre||'').toLowerCase().includes('hutchings'));
  console.log('MES ROW:', JSON.stringify(row, null, 2));
}

const { data: eq, error: e2 } = await sb.rpc('get_podio_equipo');
if (e2) console.log('eq err', e2.message);
else {
  const row = (eq||[]).find(r => (r.nombre||'').toLowerCase().includes('hutchings'));
  console.log('EQUIPO ROW:', JSON.stringify({nombre:row?.nombre, horas_aprobadas:row?.horas_aprobadas, prev_month:row?.prev_month, tier:row?.tier, email:row?.email, no_aprobadas:row?.no_aprobadas}, null, 2));
}

const { data: daily, error: e3 } = await sb.from('daily_podio').select('fecha,horas_del_dia,horas_aprobadas_dia,fuente_verif,en_espera_qc').ilike('nombre','%Hutchings%').gte('fecha','2026-11-01').lt('fecha','2026-12-01').order('fecha');
if (e3) console.log('daily err', e3.message);
else console.log('DAILY NOV COUNT:', daily.length, 'SUM horas_del_dia:', daily.reduce((s,r)=>s+Number(r.horas_del_dia||0),0), 'SUM aprobadas_dia:', daily.reduce((s,r)=>s+Number(r.horas_aprobadas_dia||0),0));
if (daily && daily.length) console.log('DAILY SAMPLE:', JSON.stringify(daily.slice(0,3)), '...', JSON.stringify(daily.slice(-3)));

const { data: dailyAll, error: e4 } = await sb.from('daily_podio').select('fecha').ilike('nombre','%Hutchings%').order('fecha');
if (e4) console.log('dailyAll err', e4.message);
else console.log('ALL DATES:', dailyAll.map(r=>r.fecha).join(', '));
