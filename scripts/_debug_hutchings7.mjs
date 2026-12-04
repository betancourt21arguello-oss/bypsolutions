import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
const env = fs.readFileSync('.env','utf8');
const get = (k) => { const m = env.match(new RegExp('^'+k+'=(.*)$','m')); return m ? m[1].trim() : ''; };
const sb = createClient(get('VITE_SUPABASE_URL'), get('SUPABASE_SERVICE_ROLE_KEY'));

const { data, error } = await sb.rpc('get_podio_ajustes_manuales');
console.log(error?.message || 'ok', Array.isArray(data)?data.length:'');
const h = (data||[]).filter(r => (r.nombre||'').toLowerCase().includes('hutchings'));
console.log('hutchings ajustes', JSON.stringify(h));
