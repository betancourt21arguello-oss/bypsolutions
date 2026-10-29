import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const sql = fs.readFileSync(
  new URL("../supabase/migrations/20261029000002_equipo_empowerlink_inactivados.sql", import.meta.url),
  "utf8"
);
const uid = "11111111-1111-1111-1111-111111111111";
const db = await PGlite.create();
let failed = false;

const check = (condition, label, extra = "") => {
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}${extra ? ` :: ${extra}` : ""}`);
  if (!condition) failed = true;
};

const row = async (name) => (await db.query(
  "SELECT * FROM public.equipo_empowerlink WHERE nombre = $1",
  [name]
)).rows[0];

const accion = async (name, participanteId, action, comment = null, guide = null) => db.query(
  "SELECT public.rpc_actualizar_inactivacion_equipo($1, $2, $3, $4, $5)",
  [name, participanteId, action, comment, guide]
);

try {
  await db.exec(`
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '${uid}'::uuid $$;
    CREATE TABLE public.recruiters (id uuid PRIMARY KEY, role text NOT NULL);
    CREATE TABLE public.equipo_empowerlink (
      nombre text NOT NULL,
      horas_aprobadas text,
      no_aprobadas text,
      supervisor text,
      flag text,
      participante_id text,
      tiene_headmount boolean,
      estado text,
      suppervisot_id uuid,
      fuente text,
      created_at timestamptz,
      updated_at timestamptz,
      justificacion text,
      justificacion_at timestamptz,
      justificacion_by uuid,
      origen text,
      head_mount text,
      whatsapp text,
      correo_institucional text,
      buzon_creado boolean,
      clave_lista boolean,
      que_falta text,
      "PREV_MONTH" text
    );
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
    END $$;
    INSERT INTO public.recruiters (id, role) VALUES ('${uid}', 'supervisor');
    INSERT INTO public.equipo_empowerlink (nombre, horas_aprobadas, no_aprobadas, supervisor, participante_id, tiene_headmount, estado, suppervisot_id, origen, head_mount, buzon_creado, clave_lista)
    VALUES
      ('Pending', '10', '0', 'Supervisor', 'pending-id', true, 'activo', '${uid}', 'equipo', 'entregado', false, false),
      ('No Reentry', '20', '0', 'Supervisor', 'no-reentry-id', true, 'activo', '${uid}', 'equipo', 'entregado', false, false),
      ('Recommended', '30', '0', 'Supervisor', 'recommended-id', true, 'activo', '${uid}', 'equipo', 'entregado', false, false),
      ('Active', '40', '0', 'Supervisor', 'active-id', true, 'activo', '${uid}', 'equipo', 'entregado', false, false),
      ('Disabled', '50', '0', 'Supervisor', 'disabled-id', true, 'activo', '${uid}', 'equipo', 'entregado', false, false);
  `);

  await db.exec(sql);
  await db.exec(sql);
  check(true, "la migración aplica y es idempotente");

  await accion("Pending", "pending-id", "debe_devolver");
  let pending = await row("Pending");
  check(pending.inactivados === false && pending.estado_devolucion_headmount === "debe devolver headmount", "la devolución pendiente mantiene al miembro activo");
  const pendingReport = await db.query("SELECT nombre FROM public.get_informe_roster() WHERE nombre = 'Pending'");
  check(pendingReport.rows.length === 1, "el pendiente de devolución sigue apareciendo en Informediario");

  await accion("Pending", "pending-id", "agregar_guia", null, "GUIA-123");
  pending = await row("Pending");
  check(pending.guia_devolucion_headmount === "GUIA-123", "guarda el número de guía");

  await accion("Pending", "pending-id", "devuelto");
  pending = await row("Pending");
  check(pending.inactivados && pending.estado_devolucion_headmount === "devuelto" && pending.reingreso_recomendado && pending.motivo_inactivacion === "headmount_devuelto", "devuelto desactiva y recomienda reingreso");

  await accion("No Reentry", "no-reentry-id", "no_reingresar");
  const noReentry = await row("No Reentry");
  check(noReentry.inactivados && noReentry.motivo_inactivacion === "no_puede_reingresar" && noReentry.reingreso_recomendado === false, "registra que no puede reingresar");

  await accion("Recommended", "recommended-id", "reingreso_recomendado", "Buen desempeño y puntualidad");
  const recommended = await row("Recommended");
  check(recommended.inactivados && recommended.estado_devolucion_headmount === "exento" && recommended.reingreso_recomendado && recommended.comentario_reingreso === "Buen desempeño y puntualidad", "guarda comentario y recomendación positiva");

  await accion("Disabled", "disabled-id", "debe_devolver");
  await accion("Disabled", "disabled-id", "inhabilitar");
  const disabled = await row("Disabled");
  check(disabled.inactivados && disabled.estado_devolucion_headmount === "debe headmount" && disabled.motivo_inactivacion === "debe_headmount", "inhabilitar registra la deuda de headmount");

  let rejected = false;
  try {
    await accion("Pending", "pending-id", "reingreso_recomendado", " ");
  } catch {
    rejected = true;
  }
  check(rejected, "rechaza recomendación sin comentario");

  const report = await db.query("SELECT nombre FROM public.get_informe_roster() ORDER BY nombre");
  check(report.rows.length === 1 && report.rows[0]?.nombre === "Active", "Informediario conserva solo el miembro no desactivado", JSON.stringify(report.rows.map((r) => r.nombre)));

  const globalRows = await db.query("SELECT inactivados FROM public.get_equipo_global() WHERE nombre = 'No Reentry'");
  check(globalRows.rows[0]?.inactivados === true, "Global recibe el estado de desactivado");

  const supervisorRows = await db.query("SELECT count(*)::int AS total FROM public.get_equipo($1)", [uid]);
  check(supervisorRows.rows[0]?.total === 5, "el RPC conserva el roster completo para cálculos de pago");

  await db.query("UPDATE public.recruiters SET role = 'global' WHERE id = $1", [uid]);
  rejected = false;
  try {
    await accion("Pending", "pending-id", "debe_devolver");
  } catch {
    rejected = true;
  }
  check(rejected, "solo un supervisor autenticado puede actualizar su equipo");
} catch (error) {
  failed = true;
  console.error(error instanceof Error ? error.message : error);
} finally {
  await db.close().catch(() => {});
}

process.exit(failed ? 1 : 0);
