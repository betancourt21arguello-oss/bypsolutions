// Imprime los user_email distintos de minute_scrapper con su cantidad.
const https = require('node:https');
const fs = require('node:fs');
const key = fs.readFileSync('.env', 'utf8').split('\n').find(l => l.startsWith('SUPABASE_SERVICE_ROLE_KEY=')).slice('SUPABASE_SERVICE_ROLE_KEY='.length).trim();
const opt = {
  hostname: 'gqairkxdsezjodrlvsue.supabase.co',
  path: '/rest/v1/minute_scrapper?select=user_email,count',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': 0,
    'Accept': 'application/json',
    'apikey': key,
    'Authorization': 'Bearer ' + key,
  },
};
const req = https.request(opt, res => {
  let data = '';
  res.on('data', c => (data += c));
  res.on('end', () => {
    let rows = [];
    try { rows = JSON.parse(data); } catch (e) { /* no rows */ }
    if (!Array.isArray(rows)) rows = [rows];
    const m = {};
    rows.forEach(r => { m[r.user_email] = (m[r.user_email] || 0) + 1; });
    console.log('Total filas en minute_scrapper:', rows.length);
    console.log('Correos distintos:', Object.keys(m).length);
    console.log('---');
    Object.entries(m).forEach(([email, n]) => console.log(`${String(n).padStart(4)} | ${email}`));
  });
});
req.on('error', e => console.error('ERR', e.message));
req.end();