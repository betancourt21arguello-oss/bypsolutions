// Comportamiento de jsonb ->> con valor JSON null: decide como escribir la
// lectura de step8_like_rating en el RPC (la 00066). Si ->> devuelve 'null'
// como texto, un cast directo a smallint revienta el INSERT entero.
import { PGlite } from "@electric-sql/pglite";

const db = await PGlite.create();
const r = await db.query(`
  SELECT ('{"a": null}'::jsonb)->>'a' IS NULL           AS null_como_sql_null,
         ('{"a": null}'::jsonb)->>'a'                    AS valor_texto,
         jsonb_typeof(('{"a": null}'::jsonb)->'a')       AS tipo,
         ('{"a": 7}'::jsonb)->>'a'                       AS numero_texto,
         NULLIF(('{"a": null}'::jsonb)->>'a', '')::smallint IS NULL AS cast_nulo_seguro
`);
console.log(JSON.stringify(r.rows[0], null, 2));
process.exit(0);
