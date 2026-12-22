// ============================================================================
// envios-notificar · correo a operaciones por cada envio de headmount
//
// La dispara un trigger de public.headmount_envios (pg_net) cuando hay un aviso
// pendiente: envio nuevo, datos cambiados o envio cancelado.
//
// No usa nada de la peticion: procesa la cola de la base de datos y el
// destinatario es fijo, por eso va sin JWT (verify_jwt = false). Llamarla de
// mas no envia correos repetidos: cada aviso se reclama una sola vez.
// ============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const DESTINATARIO = "contacto@bypsolutionsbpo.com";
const PORTAL_URL = "https://bypsolutionsbpo.com/portal-app/envios";

interface Aviso {
  id: string;
  tipo: "nuevo" | "actualizado" | "cancelado";
  nombre: string;
  cedula: string;
  telefono: string;
  shipping_mode: string;
  direccion: string;
  estado: string;
  municipio: string;
  parroquia: string;
  oficina_zoom: string;
  supervisor: string;
}

const TITULO: Record<Aviso["tipo"], string> = {
  nuevo: "Nuevo envío de headmount",
  actualizado: "Envío de headmount actualizado",
  cancelado: "Envío de headmount CANCELADO",
};

const MODO: Record<string, string> = {
  cobro_destino: "Cobro en destino",
  envio_pagado: "Envío pagado",
};

const escapar = (v: string) =>
  v.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );

function correo(a: Aviso) {
  const filas: [string, string][] = [
    ["Nombre", a.nombre],
    ["Cédula", a.cedula],
    ["Teléfono", a.telefono],
    ["Modo de envío", MODO[a.shipping_mode] ?? a.shipping_mode],
    ["Oficina ZOOM", a.oficina_zoom],
    ["Dirección", a.direccion],
    ["Estado", a.estado],
    ["Municipio", a.municipio],
    ["Parroquia", a.parroquia],
    ["Supervisor", a.supervisor],
  ];
  const nota =
    a.tipo === "cancelado"
      ? "No enviar este headmount."
      : a.tipo === "actualizado"
        ? "Los datos cambiaron: usa los de este correo."
        : "";

  const texto = [
    TITULO[a.tipo],
    ...(nota ? [nota] : []),
    ...filas.map(([k, v]) => `${k}: ${v || "—"}`),
    "",
    `Gestionar en el portal: ${PORTAL_URL}`,
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1f2937">
      <h2 style="color:#7c3aed;margin:0 0 12px">${escapar(TITULO[a.tipo])}</h2>
      ${nota ? `<p style="margin:0 0 12px;font-weight:bold">${escapar(nota)}</p>` : ""}
      <table style="border-collapse:collapse;width:100%">
        ${filas
          .map(
            ([k, v]) =>
              `<tr><td style="padding:4px 12px 4px 0;color:#6b7280;vertical-align:top;white-space:nowrap">${escapar(k)}</td>` +
              `<td style="padding:4px 0">${escapar(v || "—")}</td></tr>`,
          )
          .join("")}
      </table>
      <p style="margin:20px 0 0"><a href="${PORTAL_URL}" style="color:#7c3aed">Gestionar en el portal</a></p>
    </div>`;

  return { subject: `${TITULO[a.tipo]}: ${a.nombre || a.cedula}`, html, text: texto };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // Sin clave de Resend no se reclama nada: los avisos quedan en cola.
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) return json({ error: "Falta RESEND_API_KEY" }, 500);

  const from = Deno.env.get("FROM_EMAIL") || "no-reply@bypsolutionsbpo.com";
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const { data, error } = await db.rpc("headmount_envios_reclamar_avisos");
  if (error) {
    console.error("[envios-notificar] no se pudo leer la cola:", error.message);
    return json({ error: "No se pudo leer la cola" }, 500);
  }

  let enviados = 0;
  let fallidos = 0;
  for (const aviso of (data ?? []) as Aviso[]) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: from.includes("<") ? from : `ByP Solutions <${from}>`,
          to: [DESTINATARIO],
          ...correo(aviso),
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);

      const { error: upd } = await db
        .from("headmount_envios")
        .update({ aviso_enviado_at: new Date().toISOString(), aviso_error: null })
        .eq("id", aviso.id);
      if (upd) console.error("[envios-notificar] correo enviado, no se anoto:", upd.message);
      enviados++;
    } catch (e) {
      fallidos++;
      const mensaje = e instanceof Error ? e.message : String(e);
      console.error("[envios-notificar] fallo el aviso", aviso.id, mensaje);
      // Vuelve a la cola, salvo que ya haya un aviso mas nuevo.
      await db
        .from("headmount_envios")
        .update({ aviso_pendiente: aviso.tipo, aviso_error: mensaje })
        .eq("id", aviso.id)
        .is("aviso_pendiente", null);
    }
  }

  return json({ enviados, fallidos });
});
