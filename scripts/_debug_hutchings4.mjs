import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
const env = fs.readFileSync('.env','utf8');
const get = (k) => { const m = env.match(new RegExp('^'+k+'=(.*)$','m')); return m ? m[1].trim() : ''; };
const sb = createClient(get('VITE_SUPABASE_URL'), get('SUPABASE_SERVICE_ROLE_KEY'));

const { data, error } = await sb.from('v_daily_podio')
  .select('*')
  .ilike('nombre','%Hutchings%')
  .gte('fecha','2026-11-01').lt('fecha','2026-12-01')
  .order('fecha').limit(2);
console.log(error?.message || JSON.stringify(data, null, 2));
