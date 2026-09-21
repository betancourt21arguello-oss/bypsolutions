const API_KEY = 'AIzaSyD1wdhw0mNPRIWA7ZALPnbZu4Lg7Lax5uE';
const BASE = 'https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io';
const ORG_KEY = 'BJdyDTLeV946mlPfYgdfcg';

(async () => {
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + API_KEY, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'residencial@bypsolutionsbpo.com', password: 'Prueba2026!', returnSecureToken: true })
  });
  const login = await r.json();
  if (!login.idToken) { console.log('LOGIN FAILED'); return; }
  const H = { 'Authorization': 'Bearer ' + login.idToken };

  const me = await (await fetch(BASE + '/api/v1/users/me', { headers: H })).json();
  console.log('USUARIO: ' + me.email + '  | uid: ' + login.localId);
  console.log('ORGANIZACIONES:');
  for (const o of (me.organizations || [])) console.log('  - ' + o.name + '  [' + o.resourceKey + ']  role: ' + o.role + '  cameraSources: ' + JSON.stringify(o.cameraSources));
  console.log('');

  const res = await fetch(BASE + '/api/v1/orgs/' + ORG_KEY + '/tasks', { headers: H });
  const j = await res.json();
  const arr = j.tasks || [];
  arr.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  console.log('=== LISTA DE ACTIVIDADES / TAREAS ===');
  console.log('Cantidad total disponibles: ' + arr.length);
  console.log('');
  for (const t of arr) {
    const hLim = t.limitMs ? '  horas limite por grabacion: ~ ' + (t.limitMs / 3600000).toFixed(2) + ' h' : '  horas limite: sin limite (null)';
    console.log('');
    console.log('  [' + t.id + '] ' + t.name);
    console.log('    descripcion: ' + (t.description || '').slice(0, 160));
    console.log('    categorias: ' + JSON.stringify(t.categories.map(c => (c.label || c.slug || c))));
    console.log('    priority: ' + t.priority + ' | isUserRestricted: ' + t.isUserRestricted + ' | isBonusRate: ' + t.isBonusRate + hLim);
    console.log('    titulo/video: ' + (t.titleImage || '').slice(0,100));
  }

  // progress
  const preset = await fetch(BASE + '/api/v1/orgs/' + ORG_KEY + '/tasks/progress', { headers: H });
  const pj = await preset.json();
  const recs = pj.progress || pj;
  console.log('');
  console.log('=== PROGRESO ===');
  if (recs && typeof recs === 'object' && Object.keys(recs).length) {
    const entries = Object.entries(recs);
    let totalMs = 0, limited = 0;
    for (const [id, v] of entries) {
      totalMs += v.recordedMs || 0;
      if (v.limitMs) limited++;
    }
    console.log('tareas con progreso: ' + entries.length);
    console.log('total grabado (recordedMs): ' + (totalMs / 60000).toFixed(1) + ' min = ' + (totalMs / 3600000).toFixed(2) + ' h');
    console.log('tareas que tienen limite de horas: ' + limited + ' / ' + entries.length);
  } else {
    console.log('progreso: ' + JSON.stringify(recs));
  }
})().catch(e => console.log('FATAL', e.message));