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
  console.log(
    'ASIGNADO COLS:',
    JSON.stringify(
      await q(
        "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name='podio_comercios_asignado' ORDER BY ordinal_position"
      )
    )
  );
  console.log(
    'RECRUITER JOIN CHECK:',
    JSON.stringify(
      await q(
        "SELECT e.nombre, e.suppervisot_id, r.full_name FROM public.equipo_empowerlink e JOIN public.recruiters r ON r.id=e.suppervisot_id WHERE e.suppervisot_id='96f596b5-27a1-4b36-ba45-1efb3c46da3b' LIMIT 5"
      )
    )
  );
})();
