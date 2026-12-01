import { createClient } from '@supabase/supabase-js';
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_SERVICE_KEY);

async function main() {
  const { data } = await sb.from('minute_qa_accounts').select('email,label,last_seen_at').ilike('label', '%Liliana%').limit(5);
  console.log('Accounts found:', data);
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
