'use strict';
const { createStore } = require('./scripts/firebaseai/qa/lib/store.cjs');

async function main() {
  const store = createStore();
  const sessions = await store.listSessions({ email: 'trabajolilianavanessa@gmail.com' });
  const novemberSessions = sessions.filter(s => {
    const d = new Date(s.recorded_at);
    return d.getUTCMonth() === 10 && d.getUTCFullYear() === 2026;
  });
  const totalMinutes = novemberSessions.reduce((a, s) => a + Number(s.duration_minutes || 0), 0);
  console.log('=== Liliana Vanessa November 2026 ===');
  console.log('Total sessions:', novemberSessions.length);
  console.log('Total minutes:', totalMinutes.toFixed(2));
  
  const upsertData = {
    agente_nombre: 'Liliana Vanessa Castro Pereira',
    agente_email: 'trabajolilianavanessa@gmail.com',
    periodo: '2026-11-01',
    total_minutos: Math.round(totalMinutes * 100) / 100,
    codigo_agente: 'JFMVGH4C',
    ultima_actualizacion: new Date().toISOString()
  };
  
  const { error } = await store.sb.from('eod_minute_residencial')
    .upsert(upsertData, { onConflict: 'agente_email,periodo' });
  
  if (error) {
    console.error('Error:', error);
  } else {
    console.log('Successfully saved:');
    console.log(upsertData);
  }
  
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
