// @ts-nocheck
// src/crm-admin/crm-admin.ts

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

let db = null;

let S = {
  source: 'pending',
  allData: [],
  filtered: [],
  selected: new Set(),
};

const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' }[c]));
const fmt$ = v => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(+v || 0);
const fmtH = v => (+v || 0).toFixed(2);
const fmtD = v => { if (!v) return '--'; const d = new Date(v); return isNaN(d) ? v : `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`; };
const trunc = (v, n = 56) => { const t = String(v || '--'); return t.length > n ? t.slice(0, n) + '…' : t; };
const ini = n => String(n || '?').split(' ').filter(Boolean).map(p => p[0]).slice(0, 2).join('').toUpperCase();

function showAlert(msg) { $('dashAlertMsg').textContent = msg; $('dashAlert').classList.add('show'); $('successAlert').classList.remove('show'); }
function showSuccess(msg) { $('successAlertMsg').textContent = msg; $('successAlert').classList.add('show'); $('dashAlert').classList.remove('show'); }
function hideAlerts() { $('dashAlert').classList.remove('show'); $('successAlert').classList.remove('show'); }

async function handleLogin() {
  const email = $('userInput').value.trim();
  const pass = $('passInput').value.trim();
  const btn = $('loginBtn');
  const alertBox = $('loginAlert');
  const alertMsg = $('loginAlertMsg');

  if (!email || !pass) {
    alertMsg.textContent = 'Por favor, completa email y contraseña.';
    alertBox.style.display = 'flex';
    return;
  }

  alertBox.style.display = 'none';
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner spinner-sm"></span> Conectando...';

  try {
    db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { error } = await db.auth.signInWithPassword({ email, password: pass });
    if (error) throw error;

    $('loginScreen').style.display = 'none';
    $('appShell').style.display = 'flex';
    loadDashboard();
  } catch (e) {
    console.error(e);
    alertMsg.textContent = 'Error: ' + (e.message || 'desconocido');
    alertBox.style.display = 'flex';
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket"></i> Ingresar';
  }
}

async function handleLogout() {
  S.selected.clear();
  updateBulkBar();
  try { await db?.auth.signOut(); } catch {}
  $('appShell').style.display = 'none';
  $('loginScreen').style.display = 'flex';
  $('userInput').value = '';
  $('passInput').value = '';
  S.allData = [];
  S.filtered = [];
}

function setSource(src, btn) {
  S.source = src;
  document.querySelectorAll('.src-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const map = { pending: 'badge-rose', paid: 'badge-green', all: 'badge-lilac' };
  const labels = { pending: 'Pendientes', paid: 'Pagados', all: 'Todos' };
  $('statusTag').className = 'badge ' + map[src];
  $('statusTag').textContent = labels[src];
  applyFiltersAndRender();
}

function setTab(tab, btn) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}

async function fetchRegistros() {
  try {
    const { data: regs, error: regError } = await db
      .from('registros')
      .select('*')
      .order('fecha_iso', { ascending: false });

    if (regError) throw regError;
    const registros = regs || [];

    const { data: tarifas, error: tarError } = await db
      .from('tarifas_agentes')
      .select('*');

    if (tarError) throw tarError;
    const listaTarifas = tarifas || [];

    const mapaTarifas = {};
    listaTarifas.forEach(t => {
      mapaTarifas[t.agente_id] = t.tarifa_hora;
    });

    return { data: registros.map(r => ({ ...r, tarifa_hora: mapaTarifas[r.agente_id] || 0 })) };
  } catch (e) {
    console.error('Error al obtener datos:', e);
    return { data: [] };
  }
}

async function loadDashboard() {
  hideAlerts();
  setLoading(true);
  $('registrosWrap').innerHTML = '<div class="loading-wrap"><div class="spinner"></div>Cargando…</div>';

  try {
    const { data } = await fetchRegistros();
    S.allData = data.map(r => ({ ...r, monto: (parseFloat(r.horas) || 0) * (parseFloat(r.tarifa_hora) || 0) }));
    populateAgenteFilter(S.allData);
    applyFiltersAndRender();
  } catch (e) {
    console.error(e);
    showAlert('Error de conexión: ' + (e.message || 'desconocido'));
  } finally {
    setLoading(false);
  }
}

function populateAgenteFilter(rows) {
  const sel = $('fAgente');
  const cur = sel.value;
  const agentes = [...new Map(rows.map(r => [r.agente_id || r.agente_nombre, r.agente_nombre]))]
    .sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  sel.innerHTML = '<option value="">Todos los agentes</option>' +
    agentes.map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join('');
  sel.value = cur;
}

function getFiltered() {
  let rows = [...S.allData];

  if (S.source === 'pending') rows = rows.filter(r => !r.pagado);
  if (S.source === 'paid') rows = rows.filter(r => r.pagado);

  const desde = $('fDesde').value;
  const hasta = $('fHasta').value;
  if (desde) rows = rows.filter(r => (r.fecha_iso || r.fecha) >= desde);
  if (hasta) rows = rows.filter(r => (r.fecha_iso || r.fecha) <= hasta);

  const ag = $('fAgente').value;
  if (ag) rows = rows.filter(r => (r.agente_id || r.agente_nombre) === ag);

  const fac = $('fFactura').value.trim();
  if (fac) rows = rows.filter(r => String(r.factura_id || '').toLowerCase().includes(fac.toLowerCase()));

  const q = $('fBuscar').value.trim();
  if (q) rows = rows.filter(r =>
    String(r.descripcion || '').toLowerCase().includes(q.toLowerCase()) ||
    String(r.agente_nombre || '').toLowerCase().includes(q.toLowerCase())
  );

  return rows;
}

function applyFiltersAndRender() {
  S.filtered = getFiltered();
  S.selected.clear();
  $('filterCount').textContent = S.filtered.length + ' registros';
  $('countBadge').textContent = S.filtered.length + ' registros';
  renderRegistros(S.filtered);
  updateBulkBar();
}

function clearAllFilters() {
  $('fDesde').value = ''; $('fHasta').value = ''; $('fAgente').value = '';
  $('fFactura').value = ''; $('fBuscar').value = '';
  applyFiltersAndRender();
}

function toggleSelect(id, checkbox) {
  if (checkbox.checked) {
    S.selected.add(id);
  } else {
    S.selected.delete(id);
  }
  updateBulkBar();
}

function selectAll(checkbox) {
  if (checkbox.checked) {
    S.filtered.forEach(r => S.selected.add(r.id));
  } else {
    S.selected.clear();
  }
  renderRegistros(S.filtered);
  updateBulkBar();
}

function updateBulkBar() {
  $('selectedCount').textContent = S.selected.size + ' seleccionados';
  if (S.selected.size > 0) {
    $('bulkBar').classList.add('show');
  } else {
    $('bulkBar').classList.remove('show');
  }
}

function openBulkModal() {
  $('modalCount').textContent = S.selected.size;
  $('facturaInput').value = '';
  $('modalAlert').style.display = 'none';
  $('bulkModal').classList.add('show');
}

function closeBulkModal() {
  $('bulkModal').classList.remove('show');
}

async function confirmBulkPay() {
  const facturaId = $('facturaInput').value.trim();
  const btn = $('confirmBtn');

  if (!facturaId) {
    $('modalAlertMsg').textContent = 'El número de factura es requerido.';
    $('modalAlert').style.display = 'flex';
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner spinner-sm"></span> Procesando...';

  try {
    const ids = [...S.selected];
    const { error } = await db
      .from('registros')
      .update({ pagado: true, factura_id: facturaId })
      .in('id', ids);

    if (error) throw error;

    showSuccess(`${ids.length} registros marcados como pagados con factura ${facturaId}`);
    closeBulkModal();
    S.selected.clear();
    await loadDashboard();
  } catch (e) {
    console.error(e);
    $('modalAlertMsg').textContent = 'Error al actualizar: ' + (e.message || 'desconocido');
    $('modalAlert').style.display = 'flex';
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-check"></i> Confirmar';
  }
}

function setLoading(on) {
  $('refreshBtn')?.classList.toggle('show', on);
}

function clearSelection() {
  S.selected.clear();
  updateBulkBar();
  renderRegistros(S.filtered);
}

function renderRegistros(rows) {
  const wrap = $('registrosWrap');
  if (!rows.length) {
    wrap.innerHTML = '<div class="empty" style="padding:52px 20px; text-align:center; color:var(--muted);"><i class="fa-solid fa-receipt" style="display:block; font-size:32px; color:var(--lilac); margin-bottom:12px;"></i>No hay registros.</div>';
    return;
  }

  const html = rows.map(r => {
    const checked = S.selected.has(r.id) ? 'checked' : '';
    const tipo = r.pagado
      ? '<span class="badge badge-green">Pagado</span>'
      : '<span class="badge badge-rose">Pendiente</span>';
    const fac = r.factura_id
      ? `<span class="badge badge-lemon">${esc(r.factura_id)}</span>`
      : '<span class="dim">—</span>';

    return `<tr>
      <td class="c"><input type="checkbox" class="checkbox" ${checked} onchange="toggleSelect(${r.id}, this)" /></td>
      <td class="num dim">${esc(fmtD(r.fecha_iso || r.fecha))}</td>
      <td><div class="agent-cell"><div class="ava">${esc(ini(r.agente_nombre))}</div><span class="bold">${esc(r.agente_nombre || '—')}</span></div></td>
      <td>${tipo}</td>
      <td class="r num">${fmtH(r.horas)}</td>
      <td class="r num">${fmt$(r.tarifa_hora)}</td>
      <td class="r money">${fmt$(r.monto)}</td>
      <td>${fac}</td>
      <td class="dim" style="font-size:12px;">${esc(trunc(r.descripcion, 40))}</td>
    </tr>`;
  }).join('');

  const selectAllChecked = rows.length > 0 && rows.every(r => S.selected.has(r.id)) ? 'checked' : '';

  wrap.innerHTML = `
    <table class="tbl">
      <thead>
        <tr>
          <th class="c"><input type="checkbox" class="checkbox" ${selectAllChecked} onchange="selectAll(this)" /></th>
          <th>Fecha</th><th>Agente</th><th>Estado</th><th class="r">Horas</th>
          <th class="r">Tarifa</th><th class="r">Costo</th><th>Factura</th><th>Descripción</th>
        </tr>
      </thead>
      <tbody>${html}</tbody>
    </table>`;
}

document.addEventListener('DOMContentLoaded', () => {
  $('userInput')?.addEventListener('keypress', e => { if (e.key === 'Enter') handleLogin(); });
  $('passInput')?.addEventListener('keypress', e => { if (e.key === 'Enter') handleLogin(); });

  // Attach event listeners for filters after loadDashboard is available
  ['fDesde', 'fHasta', 'fAgente', 'fFactura', 'fBuscar'].forEach(id =>
    $(id)?.addEventListener('input', applyFiltersAndRender)
  );

  // Expose functions to global scope for HTML inline calls
  window.handleLogin = handleLogin;
  window.handleLogout = handleLogout;
  window.setSource = setSource;
  window.setTab = setTab;
  window.clearAllFilters = clearAllFilters;
  window.toggleSelect = toggleSelect;
  window.selectAll = selectAll;
  window.openBulkModal = openBulkModal;
  window.closeBulkModal = closeBulkModal;
  window.confirmBulkPay = confirmBulkPay;
  window.loadDashboard = loadDashboard;
  window.clearSelection = clearSelection;
});
