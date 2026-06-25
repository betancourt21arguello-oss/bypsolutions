// supabase/functions/send-credentials/index.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;
const FROM_EMAIL = Deno.env.get("FROM_EMAIL")!;

serve(async (req) => {
  const { email, full_name, portal_username, portal_password } = await req.json();

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: `ByP Solutions <${FROM_EMAIL}>`,
      to: email,
      subject: "Tus credenciales del portal de candidato — ByP Solutions",
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <h1 style="color: #c084fc;">¡Bienvenido(a), ${full_name}!</h1>
          <p>Gracias por postularte a ByP Solutions. Hemos recibido tu solicitud correctamente.</p>
          <h2>Tus credenciales del portal</h2>
          <p style="background: #f5f5f5; padding: 16px; border-radius: 8px;">
            <strong>Usuario:</strong> ${portal_username}<br>
            <strong>Contraseña:</strong> ${portal_password}
          </p>
          <p>Accede a tu portal aquí: <a href="https://bypsolutionsbpo.com/portal.html">bypsolutionsbpo.com/portal</a></p>
          <p style="color: #666;">Guarda estas credenciales de forma segura.</p>
          <hr>
          <p style="color: #999; font-size: 12px;">© 2026 ByP Solutions</p>
        </div>
      `,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    return new Response(err, { status: 500 });
  }

  return new Response("OK", { status: 200 });
});