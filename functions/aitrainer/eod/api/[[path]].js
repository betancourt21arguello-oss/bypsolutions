const SUPABASE_URL = 'https://gqairkxdsezjodrlvsue.supabase.co';
const MINUTE_QA_URL = 'https://bypminutefd.com/api/Authentication/Login';
const MINUTE_AGENT_DASHBOARD = 'https://bypminutefd.com/api/AgentDashboard/GetDailyStats';

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace('/aitrainer/eod/api/', '');

  try {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
    }

    if (path === 'checkin' && request.method === 'POST') {
      const body = await request.json();
      const { email, password } = body;

      // 1. Autenticar en Minute con delay 1.5s para rate limit
      await new Promise(r => setTimeout(r, 1500));
      
      const minuteAuth = await fetch(MINUTE_QA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ Email: email, Password: password, rememberMe: false })
      });

      if (!minuteAuth.ok) {
        return new Response(JSON.stringify({ error: 'Credenciales de Minute invalidas' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
      }

      const authData = await minuteAuth.json();
      const token = authData.token;

      // 2. Obtener estadisticas diarias del agente
      await new Promise(r => setTimeout(r, 1000));
      const statsRes = await fetch(MINUTE_AGENT_DASHBOARD, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      const dailyStats = await statsRes.json();

      // 3. Obtener datos semanales de Supabase
      const today = new Date();
      const weekStart = new Date(today);
      // Semana: Domingo 8:01pm hasta Domingo 8:00pm hora Venezuela
      weekStart.setHours(20, 1, 0, 0);
      if (today.getDay() === 0 && today.getHours() >= 20 && today.getMinutes() >= 1) {
        weekStart.setDate(today.getDate());
      } else {
        weekStart.setDate(today.getDate() - today.getDay());
      }

      const { data: weeklyData } = await fetch(`${SUPABASE_URL}/rest/v1/eod_minute_residencial?select=minutos_grabados&fecha=gte.${weekStart.toISOString().split('T')[0]}`, {
        headers: { 'apikey': context.env.SUPABASE_KEY }
      }).then(r => r.json());

      const weeklyMinutes = weeklyData.reduce((sum, e) => sum + e.minutos_grabados, 0) + dailyStats.totalMinutes;
      const weeklyHours = (weeklyMinutes / 60).toFixed(1);

      // 4. Guardar registro en Supabase
      await fetch(`${SUPABASE_URL}/rest/v1/eod_minute_residencial`, {
        method: 'POST',
        headers: {
          'apikey': context.env.SUPABASE_KEY,
          'Content-Type': 'application/json',
          'Prefer': 'resolution=merge-duplicates'
        },
        body: JSON.stringify({
          fecha: new Date().toISOString().split('T')[0],
          email_minute: email,
          clave_minute: password,
          minutos_grabados: dailyStats.totalMinutes || 0,
          videos_subidos: dailyStats.uploadedVideos || 0,
          sesiones_grabadas: dailyStats.recordedSessions || 0,
          tareas_distintas: dailyStats.differentTasks || 0,
          marcados_rechazados: dailyStats.rejectedToday || 0,
          estado_aprobado_hoy: dailyStats.approvalStatus || 'pendiente',
          datos_qa: dailyStats
        })
      });

      // 5. Calcular cumplimiento de metas
      const dailyHours = (dailyStats.totalMinutes / 60).toFixed(1);
      const dailyGoal = 5;
      const weeklyGoal = 25;
      const dailyProgress = Math.min(100, Math.round((dailyStats.totalMinutes / (dailyGoal * 60)) * 100));
      const weeklyProgress = Math.min(100, Math.round((weeklyMinutes / (weeklyGoal * 60)) * 100));

      return new Response(JSON.stringify({
        success: true,
        daily: {
          minutes: dailyStats.totalMinutes,
          hours: dailyHours,
          progress: dailyProgress,
          goal: dailyGoal,
          videos: dailyStats.uploadedVideos,
          rejected: dailyStats.rejectedToday,
          approved: dailyStats.approvedToday
        },
        weekly: {
          minutes: weeklyMinutes,
          hours: weeklyHours,
          progress: weeklyProgress,
          goal: weeklyGoal
        },
        message: `Gracias por tu jornada de hoy. Hiciste ${dailyHours} horas hoy, lo cual es ${dailyProgress}% de la meta diaria.`
      }), {
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }

    return new Response(JSON.stringify({ error: 'Ruta no encontrada' }), { status: 404, headers: { 'Content-Type': 'application/json' } });

  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}
