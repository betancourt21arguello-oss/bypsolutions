// Reproduce POR QUE `upsert: true` es incompatible con la politica de INSERT
// del bucket `headmount_contracts`.
//
// EL HECHO
// --------
// En produccion (medido el 2026-09-30, scripts/_probe_headmount_upload.mjs):
//
//   upload SIN upsert  -> 200
//   upload CON upsert  -> 400 "new row violates row-level security policy"
//
// Es el mismo bucket, la misma anon key y la misma politica. Lo unico que
// cambia es `upsert: true`.
//
// EL MECANISMO
// ------------
// `upsert: true` no es "INSERT si no existe": Storage lo resuelve como
// `INSERT ... ON CONFLICT (bucket_id, name) DO UPDATE`. Y una sentencia con
// `ON CONFLICT DO UPDATE` esta sujeta a las politicas de RLS de la TABLA
// COMPLETA, no solo a la de INSERT: Postgres exige que el rol pueda tambien
// SELECCIONAR la fila que va a resolver el conflicto y ACTUALIZARLA.
//
// La migracion 00058 deja el bucket deliberadamente en solo-INSERT para `anon`
// (no hay ni SELECT ni UPDATE), asi que el ON CONFLICT no puede pasar: de ahi
// el "new row violates row-level security policy", que en realidad es la
// segunda mitad de una operacion de dos.
//
// Uso: node scripts/_test_storage_upsert_rls.mjs
import { PGlite } from "@electric-sql/pglite";

const db = await PGlite.create();

await db.exec(`
  CREATE SCHEMA IF NOT EXISTS storage;

  CREATE TABLE IF NOT EXISTS storage.objects (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id     text NOT NULL,
    name          text NOT NULL,
    owner         uuid,
    created_at    timestamptz DEFAULT now(),
    updated_at    timestamptz DEFAULT now()
  );

  CREATE UNIQUE INDEX idx_objects_current_version
    ON storage.objects (bucket_id, name) WHERE owner IS NULL;

  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
      CREATE ROLE anon;
    END IF;
  END $$;

  GRANT USAGE ON SCHEMA storage TO anon;
  GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon;
`);

// EXACTAMENTE la politica de la 00058: solo INSERT, para anon.
await db.exec(`
  CREATE POLICY "Allow uploads to headmount_contracts bucket"
    ON storage.objects FOR INSERT TO anon
    WITH CHECK (bucket_id = 'headmount_contracts');
`);

const comoAnon = async (sql) => {
  const r = await db.exec(`SET LOCAL ROLE anon; ${sql}`);
  return r;
};
const comoDueño = (sql) => db.exec(sql);

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};
const comoAnonLimpio = async (sql) => {
  try {
    await comoAnon(sql);
    return { ok: true };
  } catch (e) {
    return { ok: false, msg: String(e.message || e).split("\n")[0] };
  }
};

// --- 1. INSERT a pelo, como el bucket de las otrasPoliticas ----------------
await comoDueño(`
  INSERT INTO storage.objects (bucket_id, name) VALUES ('headmount_contracts','sin-upsert.png');
`);
const liso = await comoAnonLimpio(`
  INSERT INTO storage.objects (bucket_id, name) VALUES ('headmount_contracts','liso.png');
`);
ok("INSERT simple (lo que hace uploadFileToSupabase sin upsert)", liso.ok, liso.msg || "");

// --- 2. El mismo INSERT pero con la clausula ON CONFLICT ------------------
// Esto es lo que Storage genera por detras de `upsert: true`.
const conUpsert = await comoAnonLimpio(`
  INSERT INTO storage.objects (bucket_id, name) VALUES ('headmount_contracts','con-upsert.png')
  ON CONFLICT (bucket_id, name) WHERE owner IS NULL DO UPDATE SET updated_at = now();
`);
ok(
  "INSERT ... ON CONFLICT DO UPDATE (lo que hace `upsert: true`) FALLA sin politica de UPDATE",
  !conUpsert.ok && /row-level security/i.test(conUpsert.msg || ""),
  conUpsert.msg || "(no fallo: el banco no reproduce el problema)"
);

// --- 3. Con UPDATE y SELECT para anon, el mismo upsert pasa ---------------
await db.exec(`
  CREATE POLICY "probe_update_anon" ON storage.objects
    FOR UPDATE TO anon USING (bucket_id = 'headmount_contracts')
    WITH CHECK (bucket_id = 'headmount_contracts');
  CREATE POLICY "probe_select_anon" ON storage.objects
    FOR SELECT TO anon USING (bucket_id = 'headmount_contracts');
`);
const conPermisos = await comoAnonLimpio(`
  INSERT INTO storage.objects (bucket_id, name) VALUES ('headmount_contracts','con-upsert.png')
  ON CONFLICT (bucket_id, name) WHERE owner IS NULL DO UPDATE SET updated_at = now();
`);
ok(
  "el mismo ON CONFLICT pasa en cuanto anon tiene SELECT+UPDATE (confirma que el ON CONFLICT es la causa)",
  conPermisos.ok,
  conPermisos.msg || ""
);

// --- 4. Y UPDATE POR SI SOLO no sirve: el arreglo NO es "dar UPDATE" -------
// Con UPDATE pero sin SELECT, el ON CONFLICT vuelve a fallar. Y SELECT para
// `anon` sobre este bucket no es una opcion: abriria la lectura de los
// contratos firmados de todos los postulantes. Por eso el arreglo es quitar el
// `upsert`, no abrir el bucket.
await db.exec(`
  DROP POLICY probe_select_anon ON storage.objects;
  DELETE FROM storage.objects WHERE name = 'con-upsert.png';
`);
const soloUpdate = await comoAnonLimpio(`
  INSERT INTO storage.objects (bucket_id, name) VALUES ('headmount_contracts','solo-update.png')
  ON CONFLICT (bucket_id, name) WHERE owner IS NULL DO UPDATE SET updated_at = now();
`);
ok(
  "UPDATE sin SELECT NO alcanza -> el arreglo es quitar `upsert`, no abrir el bucket",
  !soloUpdate.ok,
  soloUpdate.msg || ""
);

// --- 5. El camino que se va a usar en el cliente: INSERT sin ON CONFLICT ----
const final = await comoAnonLimpio(`
  INSERT INTO storage.objects (bucket_id, name) VALUES ('headmount_contracts','final.png');
`);
ok("el camino del arreglo (INSERT a pelo) funciona con la politica de la 00058", final.ok, final.msg || "");

console.log(
  fallos === 0
    ? "\nTodo PASS. Conclusion: el `upsert: true` es incompatible con un bucket de solo-INSERT."
    : `\n${fallos} FAIL. La conclusion del comentario de cabecera hay que revisarla.`
);
process.exit(fallos === 0 ? 0 : 1);
