import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
const env = fs.readFileSync('.env','utf8');
const get = (k) => { const m = env.match(new RegExp('^'+k+'=(.*)$','m')); return m ? m[1].trim() : ''; };
const sb = createClient(get('VITE_SUPABASE_URL'), get('SUPABASE_SERVICE_ROLE_KEY'));

const { data: tables, error } = await sb.from('information_schema.tables' ).select('table_name').eq('table_schema','public').ilike('table_name','%ajuste%');
console.log('tables', tables, error?.message);
