// @ts-nocheck
// src/portal/portal.ts

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
let CAMPANA = '';

let db = null;
try { db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY); }
  catch(e){ console.warn('Supabase init error — usando datos demo.', e); }

async function handleLogin() {
  const email = $('authEmail')?.value.trim() || '';
  const password = $('authPassword')?.value.trim() || '';
  const inputVal = $('campanaInput')?.value.trim() || '';
  const btn = $('loginBtn');
  const alertBox = $('loginAlert');
  const alertMsg = $('loginAlertMsg');

  if (!email || !password) {
    alertMsg.textContent = 'Por favor, ingresa tu correo y contraseña.';
    alertBox.style.display = 'flex';
    return;
  }

  if (!inputVal) {
    alertMsg.textContent = 'Por favor, escribe el nombre de la campaña.';
    alertBox.style.display = 'flex';
    return;
  }

  alertBox.style.display = 'none';
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner spinner-sm"></span> Conectando...';

  try {
    let session = null;
    if (db) {
      const { data, error } = await db.auth.signInWithPassword({
        email,
        password
      });
      if (error) throw new Error(error.message || 'Credenciales inválidas.');
      session = data.session;
    }

    const { data, error } = await db
      .from('registros')
      .select('id')
      .eq('campana', inputVal)
      .limit(1);

    if (error) throw error;

    if (data && data.length > 0) {
      CAMPANA = inputVal;
      $('loginScreen').style.display = 'none';
      $('appShell').style.display = 'flex';
      loadDashboard();
    } else {
      alertMsg.textContent = 'Campaña no encontrada o sin registros.';
      alertBox.style.display = 'flex';
    }
  } catch(e: any) {
    console.error(e);
    alertMsg.textContent = e.message || 'Error al conectar con el servidor.';
    alertBox.style.display = 'flex';
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket"></i> Ingresar';
  }
}

const S = {
  source: 'pending',
  tab:    'resumen',
  allData:[],
  filtered:[],
  charts: {},
};

const $  = id => document.getElementById(id);
const esc= v => String(v??'').replace(/[&<>"]/g,c=>({'&':'&','<':'<','>':'>','"':'"',"'":'&#39;'}[c]));
const fmt$ = v => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2}).format(+v||0);
const fmtH = v => (+v||0).toFixed(2);
const fmtD = v => { if(!v)return'--'; const d=new Date(v); return isNaN(d)?v:`${String(d.getUTCDate()).padStart(2,'0')}/${String(d.getUTCMonth()+1).padStart(2,'0')}/${d.getUTCFullYear()}`; };
const trunc= (v,n=56) => { const t=String(v||'--'); return t.length>n?t.slice(0,n)+'…':t; };
const ini  = n => String(n||'?').split(' ').filter(Boolean).map(p=>p[0]).slice(0,2).join('').toUpperCase();
const hilight = (txt, q) => { if(!q||!txt) return esc(txt||''); const re=new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g,'\$&')})`, 'gi'); return esc(txt).replace(re,'<mark>$1</mark>'); };

function showAlert(msg){ $('dashAlertMsg').textContent=msg; $('dashAlert').classList.add('show'); }
function hideAlert()   { $('dashAlert').classList.remove('show'); }

function setLoading(on){
  $('refreshBtn').disabled = on;
  $('refreshBtn').innerHTML = on
    ? '<span class="spinner spinner-sm"></span> Actualizando'
    : '<i class="fa-solid fa-rotate"></i> Actualizar';
}

function setLiveDot(ok){
  const d = $('liveDot');
  d.style.background = ok ? 'var(--green)' : 'var(--rose)';
  $('updatedAt').textContent = new Intl.DateTimeFormat('es-ES',{hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date());
}

function setSource(src, btn){
  S.source = src;
  document.querySelectorAll('.src-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const labels = {pending:'Sin facturar', paid:'Facturados', all:'Mixto'};
  const cls    = {pending:'badge-blue', paid:'badge-green', all:'badge-lilac'};
  const el = $('resumenTag');
  el.className = 'badge ' + cls[src];
  el.textContent = labels[src];
  applyFiltersAndRender();
}

function setTab(tab, btn){
  S.tab = tab;
  document.querySelectorAll('.tab-btn').forEach(b=>{ b.classList.remove('active'); b.setAttribute('aria-selected','false'); });
  btn.classList.add('active'); btn.setAttribute('aria-selected','true');
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  $('tab-'+tab).classList.add('active');
  if(tab==='graficos') renderCharts(S.filtered);
}

async function fetchRegistros(campana) {
  if (!db) return { data: [], usingDemo: true };

  try {
    // 1. Obtener registros y asegurar que sea un array
    const { data: regs, error: regError } = await db
      .from('registros')
      .select('*')
      .eq('campana', campana)
      .order('fecha_iso', { ascending: false });

    if (regError) throw regError;
    const registros = regs || []; // Si es null/undefined, será []

    // 2. Obtener tarifas y asegurar que sea un array
    const { data: tarifas, error: tarError } = await db
      .from('tarifas_agentes')
      .select('*')
      .eq('campana', campana);

    if (tarError) throw tarError;
    const listaTarifas = tarifas || []; // Si es null/undefined, será []

    // 3. Crear mapa de tarifas (ahora seguro)
    const mapaTarifas = {};
    listaTarifas.forEach(t => {
      mapaTarifas[t.agente_id] = t.tarifa_hora;
    });

    // 4. Mapear de forma segura
    const enriched = registros.map(r => ({
      ...r,
      tarifa_hora: mapaTarifas[r.agente_id] || 0
    }));

    return { data: enriched, usingDemo: false };

  } catch (e) {
    console.error('Error al obtener datos:', e);
    return { data: [], usingDemo: false }; // Retorna array vacío en lugar de romper
  }
}

async function loadDashboard(){
  hideAlert();
  setLoading(true);
  ['resumenWrap','detalleWrap','diaDWrap','agentesWrap'].forEach(id =>
    $(id).innerHTML = '<div class="loading-wrap"><div class="spinner"></div>Cargando…</div>'
  );

  try {
    const { data, usingDemo } = await fetchRegistros(CAMPANA);
    S.allData = data.map(r => ({
      ...r,
      monto: (parseFloat(r.horas)||0) * (parseFloat(r.tarifa_hora)||0)
    }));

    populateAgenteFilter(S.allData);
    applyFiltersAndRender();
    setLiveDot(true);

    if(usingDemo){
      showAlert('Mostrando datos de demostración. Conecta tu clave de Supabase para ver datos reales.');
    }
  } catch(e){
    console.error(e);
    showAlert('Error de conexión: ' + (e.message||'desconocido'));
    setLiveDot(false);
  } finally {
    setLoading(false);
  }
}

function populateAgenteFilter(rows){
  const sel = $('fAgente');
  const cur = sel.value;
  const agentes = [...new Map(rows.map(r=>[r.agente_id||r.agente_nombre, r.agente_nombre])).entries()]
    .sort((a,b)=>String(a[1]).localeCompare(String(b[1])));
  sel.innerHTML = '<option value="">Todos los agentes</option>' +
    agentes.map(([id,n])=>`<option value="${esc(id)}">${esc(n)}</option>`).join('');
  sel.value = cur;
}

function getFiltered(){
  let rows = [...S.allData];

  if(S.source==='pending') rows = rows.filter(r => !r.pagado);
  if(S.source==='paid')    rows = rows.filter(r =>  r.pagado);

  const desde = $('fDesde').value;
  const hasta = $('fHasta').value;
  if(desde) rows = rows.filter(r => (r.fecha_iso||r.fecha) >= desde);
  if(hasta) rows = rows.filter(r => (r.fecha_iso||r.fecha) <= hasta);

  const ag = $('fAgente').value;
  if(ag) rows = rows.filter(r => (r.agente_id||r.agente_nombre) === ag);

  const fac = $('fFactura').value.trim();
  if(fac) rows = rows.filter(r => String(r.factura_id||'').toLowerCase().includes(fac.toLowerCase()));

  const q = $('fBuscar').value.trim();
  if(q) rows = rows.filter(r =>
    String(r.descripcion||'').toLowerCase().includes(q.toLowerCase()) ||
    String(r.agente_nombre||'').toLowerCase().includes(q.toLowerCase())
  );

  return rows;
}

function applyFiltersAndRender(){
  S.filtered = getFiltered();
  $('filterCount').textContent = S.filtered.length + ' registros';
  $('countBadge').textContent  = S.filtered.length + ' registros';
  renderKPIs(S.filtered);
  renderResumen(S.filtered);
  renderDetalle(S.filtered);
  renderDiaDia(S.filtered);
  renderAgentes(S.filtered);
  if(S.tab==='graficos') renderCharts(S.filtered);
}

function clearAllFilters(){
  $('fDesde').value=''; $('fHasta').value=''; $('fAgente').value='';
  $('fFactura').value=''; $('fBuscar').value='';
  applyFiltersAndRender();
}

function renderKPIs(rows){
  const totalH = rows.reduce((s,r)=>s+(+r.horas||0),0);
  const totalM = rows.reduce((s,r)=>s+(+r.monto||0),0);
  const agAll  = new Set(rows.map(r=>r.agente_id||r.agente_nombre));
  const agAct  = new Set(rows.filter(r=>(+r.horas||0)>0).map(r=>r.agente_id||r.agente_nombre));
  const facturas= new Set(rows.map(r=>r.factura_id).filter(Boolean));
  const pagados = rows.filter(r=>r.pagado).length;
  const pendientes = rows.filter(r=>!r.pagado).length;

  $('k-horas').textContent   = fmtH(totalH);
  $('k-regs').textContent    = rows.length;
  $('k-agentes').textContent = `${agAct.size}/${agAll.size}`;
  $('k-activos').textContent = agAct.size;
  $('k-facturas').textContent= facturas.size || pagados;
  $('k-facturas-sub').textContent = S.source==='all' ? `${pagados} pagados, ${pendientes} pend.` : (S.source==='paid'?'registros pagados':'registros pendientes');
  $('k-total').textContent   = fmt$(totalM);
}

function renderResumen(rows){
  const wrap = $('resumenWrap');
  if(!rows.length){ wrap.innerHTML = empty('fa-users','Sin registros para los filtros aplicados.'); return; }

  const map = {};
  rows.forEach(r=>{
    const k = r.agente_id||r.agente_nombre||'?';
    if(!map[k]) map[k]={ nombre:r.agente_nombre||'—', horas:0, monto:0, tarifa:+r.tarifa_hora||0, dias:new Set(), pagados:0, pendientes:0 };
    map[k].horas += +r.horas||0;
    map[k].monto += +r.monto||0;
    if(r.fecha_iso||r.fecha) map[k].dias.add(r.fecha_iso||r.fecha);
    if(r.pagado) map[k].pagados++; else map[k].pendientes++;
  });

  const agents = Object.values(map).sort((a,b)=>b.monto-a.monto);
  const totH = agents.reduce((s,a)=>s+a.horas,0);
  const totM = agents.reduce((s,a)=>s+a.monto,0);

  const rows_html = agents.map(a=>`
    <tr>
      <td><div class="agent-cell"><div class="ava">${esc(ini(a.nombre))}</div><span class="bold">${esc(a.nombre)}</span></div></td>
      <td class="c">
        ${a.pagados>0   ? `<span class="badge badge-green">${a.pagados} pag.</span> ` : ''}
        ${a.pendientes>0? `<span class="badge badge-rose">${a.pendientes} pend.</span>` : ''}
      </td>
      <td class="r num">${a.dias.size}</td>
      <td class="r num">${fmtH(a.horas)}</td>
      <td class="r num">${fmtH(a.horas/Math.max(a.dias.size,1))}</td>
      <td class="r num">${fmt$(a.tarifa)}</td>
      <td class="r money">${fmt$(a.monto)}</td>
    </tr>`).join('');

  wrap.innerHTML = `
    <table class="tbl">
      <thead><tr>
        <th>Agente</th><th class="c">Estado</th><th class="r">Días</th>
        <th class="r">Horas Totales</th><th class="r">Promedio/Día</th>
        <th class="r">Tarifa/Hora</th><th class="r">Costo Total</th>
      </tr></thead>
      <tbody>${rows_html}
        <tr class="tr-total">
          <td colspan="3" class="bold">TOTAL GENERAL</td>
          <td class="r num bold">${fmtH(totH)}</td><td></td><td></td>
          <td class="r money">${fmt$(totM)}</td>
        </tr>
      </tbody>
    </table>`;
}

function renderDetalle(rows){
  const wrap = $('detalleWrap');
  const q = $('fBuscar').value.trim();
  if(!rows.length){ wrap.innerHTML = empty('fa-receipt','Sin registros que coincidan.'); return; }

  const html = rows.map(r=>{
    const tipo = r.pagado
      ? '<span class="badge badge-green">Pagado</span>'
      : '<span class="badge badge-rose">Pendiente</span>';
    const fac = r.factura_id
      ? `<span class="badge badge-lemon">${esc(r.factura_id)}</span>`
      : '<span class="dim">—</span>';
    return `<tr>
      <td class="num dim">${esc(fmtD(r.fecha_iso||r.fecha))}</td>
      <td><div class="agent-cell"><div class="ava">${esc(ini(r.agente_nombre))}</div>${esc(r.agente_nombre||'—')}</div></td>
      <td>${tipo}</td>
      <td class="r num">${fmtH(r.horas)}</td>
      <td>${hilight(trunc(r.descripcion,60),q)}</td>
      <td class="r num">${fmt$(r.tarifa_hora)}</td>
      <td class="r money">${fmt$(r.monto)}</td>
      <td>${fac}</td>
    </tr>`;
  }).join('');

  wrap.innerHTML = `
    <table class="tbl">
      <thead><tr>
        <th>Fecha</th><th>Agente</th><th>Estado</th><th class="r">Horas</th>
        <th>Actividad</th><th class="r">Tarifa</th><th class="r">Costo</th><th>Tipo</th>
      </tr></thead>
      <tbody>${html}</tbody>
    </table>`;
}

function renderDiaDia(rows){
  const wrap = $('diaDWrap');
  if(!rows.length){ wrap.innerHTML = empty('fa-calendar','Sin registros.'); return; }

  const byDay = {};
  rows.forEach(r=>{
    const d = r.fecha_iso||r.fecha||'?';
    if(!byDay[d]) byDay[d]={ fecha:d, horas:0, monto:0, regs:0, agentes:new Set() };
    byDay[d].horas += +r.horas||0;
    byDay[d].monto += +r.monto||0;
    byDay[d].regs++;
    byDay[d].agentes.add(r.agente_nombre);
  });

  const days = Object.values(byDay).sort((a,b)=>b.fecha.localeCompare(a.fecha));

  wrap.innerHTML = `
    <table class="tbl">
      <thead><tr>
        <th>Fecha</th><th class="r">Registros</th><th class="r">Agentes</th>
        <th class="r">Horas</th><th class="r">Costo</th>
      </tr></thead>
      <tbody>
        ${days.map(d=>`<tr>
          <td class="num">${esc(fmtD(d.fecha))}</td>
          <td class="r num">${d.regs}</td>
          <td class="r num">${d.agentes.size}</td>
          <td class="r num">${fmtH(d.horas)}</td>
          <td class="r money">${fmt$(d.monto)}</td>
        </tr>`).join('')}
        <tr class="tr-total">
          <td class="bold">TOTAL</td>
          <td class="r bold">${days.reduce((s,d)=>s+d.regs,0)}</td>
          <td></td>
          <td class="r bold">${fmtH(days.reduce((s,d)=>s+d.horas,0))}</td>
          <td class="r money">${fmt$(days.reduce((s,d)=>s+d.monto,0))}</td>
        </tr>
      </tbody>
    </table>`;
}

function renderAgentes(rows){
  const wrap = $('agentesWrap');
  if(!rows.length){ wrap.innerHTML = empty('fa-user-slash','Sin agentes en los filtros.'); return; }

  const map = {};
  rows.forEach(r=>{
    const k = r.agente_id||r.agente_nombre||'?';
    if(!map[k]) map[k]={ id:r.agente_id||'—', nombre:r.agente_nombre||'—', horas:0, monto:0,
      tarifa:+r.tarifa_hora||0, dias:new Set(), pagados:0, pend:0 };
    map[k].horas += +r.horas||0;
    map[k].monto += +r.monto||0;
    if(r.fecha_iso||r.fecha) map[k].dias.add(r.fecha_iso||r.fecha);
    if(r.pagado) map[k].pagados++; else map[k].pend++;
  });

  const agents = Object.values(map).sort((a,b)=>b.horas-a.horas);

  wrap.innerHTML = `
    <table class="tbl">
      <thead><tr>
        <th>Agente</th><th>ID</th><th class="r">Días</th><th class="r">Horas</th>
        <th class="r">Tarifa</th><th class="r">Costo Total</th>
        <th class="c">Pagados</th><th class="c">Pendientes</th>
      </tr></thead>
      <tbody>
        ${agents.map(a=>`<tr>
          <td><div class="agent-cell"><div class="ava">${esc(ini(a.nombre))}</div><span class="bold">${esc(a.nombre)}</span></div></td>
          <td class="dim">${esc(a.id)}</td>
          <td class="r num">${a.dias.size}</td>
          <td class="r num">${fmtH(a.horas)}</td>
          <td class="r num">${fmt$(a.tarifa)}</td>
          <td class="r money">${fmt$(a.monto)}</td>
          <td class="c"><span class="badge badge-green">${a.pagados}</span></td>
          <td class="c"><span class="badge badge-rose">${a.pend}</span></td>
        </tr>`).join('')}
      </tbody>
    </table>`;
}

const CHART_COLORS = ['#c4b5fd','#7dd3fc','#86efac','#fda4af','#fde68a','#a5f3fc','#d8b4fe','#fbcfe8'];

function destroyChart(id){ if(S.charts[id]){ S.charts[id].destroy(); delete S.charts[id]; } }

function renderCharts(rows){
  const agMap = {};
  rows.forEach(r=>{
    const k = r.agente_nombre||'?';
    if(!agMap[k]) agMap[k]={ horas:0, monto:0 };
    agMap[k].horas += +r.horas||0;
    agMap[k].monto += +r.monto||0;
  });
  const agLabels = Object.keys(agMap);
  const agHoras  = agLabels.map(k=>+agMap[k].horas.toFixed(2));
  const agMontos = agLabels.map(k=>+agMap[k].monto.toFixed(2));

  const dayMap = {};
  rows.forEach(r=>{
    const d = fmtD(r.fecha_iso||r.fecha);
    if(!dayMap[d]) dayMap[d]=0;
    dayMap[d] += +r.horas||0;
  });
  const dayLabels = Object.keys(dayMap).reverse();
  const dayHoras  = dayLabels.map(k=>+dayMap[k].toFixed(2));

  const defaults = {
    responsive:true, maintainAspectRatio:false,
    plugins:{ legend:{ display:false } },
    scales:{
      x:{ grid:{ color:'rgba(148,163,184,.15)' }, ticks:{ color:'#6b7a99', font:{size:11,family:'Inter'} } },
      y:{ grid:{ color:'rgba(148,163,184,.15)' }, ticks:{ color:'#6b7a99', font:{size:11,family:'Inter'} }, beginAtZero:true }
    }
  };

  destroyChart('chartHoras');
  S.charts.chartHoras = new Chart($('chartHoras'), {
    type:'bar',
    data:{ labels:agLabels, datasets:[{
      label:'Horas', data:agHoras,
      backgroundColor:CHART_COLORS.slice(0,agLabels.length),
      borderRadius:10, borderSkipped:false,
    }]},
    options:{...defaults, plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>`${c.parsed.y.toFixed(2)} h`}}}}
  });

  destroyChart('chartCosto');
  S.charts.chartCosto = new Chart($('chartCosto'), {
    type:'bar',
    data:{ labels:agLabels, datasets:[{
      label:'Costo', data:agMontos,
      backgroundColor:CHART_COLORS.slice(0,agLabels.length).reverse(),
      borderRadius:10, borderSkipped:false,
    }]},
    options:{...defaults, plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>`$${c.parsed.y.toFixed(2)}`}}}}
  });

  destroyChart('chartDia');
  S.charts.chartDia = new Chart($('chartDia'), {
    type:'line',
    data:{ labels:dayLabels, datasets:[{
      label:'Horas/día', data:dayHoras,
      borderColor:'#7dd3fc', backgroundColor:'rgba(125,211,252,.15)',
      tension:.4, fill:true, pointBackgroundColor:'#7dd3fc', pointRadius:5,
    }]},
    options:{...defaults, plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>`${c.parsed.y.toFixed(2)} h`}}}}
  });

  destroyChart('chartPie');
  S.charts.chartPie = new Chart($('chartPie'), {
    type:'doughnut',
    data:{ labels:agLabels, datasets:[{
      data:agHoras, backgroundColor:CHART_COLORS.slice(0,agLabels.length),
      borderWidth:2, borderColor:'rgba(255,255,255,.9)',
    }]},
    options:{
      responsive:true, maintainAspectRatio:false,
      cutout:'62%',
      plugins:{
        legend:{ display:true, position:'right',
          labels:{ color:'#6b7a99', font:{family:'Inter',size:12}, padding:16, usePointStyle:true } },
        tooltip:{ callbacks:{ label: c => `${c.label}: ${c.parsed.toFixed(2)} h` } }
      }
    }
  });
}

function exportCSV(){
  const rows = S.filtered;
  if(!rows.length){ alert('Sin datos para exportar.'); return; }

  const header = ['Fecha','Agente','ID Agente','Descripcion','Horas','Tarifa/hora','Monto','Estado','Factura'];
  const lines  = rows.map(r=>[
    r.fecha_iso||r.fecha,
    r.agente_nombre||'',
    r.agente_id||'',
    `"${(r.descripcion||'').replace(/"/g,'""')}"`, // Escape double quotes for CSV
    r.horas,
    r.tarifa_hora,
    ((+r.horas||0)*(+r.tarifa_hora||0)).toFixed(2),
    r.pagado?'Pagado':'Pendiente',
    r.factura_id||'',
  ].join(','));

  const csv  = [header.join(','), ...lines].join('\n');
  const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), {
    href:url, download:`byp_portal_${CAMPANA}_${new Date().toISOString().slice(0,10)}.csv`
  });
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function empty(icon, msg){
  return `<div class="empty"><i class="fa-solid ${icon}"></i>${esc(msg)}</div>`;
}

document.addEventListener('DOMContentLoaded', () => {
  $('campanaInput')?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleLogin();
  });

  // Attach event listeners for filters
  ['fDesde', 'fHasta', 'fAgente', 'fFactura', 'fBuscar'].forEach(id =>
    $(id)?.addEventListener('input', applyFiltersAndRender)
  );

  // Expose functions to global scope for HTML inline calls
  window.handleLogin = handleLogin;
  window.setSource = setSource;
  window.setTab = setTab;
  window.loadDashboard = loadDashboard;
  window.clearAllFilters = clearAllFilters;
  window.exportCSV = exportCSV;
});
