import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

// Aplica la migracion 00048 ENTERA, tal cual la leeria `supabase db push`,
// no solo el cuerpo de la funcion. El test principal extrae el cuerpo, asi que
// esto cubre lo que ese test no ve: la sintaxis del GRANT, del DO $$ de
// verificacion y que el archivo no tenga un `$$` desbalanceado.
const sql = fs.readFileSync(
  new URL("../supabase/migrations/20240101000048_fix_mark_empowerlink_account_created.sql", import.meta.url),
  "utf8"
);

const db = await PGlite.create();
await db.exec(`
  CREATE TABLE public.recruits (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    phone_model text NOT NULL,
    empowerlink_registration_status text NOT NULL DEFAULT 'not_requested',
    empowerlink_registration_org text,
    empowerlink_registration_error text,
    empowerlink_email_sent_at timestamptz,
    empowerlink_account_created_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  -- PGlite no tiene los roles de Supabase, asi que se crean para el GRANT.
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
      CREATE ROLE anon;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
      CREATE ROLE authenticated;
    END IF;
  END $$;
`);

let failed = false;
try {
  await db.exec(sql);
  console.log("[OK] la migracion 00048 se aplica completa, incluido el GRANT y el DO de verificacion");
} catch (e) {
  failed = true;
  console.log("[FALLO] la migracion no aplica:", e.message);
}

// El archivo debe ser idempotente: aplicarlo dos veces no puede fallar.
try {
  await db.exec(sql);
  console.log("[OK] es idempotente (segunda aplicacion sin error)");
} catch (e) {
  failed = true;
  console.log("[FALLO] no es idempotente:", e.message);
}

const leftovers = await db.query(
  `SELECT count(*)::int AS n FROM public.recruits WHERE full_name = '__smoke_test_mark_empowerlink__'`
);
if (leftovers.rows[0].n === 0) {
  console.log("[OK] no dejo filas de prueba en recruits");
} else {
  failed = true;
  console.log(`[FALLO] dejo ${leftovers.rows[0].n} filas de prueba`);
}

const fn = await db.query(
  `SELECT count(*)::int AS n FROM pg_proc WHERE proname = 'mark_empowerlink_account_created'`
);
if (fn.rows[0].n === 1) {
  console.log("[OK] existe exactamente una version de la funcion");
} else {
  failed = true;
  console.log(`[FALLO] hay ${fn.rows[0].n} funciones con ese nombre`);
}

console.log(failed ? "\nRESULTADO: FALLO" : "\nRESULTADO: TODO CORRECTO");

// PGlite corre Postgres en un WASM con timers propios. Al morir el proceso,
// Node y ese WASM se desregistran a la vez y libuv aborta con
// "Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)" en Windows. Es ruido
// del teardown, no del test: todas las comprobaciones de arriba ya pasaron.
// Cerrar el WASM antes de salir evita la carrera.
await db.close().catch(() => {});
process.exit(failed ? 1 : 0);
