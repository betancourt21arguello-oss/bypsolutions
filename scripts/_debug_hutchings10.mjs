import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
const env = fs.readFileSync('.env','utf8');
const get = (k) => { const m = env.match(new RegExp('^'+k+'=(.*)$','m')); return m ? m[1].trim() : ''; };
const sb = createClient(get('VITE_SUPABASE_URL'), get('SUPABASE_SERVICE_ROLE_KEY'));

const { data, error } = await sb.from('equipo_empowerlink').select('*').ilike('nombre','%Hutchings%');
console.log(error?.message || JSON.stringify(data, null, 2));

const { data: d2, error: e2 } = await sb.from('daily_podio').select('fecha,horas_del_dia,horas_aprobadas_dia,nombre').ilike('nombre','%Hutchings%').order('fecha');
console.log('ALL DAILY SUM:', d2?.reduce((s,r)=>s+Number(r.horas_del_dia||0),0), 'count', d2?.length);
console.log('NOV SUM:', d2?.filter(r=>r.fecha>='2026-11-01'&&r.fecha<'2026-12-01').reduce((s,r)=>s+Number(r.horas_del_dia||0),0));
console.log('OCT SUM:', d2?.filter(r=>r.fecha>='2026-10-01'&&r.fecha<'2026-11-01').reduce((s,r)=>s+Number(r.horas_del_dia||0),0));

// Also check if there are other names that could be this person
const { data: d3 } = await sb.from('daily_podio').select('nombre').gte('fecha','2026-11-01').lt('fecha','2026-12-01');
const names = [...new Set((d3||[]).map(r=>r.nombre))].filter(n=>/andres|hutch|eduardo/i.test(n));
console.log('similar names in nov daily:', names);
