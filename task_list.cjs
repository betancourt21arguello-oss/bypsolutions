const fs = require('fs');
const API_KEY = 'AIzaSyD1wdhw0mNPRIWA7ZALPnbZu4Lg7Lax5uE';
const IDENTITY_HOST = 'https://identitytoolkit.googleapis.com';
const BASE_HOST = 'https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io';
const EMAIL = 'residencial@bypsolutionsbpo.com';
const PASS = 'Prueba2026!';

(async () => {
  try {
    const loginRes = await fetch(
      IDENTITY_HOST + '/v1/accounts:signInWithPassword?key=' + API_KEY,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: EMAIL, password: PASS, returnSecureToken: true })
      }
    );
    const login = await loginRes.json();
    if (!login.idToken) throw new Error('LOGIN_FAILED: ' + JSON.stringify(login).slice(0,400));
    const H = { Authorization: 'Bearer ' + login.idToken };

    const me = await (await fetch(BASE_HOST + '/v1/users/me', { headers: H })).json();
    const targetOrg = (me.organizations || []).find(o => o.resourceKey === 'BJdyDTLeV946mlPfYgdfcg');
    const orgKey = targetOrg?.resourceKey || 'BJdyDTLeV946mlPfYgdfcg';
    const orgName = targetOrg?.name || 'Datoric - Residential - Western';

    const tasksRes = await fetch(BASE_HOST + '/v1/orgs/' + orgKey + '/tasks', { headers: H });
    const tasksJ = await tasksRes.json();
    const tasks = Array.isArray(tasksJ.tasks) ? tasksJ.tasks
      : tasksJ.tasksList ? tasksJ.tasksList
      : [];
    tasks.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    const progressRes = await fetch(BASE_HOST + '/v1/orgs/' + orgKey + '/tasks/progress', { headers: H });
    const progressJ = await progressRes.json();
    const progress = progressJ.progress || progressJ;

    const lines = [];
    lines.push('========================================================');
    lines.push('LISTA DE ACTIVIDADES / TAREAS - ORGANIZACION');
    lines.push('========================================================');
    lines.push('Organizacion: ' + orgName);
    lines.push('Organizacion key: ' + orgKey);
    lines.push('Cuenta: ' + me.email + '  (uid: ' + login.localId + ')');
    lines.push('Total actividades disponibles: ' + tasks.length);
    lines.push('');
    lines.push('----------------------------------------');
    let i = 1;
    for (const t of tasks) {
      const hLim = t.limitMs != null
        ? ('  horas limite de grabacion: ~ ' + (t.limitMs / 3600000).toFixed(2) + ' h  (limitMs=' + t.limitMs + ')')
        : ('  horas limite: sin limite (limitMs=null)');
      lines.push(i + '. ' + t.name + hLim);
      lines.push('   descripcion: ' + (t.description || '').trim().slice(0, 170));
      lines.push('   categorias: ' + JSON.stringify((t.categories || []).map(c => c.label || c.slug || c)).slice(0, 200));
      lines.push('   restricted: ' + t.isUserRestricted + ' | bonusRate: ' + t.isBonusRate + ' | priority: ' + t.priority);
      lines.push('');
      i++;
    }

    let totalMs = 0, withLimit = 0;
    for (const id in progress) {
      const v = progress[id];
      if (v && v.recordedMs != null) totalMs += v.recordedMs;
      if (v && v.limitMs != null) withLimit++;
    }
    lines.push('----------------------------------------');
    lines.push('RESUMEN DE PROGRESO ACTUAL');
    lines.push('  total grabado (minutos): ' + (totalMs / 60000).toFixed(1) + ' min');
    lines.push('  total grabado (horas): ' + (totalMs / 3600000).toFixed(2) + ' h');
    lines.push('  tareas con progreso registrado: ' + Object.keys(progress).length);
    lines.push('  tareas con limite de horas configurado: ' + withLimit);

    const out = lines.join('\n');
    console.log(out);
    const path = 'd:/crm byp solutions/puntajes_tasks_residencial.txt';
    fs.writeFileSync(path, out, 'utf8');
    console.log('\n✅ Reporte guardado: ' + path);
  } catch (err) {
    console.error('❌ ERROR:', err.message);
  }
})();