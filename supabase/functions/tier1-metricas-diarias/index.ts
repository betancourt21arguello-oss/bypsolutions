import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const TTAI_API_KEY = Deno.env.get('TTAI_API_KEY')!
const TTAI_BASE_URL = 'https://partners.trainthemai.com/api/v1/partner/contributors/daily'

interface TTAISnapshot {
  email: string
  date: string
  submitted_hours?: number
  approved_hours?: number
}

interface TTAIResponse {
  ok: boolean
  snapshots?: TTAISnapshot[]
}

interface MetricaDiaria {
  email_agente: string
  fecha_reporte: string
  login_hoy: boolean
  horas_enviadas_hoy: number
  horas_enviadas_7_dias: number
  horas_aprobadas_7_dias: number
}

function formatDate(d: Date): string {
  return d.toISOString().split('T')[0]
}

function addDays(d: Date, days: number): Date {
  const nd = new Date(d)
  nd.setDate(nd.getDate() + days)
  return nd
}

async function fetchTTAIWeek(from: string): Promise<TTAISnapshot[]> {
  const url = `${TTAI_BASE_URL}?from=${from}`
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${TTAI_API_KEY}` },
  })
  const data: TTAIResponse = await resp.json()
  if (!data.ok || !data.snapshots) {
    throw new Error(`TTAI API error: ${data.ok ? 'no snapshots' : JSON.stringify(data)}`)
  }
  return data.snapshots
}

function aggregate(snapshots: TTAISnapshot[], hoy: string): MetricaDiaria[] {
  const byEmail = new Map<string, MetricaDiaria>()

  for (const snap of snapshots) {
    const email = snap.email
    const hrsEnviadas = snap.submitted_hours ?? 0
    const hrsAprobadas = snap.approved_hours ?? 0

    if (!byEmail.has(email)) {
      byEmail.set(email, {
        email_agente: email,
        fecha_reporte: hoy,
        login_hoy: false,
        horas_enviadas_hoy: 0,
        horas_enviadas_7_dias: 0,
        horas_aprobadas_7_dias: 0,
      })
    }

    const m = byEmail.get(email)!
    m.horas_enviadas_7_dias += hrsEnviadas
    m.horas_aprobadas_7_dias += hrsAprobadas

    if (snap.date === hoy && hrsEnviadas > 0) {
      m.login_hoy = true
      m.horas_enviadas_hoy = hrsEnviadas
    }
  }

  return [...byEmail.values()]
}

async function upsertMetrics(supabase: any, metricas: MetricaDiaria[]) {
  if (metricas.length === 0) return { count: 0 }
  const { error, count } = await supabase
    .from('metricas_diarias_agentes')
    .upsert(metricas, { onConflict: 'email_agente,fecha_reporte', count: 'exact' })
  if (error) throw error
  return { count: count ?? metricas.length }
}

Deno.serve(async (req: Request) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  }

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const url = new URL(req.url)
    const fechaParam = url.searchParams.get('fecha')

    const hoy = fechaParam ? new Date(fechaParam + 'T00:00:00') : new Date()
    const hoyStr = formatDate(hoy)
    const hace7 = addDays(hoy, -7)
    const hace7Str = formatDate(hace7)

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    const snapshots = await fetchTTAIWeek(hace7Str)
    const metricas = aggregate(snapshots, hoyStr)
    const result = await upsertMetrics(supabase, metricas)

    return new Response(
      JSON.stringify({ ok: true, fecha: hoyStr, procesados: result.count, total_snapshots: snapshots.length }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (e: any) {
    console.error('[tier1-metricas-diarias]', e)
    return new Response(
      JSON.stringify({ ok: false, error: e.message ?? String(e) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})