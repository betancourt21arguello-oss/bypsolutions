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

    let portal_username = body.portal_username
    let portal_password = body.portal_password
    let email = body.email
    let full_name = body.full_name

    if (!portal_username || !portal_password) {
      if (!email) {
        return new Response(JSON.stringify({ error: "Faltan credenciales o email para buscar." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        })
      }

      const supabaseUrl = Deno.env.get('SUPABASE_URL') || Deno.env.get('NEXT_PUBLIC_SUPABASE_URL')
      const serviceRoleKey = Deno.env.get('SERVICE_ROLE_KEY')

      if (!supabaseUrl || !serviceRoleKey) {
        return new Response(JSON.stringify({ error: "Faltan variables de entorno de Supabase." }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        })
      }

      const adminClient = createClient(supabaseUrl, serviceRoleKey)
      const { data: creds, error: credError } = await adminClient
        .from('candidate_credentials')
        .select('portal_username, portal_password, email')
        .eq('email', email)
        .maybeSingle()

      if (credError) {
        console.error('Error al buscar credenciales:', credError)
        return new Response(JSON.stringify({ error: `Error al buscar credenciales: ${credError.message}` }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        })
      }

      if (!creds) {
        return new Response(JSON.stringify({ error: "No se encontraron credenciales para ese email." }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        })
      }

      portal_username = creds.portal_username
      portal_password = creds.portal_password
    }

    if (!email || !portal_username || !portal_password) {
      return new Response(JSON.stringify({ error: "Faltan datos requeridos para enviar el correo." }), {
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
        subject: 'Tus credenciales para el portal de ByP Solutions',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #333;">
            <h1 style="color: #7c3aed;">¡Bienvenido a ByP Solutions!</h1>
            <p>Hola ${full_name || 'candidato'},</p>
            <p>Tu cuenta en el portal de candidatos ha sido creada exitosamente. Aquí están tus credenciales de acceso:</p>
            <div style="background: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0;">
              <p style="margin: 8px 0;"><strong>Usuario:</strong> <code style="background: #e5e7eb; padding: 2px 6px; border-radius: 4px;">${portal_username}</code></p>
              <p style="margin: 8px 0;"><strong>Contraseña:</strong> <code style="background: #e5e7eb; padding: 2px 6px; border-radius: 4px;">${portal_password}</code></p>
            </div>
            <p>Puedes acceder al portal en: <a href="https://bypsolutionsbpo.com/portal.html" style="color: #7c3aed;">Portal de Candidatos</a></p>
            <p style="color: #6b7280; font-size: 14px; margin-top: 24px;">Si no solicitaste estas credenciales, por favor ignora este correo.</p>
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