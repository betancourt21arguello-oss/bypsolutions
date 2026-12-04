import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
const env = fs.readFileSync('.env','utf8');
const get = (k) => { const m = env.match(new RegExp('^'+k+'=(.*)$','m')); return m ? m[1].trim() : ''; };
const sb = createClient(get('VITE_SUPABASE_URL'), get('SUPABASE_SERVICE_ROLE_KEY'));

const { data, error } = await sb.rpc('get_podio_daily', { p_dias: 180 });
const rows = (Array.isArray(data) ? data : (data?.get_podio_daily || [])).filter(r => (r.nombre||'').toLowerCase().includes('hutchings') && r.fecha >= '2026-11-01' && r.fecha < '2026-12-01');
console.log('count', rows.length);
console.log('keys', Object.keys(rows[0]||{}));
console.log('sample', JSON.stringify(rows[0]));
console.log('sum horas_del_dia', rows.reduce((s,r)=>s+Number(r.horas_del_dia||0),0));
console.log('sum horas_aprobadas_dia', rows.reduce((s,r)=>s+Number(r.horas_aprobadas_dia||0),0));
console.log('has horas_aprobadas_dia', rows[0]?.horas_aprobadas_dia, 'verificado', rows[0]?.verificado);
