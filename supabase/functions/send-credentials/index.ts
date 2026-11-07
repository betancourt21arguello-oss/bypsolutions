import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const text = await req.text()
    if (!text) {
      return new Response(JSON.stringify({ error: "Cuerpo de solicitud vacío" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    const body = JSON.parse(text)
    console.log("Datos recibidos:", body)

    const resendApiKey = Deno.env.get('RESEND_API_KEY')

    if (!resendApiKey) {
      console.warn('RESEND_API_KEY no configurada. Saltando envío de correo.')
      return new Response(JSON.stringify({ 
        success: true, 
        message: "Correo no enviado (falta RESEND_API_KEY).",
        preview: body
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      })
    }

    const email = body.email
    const full_name = body.full_name

    if (!email) {
      return new Response(JSON.stringify({ error: "Falta el correo electrónico." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'ByP Solutions <no-reply@bypsolutionsbpo.com>',
        to: [email],
        subject: 'Bienvenido al portal de ByP Solutions',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #333;">
            <h1 style="color: #7c3aed;">¡Bienvenido a ByP Solutions!</h1>
            <p>Hola ${full_name || 'candidato'},</p>
            <p>Tu cuenta en el portal de candidatos ha sido creada exitosamente. Ahora puedes acceder al portal usando tu correo electrónico y la contraseña que creaste durante el registro.</p>
            <div style="background: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0;">
              <p style="margin: 8px 0;"><strong>Correo:</strong> <code style="background: #e5e7eb; padding: 2px 6px; border-radius: 4px;">${email}</code></p>
            </div>
            <p>Puedes acceder al portal en: <a href="https://bypsolutionsbpo.com/portal.html" style="color: #7c3aed;">Portal de Candidatos</a></p>
            <p style="color: #6b7280; font-size: 14px; margin-top: 24px;">Si no solicitaste esta cuenta, por favor ignora este correo.</p>
          </div>
        `,
      }),
    })

    if (!resendResponse.ok) {
      const errorText = await resendResponse.text()
      console.error('Error al enviar correo con Resend:', resendResponse.status, errorText)
      return new Response(JSON.stringify({ 
        error: `Error al enviar correo: ${resendResponse.status} ${errorText}`,
        success: false 
      }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    const result = await resendResponse.json()
    console.log('Correo enviado exitosamente:', result)

    return new Response(JSON.stringify({ success: true, message: "Correo enviado exitosamente.", result }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    })

  } catch (err) {
    console.error("Error al procesar solicitud:", err)
    const message = err instanceof Error ? err.message : "Error de formato JSON o servidor"
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  }
})
