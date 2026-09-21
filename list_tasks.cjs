const API_KEY = 'AIzaSyD1wdhw0mNPRIWA7ZALPnbZu4Lg7Lax5uE';
const BASE = 'https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io';

(async () => {
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + API_KEY, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'residencial@bypsolutionsbpo.com', password: 'Prueba2026!', returnSecureToken: true })
  });
  const login = await r.json();
  if (!login.idToken) { console.log('LOGIN FAILED:', JSON.stringify(login).slice(0,400)); return; }
  const H = { 'Authorization': 'Bearer ' + login.idToken };

  const me = await (await fetch(BASE + '/api/v1/users/me', { headers: H })).json();
  console.log('USER: ' + me.email + ' | uid: ' + login.localId);
  console.log('ORGS:');
  for (const o of (me.organizations || [])) console.log('  - ' + o.name + '  [' + o.resourceKey + ']  role=' + o.role);

  for (const o of (me.organizations || [])) {
    const res = await fetch(BASE + '/api/v1/orgs/' + o.resourceKey + '/tasks', { headers: H });
    const j = await res.json();
    console.log('');
    console.log('=== TASKS ORG "' + o.name + '" ' + o.resourceKey + ' -> ' + res.status + ' ===');
    console.log('RAW: ' + JSON.stringify(j, null, 1).slice(0, 3000));
    const arr = Array.isArray(j) ? j
      : j.tasks ? j.tasks
      : j.tasksList ? j.tasksList
      : null;
    if (arr) {
      console.log('');
      console.log('== TASKS ==');
      for (const t of arr) {
        console.log('  ' + t.name + ' | desc: ' + (t.description || '').slice(0,110) + ' | limitMs: ' + t.limitMs + ' | isUserRestricted: ' + t.isUserRestricted + ' | isBonusRate: ' + t.isBonusRate + ' | priority: ' + t.priority + ' | categories: ' + JSON.stringify(t.categories) + ' | id: ' + t.id);
      }
    } else console.log(' (no array shape detected)');
  }

  for (const o of (me.organizations || [])) {
    const res = await fetch(BASE + '/api/v1/orgs/' + o.resourceKey + '/tasks/progress', { headers: H });
    const j = await res.json();
    console.log('');
    console.log('=== PROGRESS ORG "' + o.name + '" ' + o.resourceKey + ' -> ' + res.status + ' ===');
    console.log(JSON.stringify(j, null, 1).slice(0, 4000));
  }
})().catch(e => console.log('FATAL', e.message));