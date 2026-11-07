import fs from 'fs';
import https from 'https';

const TOK = 'sbp_279c91165c5791ad931baae64d5e73a77856c584';
const REF = 'gqairkxdsezjodrlvsue';
const files = [
  'supabase/migrations/20260101000067_recruits_sinaprobar.sql',
  'supabase/migrations/20260101000068_create_recruit_initial_referido.sql',
  'supabase/migrations/20260101000069_update_recruit_personal_data_sinaprobar.sql',
  'supabase/migrations/20260101000071_create_podio_comercios_asignado.sql',
  'supabase/migrations/20260101000072_poblar_podio_comercios_asignado.sql',
  'supabase/migrations/20260101000073_rpc_get_podio_comercios_asignados.sql',
];

function runSql(sql) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ query: sql });
    const req = https.request(
      `https://api.supabase.com/v1/projects/${REF}/database/query`,
      {
        method: 'POST',
        headers: {
          apikey: TOK,
          Authorization: `Bearer ${TOK}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            resolve({ raw: data });
          }
        });
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

(async () => {
  for (const f of files) {
    const sql = fs.readFileSync(f, 'utf-8');
    try {
      const result = await runSql(sql);
      console.log(`APPLIED: ${f}`, JSON.stringify(result).slice(0, 300));
    } catch (e) {
      console.error(`ERROR ${f}:`, e.message);
    }
  }
})();
