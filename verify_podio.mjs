import fs from 'fs';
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
  console.log('FUNCTION EXISTS:', JSON.stringify(await q("SELECT proname FROM pg_proc WHERE proname='get_podio_comercios_asignados'")));
  console.log('COUNTS BY SUPERVISOR:', JSON.stringify(await q('SELECT supervisor_id, count(*) AS n FROM public.podio_comercios_asignado GROUP BY supervisor_id ORDER BY supervisor_id')));
  console.log('DANIELA ROWS:', JSON.stringify(await q("SELECT nombre_comercio, supervisor_id, supervisor_nombre FROM public.podio_comercios_asignado WHERE supervisor_id='96f596b5-27a1-4b36-ba45-1efb3c46da3b' ORDER BY nombre_comercio")));
  console.log('RPC DANIELA:', JSON.stringify(await q("SELECT * FROM public.get_podio_comercios_asignados('96f596b5-27a1-4b36-ba45-1efb3c46da3b')")));
})();
