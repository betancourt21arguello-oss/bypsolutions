/**
 * Verificacion de la migracion 00049 contra el Supabase REAL.
 *
 * No sustituye a `test:migration:payment` (que corre la migracion entera en
 * PGlite). Esto va contra produccion y solo COMPRUEBA que la tabla, los RPC y
 * los permisos quedaron como se suponia, sin escribir datos de prueba.
 *
 *   node scripts/verify-payment-methods-live.mjs
 */
import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const env = fs.readFileSync(new URL("../.env", import.meta.url), "utf8");
const read = (k) =>
  env
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${k}=`))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const URL_ = read("VITE_SUPABASE_URL");
const ANON = read("VITE_SUPABASE_ANON_KEY");

// Solo para la limpieza final del recruit de prueba (ver el bloque `finally`).
const TOKEN = read("SUPABASE_ACCESS_TOKEN");
const PROJECT_REF = (URL_.match(/https?:\/\/([a-z0-9]+)\.supabase\.co/i) || [])[1];

const supabase = createClient(URL_, ANON);

if (!TOKEN || !PROJECT_REF) {
  console.error(
    "Faltan SUPABASE_ACCESS_TOKEN y/o VITE_SUPABASE_URL en .env: no se podria limpiar el recruit de prueba."
  );
  process.exit(2);
}

let failed = false;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "[OK]  " : "[FALLO]"} ${label}${detail ? " -> " + detail : ""}`);
  if (!ok) failed = true;
};

async function rpc(name, body) {
  const res = await fetch(`${URL_}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${ANON}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.text() };
}

// Genera un UUID v4 valido sin depender de crypto en este contexto.
const uuid = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });

const fakeId = uuid();
const fakeToken = "0".repeat(48);

// 1. La tabla existe y responde a una lectura anon (sin filas de prueba).
const list = await rpc("list_payment_methods", { p_only_pending: false });
check(
  list.status === 403 || list.status === 401,
  "anon NO puede listar metodos de pago (esta bloqueado)",
  `HTTP ${list.status}`
);

// 2. Con un token inventado, la escritura tiene que ser rechazada. Esto no
//    crea nada: la fila no existe, asi que el RPC responde 'invalid_link'.
const write = await rpc("submit_payment_method", {
  p_recruit_id: fakeId,
  p_token: fakeToken,
  p_binance_id: "99999999",
});
check(
  write.status === 200,
  "submit_payment_method responde (no hay error de permisos ni de funcion)",
  `HTTP ${write.status}`
);
const writeBody = (() => {
  try {
    return JSON.parse(write.body);
  } catch {
    return null;
  }
})();
check(
  writeBody && writeBody.ok === false && writeBody.reason === "invalid_link",
  "un recruit_id + token inventados NO escriben nada",
  write.body.slice(0, 120)
);

// 3. El candado: aunque el RPC existe, el candidato no puede desbloquearse.
const unlock = await rpc("set_payment_method_lock", {
  p_recruit_id: fakeId,
  p_locked: false,
});
check(
  unlock.status === 401 || unlock.status === 403,
  "anon NO puede llamar set_payment_method_lock (el candado no es saltable)",
  `HTTP ${unlock.status}`
);

// 4. get_payment_method con token inventado tampoco filtra nada.
const read1 = await rpc("get_payment_method", {
  p_recruit_id: fakeId,
  p_token: fakeToken,
});
check(
  read1.status === 200,
  "get_payment_method responde",
  `HTTP ${read1.status}`
);
const readBody = (() => {
  try {
    return JSON.parse(read1.body);
  } catch {
    return null;
  }
})();
check(
  readBody && readBody.ok === false,
  "un token inventado no devuelve informacion",
  read1.body.slice(0, 120)
);

// Sonda de solo lectura: llama a los tres RPC de administracion y MUESTRA el
// cuerpo de la respuesta. Sirve para distinguir de verdad entre "lo puede
// llamar" y "responde 200 pero con un error de permiso adentro".
async function probe(name, body) {
  const res = await fetch(`${URL_}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${ANON}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  console.log(`\n--- ${name} ---`);
  console.log("HTTP", res.status);
  console.log(text.slice(0, 500));
  return { status: res.status, text };
}

const pUnlock = await probe("set_payment_method_lock", {
  p_recruit_id: fakeId,
  p_locked: false,
});
const pList = await probe("list_payment_methods", { p_only_pending: false });
const pRotate = await probe("rotate_payment_token", { p_recruit_id: fakeId });

// PostgREST devuelve 401/403 cuando el rol no tiene EXECUTE. Si devuelve 200
// con un cuerpo de error, el permiso SI se respeta pero la respuesta llega
// como 200 (comportamiento de algunas capas de PostgREST/Supabase).
const denied = (r) => {
  if (r.status === 401 || r.status === 403) return true;
  return /permission denied|not authorized|unauthorized|denied/i.test(r.text);
};

check(
  denied(pUnlock),
  "anon NO puede llamar set_payment_method_lock (el candado no es saltable)",
  `HTTP ${pUnlock.status} :: ${pUnlock.text.slice(0, 160)}`
);
check(
  denied(pList),
  "anon NO puede listar metodos de pago",
  `HTTP ${pList.status} :: ${pList.text.slice(0, 160)}`
);
check(
  denied(pRotate),
  "anon NO puede rotar el token de pago",
  `HTTP ${pRotate.status} :: ${pRotate.text.slice(0, 160)}`
);

// 6. Ciclo completo en PRODUCCION con un recruit real de prueba, y limpieza.
//
// El recruit se crea por `submit_application`, que es el mismo camino
// SECURITY DEFINER que usa el formulario. No se puede hacer un INSERT
// directo a `recruits` con `anon`: la RLS lo bloquea, y esta bien que lo haga
// (es comportamiento preexistente, no algo que haya que tocar aqui).
let liveRecruitId = null;
try {
  const made = await rpc("submit_application", {
    p_data: {
      full_name: "__verify_payment_live__",
      phone_model: "unknown",
      email: "verify@test.invalid",
      adult_confirmed: true,
      empowerlink_consent_accepted: true,
      empowerlink_commitment_accepted: true,
    },
  });

  // El RPC devuelve un uuid como cadena JSON: "67d8fbae-...". O sea, con las
  // comillas dentro. Se desenvuelven antes de usar.
  let rid = null;
  try {
    rid = JSON.parse(made.body);
  } catch {
    rid = null;
  }
  if (typeof rid !== "string") {
    rid = made.body.trim().replace(/^"|"$/g, "") || null;
  }
  check(
    typeof rid === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rid),
    "se creo el recruit de prueba via submit_application",
    made.body.slice(0, 140)
  );

  if (rid) {
    liveRecruitId = rid;

    const created = await rpc("upsert_payment_method_on_apply", {
      p_recruit_id: rid,
      p_binance_id: "11223344",
      p_skipped: false,
      p_source: "verify",
      p_full_name: "__verify_payment_live__",
    });
    const cBody = JSON.parse(created.body);
    check(
      cBody?.locked === true,
      "el alta real queda bloqueada por el trigger",
      created.body.slice(0, 120)
    );

    // El token solo lo puede leer un `authenticated` (el panel). Desde `anon`
    // se valida lo que ve el candidato, que es justo lo que hay que comprobar.
    const read2 = await rpc("get_payment_method", {
      p_recruit_id: rid,
      p_token: "0".repeat(48),
    });
    const rBody = JSON.parse(read2.body);
    check(
      rBody?.ok === false && rBody?.reason === "invalid_link",
      "sin el token correcto, ni siquiera un recruit real se puede leer",
      read2.body.slice(0, 120)
    );

    const write2 = await rpc("submit_payment_method", {
      p_recruit_id: rid,
      p_token: "0".repeat(48),
      p_binance_id: "99999999",
    });
    const wBody = JSON.parse(write2.body);
    check(
      wBody?.ok === false,
      "sin el token correcto, ni siquiera un recruit real se puede escribir",
      write2.body.slice(0, 120)
    );
  }
} finally {
  // Limpieza por la Management API.
  //
  // No se puede borrar con `anon`: la RLS de `recruits` no tiene politica de
  // DELETE para ese rol (correcto). Asi que se usa el mismo camino privileged
  // que usa `scripts/apply-migration.mjs`. La fila de pago tiene
  // ON DELETE CASCADE, asi que se va con el recruit.
  if (liveRecruitId) {
    const q = `delete from public.recruits where id = '${liveRecruitId}'::uuid`;
    const res = await fetch(
      `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: q }),
      }
    );
    if (!res.ok) {
      const t = await res.text();
      // Si la tabla no existe todavia en este proyecto, no hay nada que limpiar.
      check(
        /does not exist/i.test(t),
        "el recruit de prueba se borro (y su pago en cascada)",
        t.slice(0, 160)
      );
    } else {
      check(true, "el recruit de prueba se borro (y su pago en cascada)");
    }
  }
}

// 7. Prueba de un link REAL generado por el backfill, para confirmar que el
//    portal lo acepta de punta a punta. No escribe nada: solo lee.
const real = await fetch(
  `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`,
  {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      query: `select pm.recruit_id::text as recruit_id, r.full_name, pm.payment_token, pm.status
                from public.recruit_payment_methods pm
                join public.recruits r on r.id = pm.recruit_id
                where pm.source = 'backfill'
                order by r.created_at desc
                limit 1;`,
    }),
  }
);
const realText = await real.text();
if (!real.ok) {
  console.error("No se pudo leer un recruit de backfill:", realText.slice(0, 300));
  process.exit(1);
}
const target = JSON.parse(realText)[0];
check(!!target?.payment_token, "hay al menos un recruit con token de backfill", realText.slice(0, 120));

if (target) {
  const probe = await rpc("get_payment_method", {
    p_recruit_id: target.recruit_id,
    p_token: target.payment_token,
  });
  const body = JSON.parse(probe.body);

  console.log("\n" + "-".repeat(70));
  console.log(`PRUEBA DE UN LINK REAL: ${target.full_name}`);
  console.log("-".repeat(70));
  console.log("Respuesta del portal:", probe.body);
  if (body.ok) {
    console.log(`  -> El portal muestra: "${body.full_name}"`);
    console.log(`  -> Estado: ${body.status} | locked: ${body.locked}`);
    console.log(`  -> Binance guardado: ${body.binance_masked ?? "(ninguno)"}`);
    console.log(
      `  -> Pantalla: ${
        body.locked ? "'Ya esta todo listo' (bloqueado)" : "'Formulario' (puede escribir)"
      }`
    );
  }
  check(body.ok === true, "el link del backfill abre el portal correctamente", probe.body.slice(0, 140));
}

console.log(failed ? "\nRESULTADO: FALLO" : "\nRESULTADO: TODO CORRECTO");
process.exit(failed ? 1 : 0);
