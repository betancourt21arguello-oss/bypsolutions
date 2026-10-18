import https from 'https';

const TOK = 'sbp_279c91165c5791ad931baae64d5e73a77856c584';
const REF = 'gqairkxdsezjodrlvsue';

const q = (sql) =>
  new Promise((res, rej) => {
    const body = JSON.stringify({ query: sql });
    const req = https.request(
      'https://api.supabase.com/v1/projects/' + REF + '/database/query',
      {
        method: 'POST',
        headers: {
          apikey: TOK,
          Authorization: 'Bearer ' + TOK,
          'Content-Type': 'application/json',
        },
      },
      (r) => {
        let d = '';
        r.on('data', (c) => (d += c));
        r.on('end', () => {
          try {
            res(JSON.parse(d));
          } catch {
            res({ raw: d });
          }
        });
      }
    );
    req.on('error', rej);
    req.write(body);
    req.end();
  });

(async () => {
  console.log('EMPRESA_ID TYPE:', JSON.stringify(await q("SELECT column_name, data_type, udt_name FROM information_schema.columns WHERE table_schema='public' AND table_name='podio_comercios' AND column_name='empresa_id'")));
  console.log('ALL PODIO COLS:', JSON.stringify(await q("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='podio_comercios' ORDER BY ordinal_position")));
  console.log('RECRUITER DANIELA:', JSON.stringify(await q("SELECT id, full_name, role FROM public.recruiters WHERE id='96f596b5-27a1-4b36-ba45-1efb3c46da3b'")));
  console.log('RECRUITERS ALL:', JSON.stringify(await q("SELECT id, full_name, role FROM public.recruiters WHERE role='supervisor' ORDER BY full_name")));
})();
