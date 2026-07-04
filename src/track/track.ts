// src/track/track.ts

const APPS_SCRIPT_URL = import.meta.env.VITE_GOOGLE_APPS_SCRIPT_URL;
const APPS_SCRIPT_TOKEN = import.meta.env.VITE_GOOGLE_APPS_SCRIPT_TOKEN;
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const SUPABASE_TABLE = 'registros';
const LS_KEY = 'byp_backups_v1';

let agentsData = [];
let blockCount = 0;
let currentData = null;

// init date
document.addEventListener('DOMContentLoaded', () => {
    const activityDate = document.getElementById('activityDate');
    if (activityDate) activityDate.valueAsDate = new Date();
});

// Toast helper
function showToast(msg) {
    const t = document.getElementById('toast');
    document.getElementById('toastMsg').textContent = msg;
    t?.classList.add('show');
    setTimeout(() => t?.classList.remove('show'), 3000);
}

function saveLocalBackup(record) {
    let all = [];
    try { all = JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch (e) { all = []; }
    all.push(record);
    localStorage.setItem(LS_KEY, JSON.stringify(all));
    return all.length;
}

async function writeToSheet(record) {
    if (!APPS_SCRIPT_URL || APPS_SCRIPT_URL.startsWith('PEGA_AQUI')) {
        console.error('writeToSheet: APPS_SCRIPT_URL no configurada');
        return { ok: false, reason: 'no-config' };
    }
    const payload = JSON.stringify({ token: APPS_SCRIPT_TOKEN, record });
    try {
        const res = await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            redirect: 'follow',
            cache: 'no-cache',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
            body: 'payload=' + encodeURIComponent(payload)
        });
        const text = await res.text();
        try {
            const data = JSON.parse(text);
            if (data.ok) return { ok: true };
            return { ok: false, reason: data.error || 'sheet-error' };
        } catch (_) {
            return res.ok ? { ok: true } : { ok: false, reason: 'bad-response' };
        }
    } catch (e) {
        return { ok: false, reason: e.message };
    }
}

async function sendSupabaseBackup(record) {
    if (!SUPABASE_URL || SUPABASE_URL.startsWith('PEGA_AQUI')) {
        return { ok: false, reason: 'no-config' };
    }
    try {
        const { createClient } = await import('@supabase/supabase-js');
        const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        const row = {
            fecha: record.fecha,
            fecha_iso: record.fechaISO,
            agente_id: String(record.agenteId),
            agente_nombre: record.agenteNombre,
            campana: record.campana || '',
            descripcion: record.descripcion,
            bloques: record.bloques,
            bloques_texto: record.bloquesTexto,
            horas: parseFloat(record.horas) || 0,
            reporte: record.reporte
        };
        const { error } = await db.from(SUPABASE_TABLE).insert([row]);
        if (error) throw error;
        return { ok: true };
    } catch (e) {
        return { ok: false, reason: e.message };
    }
}

function buildRecord(d) {
    return {
        timestamp: new Date().toISOString(),
        fecha: d.dateFmt,
        fechaISO: d.date,
        agenteId: d.agentId,
        agenteNombre: d.agentName,
        campana: d.campaign || '',
        descripcion: d.description,
        bloques: d.blocks.map((b, i) => ({ n: i + 1, inicio: b.inicio, fin: b.fin })),
        bloquesTexto: d.blocks.map((b, i) => `Bloque ${i+1}: ${b.inicio} - ${b.fin}`).join(' | '),
        horas: d.totalHours,
        reporte: d.report || ''
    };
}

function downloadLocalBackups(format) {
    let all = [];
    try { all = JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch (e) {}
    if (!all.length) { showToast('No hay respaldos locales'); return; }
    let blob, name;
    if (format === 'csv') {
        const head = ['timestamp','fecha','agenteId','agenteNombre','campana','descripcion','bloques','horas'];
        const rows = all.map(r => [r.timestamp, r.fecha, r.agenteId, r.agenteNombre, r.campana || '',
            `"${(r.descripcion||'').replace(/"/g,'""')}"`, `"${r.bloquesTexto||''}"`, r.horas].join(','));
        blob = new Blob([head.join(',') + '\n' + rows.join('\n')], { type: 'text/csv' });
        name = 'respaldos_byp.csv';
    } else {
        blob = new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' });
        name = 'respaldos_byp.json';
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
}

async function fetchGviz(sheetName: string) {
  const sheetId = import.meta.env.VITE_GOOGLE_SHEET_ID || process.env.VITE_GOOGLE_SHEET_ID;

  if (!sheetId) {
    throw new Error("❌ Error crítico: El ID de la hoja (VITE_GOOGLE_SHEET_ID) no está definido.");
  }

  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:json&sheet=${sheetName}`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Error en la red: ${response.status} ${response.statusText}`);
    }

    const text = await response.text();

    // FIX CRÍTICO PARA GVIZ: Extraemos solo lo que está entre el primer "{" y el último "}"
    const jsonText = text.substring(text.indexOf('{'), text.lastIndexOf('}') + 1);

    const data = JSON.parse(jsonText);
    return data.table;

  } catch (error) {
    console.error(`Error procesando la hoja '${sheetName}':`, error);
    throw error;
  }
}

async function loadAgents() {
    const sel = document.getElementById('agentSelect');
    try {
        const table = await fetchGviz('Agentes');
        agentsData = table.rows
            .map(r => ({ id: (r.c[0]?.v ?? '').toString().trim(), nombre: (r.c[1]?.v ?? '').toString().trim(), campana: (r.c[2]?.v ?? '').toString().trim() }))
            .filter(a => a.id && a.id.toLowerCase() !== 'agente id');

        const param = new URLSearchParams(window.location.search).get('agenteid');
        let matched = null;

        sel.innerHTML = '<option value="">Selecciona un agente</option>';
        agentsData.forEach(a => {
            const o = document.createElement('option');
            o.value = a.id; o.textContent = a.nombre;
            sel.appendChild(o);
            if (param && a.id.toLowerCase() === param.toLowerCase()) matched = a.id;
        });

        if (matched) {
            sel.value = matched;
            sel.setAttribute('disabled', 'disabled');
            sel.style.opacity = '0.85';
        }
    } catch (e) {
        console.error(e);
        sel.innerHTML = '<option value="">⚠️ Error al cargar — reintenta</option>';
        showToast('No se pudieron cargar los agentes');
    }
}

function addBlock() {
    blockCount++;
    const id = blockCount;
    const wrap = document.createElement('div');
    wrap.className = 'time-block';
    wrap.id = 'block-' + id;
    wrap.innerHTML = `
        ${id > 1 ? `<button type="button" class="remove-btn" onclick="removeBlock(${id})">✕</button>` : ''}
        <div class="text-xs font-bold uppercase tracking-wider mb-3" style="color:var(--gold)">Bloque ${id}</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
                <div class="field-label" style="font-size:12px">Inicio</div>
                ${timePickerHTML(id, 'start', '09', '00', 'AM')}
            </div>
            <div>
                <div class="field-label" style="font-size:12px">Fin</div>
                ${timePickerHTML(id, 'end', '05', '00', 'PM')}
            </div>
        </div>`;
    document.getElementById('blocksContainer')?.appendChild(wrap);
    attachBlockListeners(id);
    renumberBlocks();
    calcHours();
}

function timePickerHTML(id, type, h, m, ap) {
    let hOpts = '';
    for (let i = 1; i <= 12; i++) { const v = String(i).padStart(2,'0'); hOpts += `<option value="${v}" ${v===h?'selected':''}>${v}</option>`; }
    let mOpts = '';
    for (let i = 0; i < 60; i += 5) { const m = String(i).padStart(2,'0'); mOpts += `<option value="${m}" ${m===m?'selected':''}>${m}</option>`; }
    return `
        <div class="time-picker" data-block="${id}" data-type="${type}">
            <select class="time-num tp-hour">${hOpts}</select>
            <span class="time-colon">:</span>
            <select class="time-num tp-min">${mOpts}</select>
            <div class="ampm-toggle">
                <button type="button" class="ampm-btn tp-am ${ap==='AM'?'active':''}" data-val="AM">AM</button>
                <button type="button" class="ampm-btn tp-pm ${ap==='PM'?'active':''}" data-val="PM">PM</button>
            </div>
        </div>`;
}

function attachBlockListeners(id) {
    const block = document.getElementById('block-' + id);
    block.querySelectorAll('.time-num')?.forEach(s => s.addEventListener('change', calcHours));
    block.querySelectorAll('.ampm-btn')?.forEach(btn => {
        btn.addEventListener('click', () => {
            const toggle = btn.parentElement;
            toggle.querySelectorAll('.ampm-btn')?.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            calcHours();
        });
    });
}

function removeBlock(id) {
    const el = document.getElementById('block-' + id);
    if (el) {
        el.style.animation = 'none'; el.style.opacity = '0'; el.style.transform = 'scale(0.95)'; el.style.transition='all .25s';
        setTimeout(() => { el.remove(); renumberBlocks(); calcHours(); }, 250);
    }
}

function renumberBlocks() {
    document.querySelectorAll('#blocksContainer .time-block')?.forEach((b, i) => {
        b.querySelector('div.text-xs').textContent = 'Bloque ' + (i + 1);
    });
}

function getBlockTime(picker) {
    const h = picker.querySelector('.tp-hour').value;
    const m = picker.querySelector('.tp-min').value;
    const ap = picker.querySelector('.ampm-btn.active').dataset.val;
    return { h, m, ap, display: `${parseInt(h)}:${m} ${ap}` };
}

function to24(h, m, ap) {
    let hh = parseInt(h) % 12;
    if (ap === 'PM') hh += 12;
    return hh * 60 + parseInt(m);
}

function calcHours() {
    let totalMin = 0;
    document.querySelectorAll('#blocksContainer .time-block')?.forEach(block => {
        const sp = block.querySelector('[data-type="start"]');
        const ep = block.querySelector('[data-type="end"]');
        const s = getBlockTime(sp), e = getBlockTime(ep);
        let diff = to24(e.h, e.m, e.ap) - to24(s.h, s.m, s.ap);
        if (diff < 0) diff += 24 * 60;
        totalMin += diff;
    });
    const hrs = (totalMin / 60).toFixed(1);
    document.getElementById('totalHours').textContent = hrs;
    const h = Math.floor(totalMin / 60), mm = totalMin % 60;
    document.getElementById('hoursReadable').textContent = 
        `${h} ${h===1?'hora':'horas'}${mm ? ` y ${mm} min` : ''}`;
}

document.addEventListener('DOMContentLoaded', () => {
    loadAgents();
});

document.getElementById('activityForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const agent = agentsData.find(a => a.id === (document.getElementById('agentSelect') as HTMLSelectElement).value);
    if (!agent) { showToast('Selecciona un agente'); return; }

    const blocks = [];
    document.querySelectorAll('#blocksContainer .time-block')?.forEach(block => {
        blocks.push({
            inicio: getBlockTime(block.querySelector('[data-type="start"]')).display,
            fin: getBlockTime(block.querySelector('[data-type="end"]')).display
        });
    });

    const dateVal = (document.getElementById('activityDate') as HTMLInputElement).value;
    const d = new Date(dateVal + 'T00:00:00');
    const dateFmt = `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;

    currentData = {
        agentId: agent.id, agentName: agent.nombre, campaign: agent.campana || '',
        date: dateVal, dateFmt,
        description: (document.getElementById('activityDescription') as HTMLTextAreaElement).value,
        blocks, totalHours: (document.getElementById('totalHours') as HTMLElement).textContent || '0'
    };

    buildReport();

    const record = buildRecord(currentData);
    saveLocalBackup(record);

    const submitBtn = document.getElementById('submitBtn');
    const origTxt = submitBtn?.innerHTML;
    submitBtn!.innerHTML = '<span class="spinner"></span> Guardando…';
    submitBtn!.disabled = true;

    const [sheetRes, supaRes] = await Promise.all([
        writeToSheet(record),
        sendSupabaseBackup(record)
    ]);

    try {
        const all = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
        if (all.length) {
            all[all.length - 1]._sheet = sheetRes.ok;
            all[all.length - 1]._supabase = supaRes.ok;
            all[all.length - 1]._synced = sheetRes.ok || supaRes.ok;
            localStorage.setItem(LS_KEY, JSON.stringify(all));
        }
    } catch (e) {}

    submitBtn!.innerHTML = origTxt;
    submitBtn!.disabled = false;

    const card = document.getElementById('actionsCard');
    if (card) card.style.display = 'block';

    let msg;
    if (sheetRes.ok && supaRes.ok) msg = '✓ Guardado en Sheet y respaldado en Supabase';
    else if (sheetRes.ok) msg = '✓ Guardado en el Sheet (Supabase no disponible)';
    else if (supaRes.ok) msg = '✓ Respaldado en Supabase (Sheet no disponible)';
    else msg = '⚠ Guardado solo localmente (revisa configuración)';
    showToast(msg);
    setTimeout(() => card?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
});

function buildReport() {
    const d = currentData;
    const blocksTxt = d?.blocks.map((b, i) => `Bloque ${i+1} inicio: ${b.inicio} - Bloque ${i+1} fin: ${b.fin}`).join('\n');
    const report =
`📅 EoD Report – ${d?.dateFmt}

🛠️ Actividades realizadas:

${d?.description}

🕐 Hora de inicio: ${d?.blocks[0]?.inicio || 'N/A'}
🕑 Hora de finalización: ${d?.blocks[d?.blocks.length-1]?.fin || 'N/A'}

📊 Bloques de tiempo:
${blocksTxt}

⏰ Horas cumplidas: ${d?.totalHours}h
✅ Completado! 🚀`;
    document.getElementById('reportPreview').textContent = report;
    currentData!.report = report;
}

document.getElementById('copyBtn')?.addEventListener('click', () => {
    if (!currentData?.report) return;
    navigator.clipboard.writeText(currentData.report)
        .then(() => showToast('Reporte copiado ✓'))
        .catch(() => showToast('No se pudo copiar'));
});

document.getElementById('addBlockBtn')?.addEventListener('click', addBlock);

function escHtml(s: string | null | undefined) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatGvizDate(v: any): string {
    if (v == null || v === '') return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'object' && v.f) {
        const d = new Date(v.f || v.v);
        if (!isNaN(d)) return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
    }
    return String(v);
}

function parseSheetRows(table: any, agentId: string, agentName: string) {
    return (table.rows || []).map((r: any) => {
        const c = r.c || [];
        return {
            fecha: formatGvizDate(c[1]?.v),
            id: String(c[2]?.v ?? '').trim(),
            nombre: String(c[3]?.v ?? '').trim(),
            desc: String(c[4]?.v ?? ''),
            bloques: String(c[5]?.v ?? ''),
            horas: parseFloat(c[6]?.v) || 0
        };
    }).filter((x: any) => {
        if (!x.id && !x.nombre) return false;
        if (x.id.toLowerCase() === 'agente id') return false;
        return x.id.toLowerCase() === agentId.toLowerCase() || x.nombre.toLowerCase() === agentName.toLowerCase();
    }).map(({ fecha, desc, bloques, horas }: any) => ({ fecha, desc, bloques, horas }));
}

async function fetchAgentHistory(agentId: string, agentName: string) {
    const normalize = (rows: any[]) => rows.map(r => ({ fecha: r.fecha || '', desc: r.descripcion || r.desc || '', bloques: r.bloques_texto || r.bloques || '', horas: parseFloat(r.horas) || 0 }));

    if (SUPABASE_URL && !SUPABASE_URL.startsWith('PEGA_AQUI')) {
        try {
            const { createClient } = await import('@supabase/supabase-js');
            const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            const res = await fetch(`${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?agente_id=eq.${encodeURIComponent(agentId)}&select=fecha,descripcion,bloques_texto,horas,created_at&order=created_at.desc&limit=60`, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY } });
            if (res.ok) {
                const data = await res.json();
                if (data.length) return { rows: normalize(data), source: 'supabase' };
            }
        } catch (e) {}
    }

    try {
        const table = await fetchGviz('Datos');
        const rows = parseSheetRows(table, agentId, agentName);
        if (rows.length) return { rows, source: 'sheet' };
    } catch (e) {}

    try {
        const all = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
        const rows = all.filter((r: any) => String(r.agenteId) === agentId).map((r: any) => ({ fecha: r.fecha, desc: r.descripcion, bloques: r.bloquesTexto, horas: parseFloat(r.horas) || 0 }));
        if (rows.length) return { rows, source: 'local' };
    } catch (e) {}

    return { rows: [], source: 'none' };
}

function _pdfDayName(dateFmt: string): string {
    const [day, month, year] = dateFmt.split('/').map(Number);
    const d = new Date(year, month - 1, day);
    return isNaN(d) ? '' : d.toLocaleDateString('es-ES', { weekday: 'long' });
}

document.getElementById('pdfBtn')?.addEventListener('click', async () => {
    if (!currentData) return;
    const btn = document.getElementById('pdfBtn');
    const orig = btn?.innerHTML;
    btn!.innerHTML = '<span class="spinner"></span> Generando…';
    btn!.disabled = true;
    try {
        const { rows: history } = await fetchAgentHistory(currentData.agentId, currentData.agentName);
        const html = buildPrintDocument(currentData, history);
        const printWindow = window.open('', '_blank', 'width=900,height=700,scrollbars=yes');
        printWindow!.document.write(html);
        printWindow!.document.close();
        await new Promise(r => setTimeout(r, 400));
        printWindow!.print();
        showToast('En el diálogo, elige "Guardar como PDF"');
    } catch (err) {
        console.error(err);
        showToast('No se pudo generar el documento');
    } finally {
        btn!.innerHTML = orig;
        btn!.disabled = false;
    }
});

function buildPrintDocument(d: any, historyRows: any[]) {
    const curBlocks = d.blocks.map((b: any, i: number) => `<tr><td style="padding:10px 14px;border-bottom:1px solid #eef0f7;color:#7a85a8;font-size:11px;width:80px">Bloque ${i + 1}</td><td style="padding:10px 14px;border-bottom:1px solid #eef0f7;font-size:12px;color:#1a2b5e;font-weight:600">${escHtml(b.inicio)}</td><td style="padding:10px 14px;border-bottom:1px solid #eef0f7;color:#a5adc7;font-size:11px;width:30px;text-align:center">→</td><td style="padding:10px 14px;border-bottom:1px solid #eef0f7;font-size:12px;color:#1a2b5e;font-weight:600">${escHtml(b.fin)}</td></tr>`).join('');

    const curBloquesTxt = d.blocks.map((b: any, i: number) => `Bloque ${i + 1}: ${b.inicio} – ${b.fin}`).join(' · ');
    const isSameEntry = (r: any) => r.fecha === d.dateFmt && r.desc === d.description && Math.abs((parseFloat(r.horas) || 0) - (parseFloat(d.totalHours) || 0)) < 0.01;
    const history = (historyRows || []).filter((r: any) => !isSameEntry(r));
    const allRows = [{ fecha: d.dateFmt, desc: d.description, bloques: curBloquesTxt, horas: parseFloat(d.totalHours) || 0, _current: true }, ...history];

    const total = allRows.reduce((s: number, r: any) => s + r.horas, 0);
    const maxH = Math.max(...allRows.map((r: any) => r.horas), 1);
    const accentColors = ['#d4a017', '#1a2b5e', '#2a3f7a', '#e8c252', '#3a4f8a', '#c8941a'];

    const historyCards = allRows.map((r, idx) => {
        const color = r._current ? '#d4a017' : accentColors[(idx + 1) % accentColors.length];
        const barW = Math.max(8, Math.round((r.horas / maxH) * 100));
        const dayName = _pdfDayName(r.fecha);
        return `<div style="margin-bottom:16px;border:1px solid #e4e7f0;border-radius:14px;overflow:hidden;${r._current ? 'border:2px solid #d4a017;box-shadow:0 4px 16px rgba(212,160,23,0.15)' : ''}"><div style="display:block;padding:18px 22px;background:${r._current ? '#fffbf0' : '#fafbfe'}"><table style="width:100%;border-collapse:collapse"><tr><td style="width:48px;vertical-align:top"><div style="width:40px;height:40px;border-radius:10px;background:${color};color:#fff;font-size:14px;font-weight:800;text-align:center;line-height:40px">${idx + 1}</div></td><td style="vertical-align:top;padding-left:12px"><div style="font-size:13px;font-weight:700;color:#0f172a;line-height:1.5">${escHtml(r.desc)}</div><div style="font-size:9px;color:#8892b8;margin-top:4px">${escHtml(r.fecha)}${dayName ? ' · ' + dayName : ''}${r._current ? ' · <span style="color:#d4a017;font-weight:700">Registro actual</span>' : ''}</div></td><td style="width:70px;text-align:right;vertical-align:top"><div style="font-size:20px;font-weight:800;color:${color}">${r.horas.toFixed(1)}h</div></td></tr></table></div>${r.bloques ? `<div style="padding:16px 22px 18px;background:#fff;border-top:1px solid #eef0f7"><div style="font-size:9px;color:#8892b8;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:6px;font-weight:600">Bloques de tiempo</div><div style="font-size:10px;color:#4a5578;line-height:1.6">${escHtml(r.bloques)}</div><div style="margin-top:10px;height:5px;background:#eef0f7;border-radius:3px;overflow:hidden"><div style="width:${barW}%;height:100%;background:${color};border-radius:3px"></div></div></div>` : ''}</div>`;
    }).join('');

    const generatedAt = new Date().toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' });

    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Reporte ByP</title><style>@page { size: A4; margin: 18mm 16mm 22mm 16mm; } * { box-sizing: border-box; } body { font-family: Inter, 'Segoe UI', Arial, sans-serif; background: #fff; color: #1a2b5e; margin: 0; padding: 0; line-height: 1.5; } .page { max-width: 794px; margin: 0 auto; } .header { background: #fff; padding: 36px 40px 32px; color: #1a2b5e; border-bottom: 3px solid #d4a017; margin-bottom: 22px; } .header table { width: 100%; border-collapse: collapse; } .header td { vertical-align: middle; } .logo-box { width: 56px; height: 56px; border-radius: 14px; background: #f7f8fc; border: 1px solid #eef0f7; text-align: center; line-height: 56px; overflow: hidden; } .logo-box img { width: 44px; height: 44px; object-fit: contain; vertical-align: middle; } .header-title { font-size: 24px; font-weight: 800; margin-top: 4px; letter-spacing: -0.02em; color: #1a2b5e; } .header-sub { font-size: 10px; color: #1a2b5e; text-transform: uppercase; letter-spacing: 0.14em; font-weight: 600; } .date-badge { display: inline-block; background: #1a2b5e; border: 1px solid #1a2b5e; border-radius: 20px; padding: 6px 14px; font-size: 10px; font-weight: 700; color: #e8c252; } .agent-card { margin-top: 24px; background: #f7f8fc; border: 1px solid #eef0f7; border-radius: 14px; padding: 18px 22px; } .agent-card table { width: 100%; border-collapse: collapse; } .agent-avatar { width: 48px; height: 48px; border-radius: 50%; background: linear-gradient(135deg, #d4a017, #e8c252); text-align: center; line-height: 48px; font-size: 20px; font-weight: 800; color: #1a2b5e; } .agent-name { font-size: 18px; font-weight: 700; margin-top: 2px; } .agent-id { font-size: 10px; color: #8892b8; margin-top: 2px; } .hours-big { font-size: 32px; font-weight: 800; color: #e8c252; margin-top: 2px; line-height: 1; } .hours-label { font-size: 9px; color: #aab4d8; text-transform: uppercase; letter-spacing: 0.08em; } .kpis { display: flex; gap: 10px; margin-top: 18px; } .kpi { flex: 1; border-radius: 12px; padding: 14px 16px; } .kpi-navy { background: #1a2b5e; color: #fff; } .kpi-light { background: #f7f8fc; border: 1px solid #eef0f7; color: #1a2b5e; } .kpi-gold { background: #fffbf0; border: 1px solid rgba(212,160,23,0.25); color: #c8941a; } .kpi-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.8; } .kpi-value { font-size: 24px; font-weight: 800; margin-top: 4px; } .section-title { font-size: 13px; font-weight: 800; color: #1a2b5e; margin-bottom: 10px; padding-bottom: 6px; border-bottom: 2px solid #d4a017; display: inline-block; margin-top: 22px; } .card { background: #fafbfe; border: 1px solid #eef0f7; border-radius: 12px; padding: 16px 18px; margin-bottom: 14px; } .card-label { font-size: 9px; color: #a5adc7; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 600; margin-bottom: 6px; } .card-text { font-size: 13px; color: #1a2b5e; line-height: 1.6; font-weight: 500; } table.schedule { width: 100%; border-collapse: collapse; } table.schedule td { padding: 9px 12px; border-bottom: 1px solid #eef0f7; font-size: 12px; } .schedule-header { background: #f7f8fc; border-bottom: 1px solid #eef0f7; font-size: 10px; font-weight: 700; color: #7a85a8; text-transform: uppercase; letter-spacing: 0.06em; } .time-box { background: #fff; border: 1px solid #eef0f7; border-radius: 12px; padding: 14px 16px; } .time-box-label { font-size: 9px; color: #a5adc7; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 4px; } .time-box-value { font-size: 15px; font-weight: 700; color: #1a2b5e; margin-top: 4px; } .history-card { border: 1px solid #e4e7f0; border-radius: 12px; overflow: hidden; margin-bottom: 10px; } .history-card.current { border: 2px solid #d4a017; box-shadow: 0 3px 12px rgba(212,160,23,0.12); } .history-header { padding: 12px 16px; display: block; } .history-header.current { background: #fffbf0; } .history-header.past { background: #fafbfe; } .history-body { padding: 10px 16px 12px; background: #fff; border-top: 1px solid #eef0f7; } .history-desc { font-size: 12px; font-weight: 700; color: #1a2b5e; line-height: 1.4; } .history-meta { font-size: 9px; color: #7a85a8; margin-top: 3px; } .history-hours { position: absolute; top: 12px; right: 16px; font-size: 18px; font-weight: 800; } .history-blocks { font-size: 10px; color: #3a4570; line-height: 1.5; } .bar-bg { margin-top: 8px; height: 4px; background: #eef0f7; border-radius: 2px; overflow: hidden; } .bar-fill { height: 100%; border-radius: 2px; } .chart-box { background: #f7f8fc; border: 1px solid #eef0f7; border-radius: 12px; padding: 14px 16px; margin-top: 10px; } .chart-table { width: 100%; border-collapse: collapse; } .chart-table td { text-align: center; vertical-align: bottom; padding: 0 3px; } .chart-bar-wrap { height: 50px; display: block; position: relative; } .chart-bar { position: absolute; bottom: 0; left: 50%; margin-left: -10px; width: 20px; border-radius: 3px 3px 0 0; } .chart-date { font-size: 8px; color: #7a85a8; margin-top: 3px; } </style></head><body><div class="page"><header class="header"><table><tr><td class="logo-box"><img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP"></td><td style="padding-left:16px"><div class="header-title">Reporte End of Day</div><div class="header-sub">ByP Solutions · Registro de Actividades</div></td><td style="text-align:right"><span class="date-badge">${d.dateFmt}</span></td></tr></table></header><div class="agent-card"><table><tr><td style="width:60px">${((d: any) => { const n = (d.agentName || '?').split(' ').filter(Boolean).map((p: string) => p[0]).slice(0,2).join('').toUpperCase(); return `<div style="width:48px;height:48px;border-radius:50%;background:linear-gradient(135deg,rgba(212,160,23,.78),rgba(232,194,82,.74));display:flex;align-items:center;justify-content:center;font-weight:700;color:#1a2b5e">${escHtml(n)}</div>`; })(d)}</td><td style="padding-left:16px"><div class="agent-name">${escHtml(d.agentName || '—')}</div><div class="agent-id">ID: ${escHtml(d.agentId || '—')}</div></td></tr></table><div class="kpis" style="margin-top:18px"><div class="kpi kpi-gold"><div class="kpi-label">Hor. Total</div><div class="kpi-value" style="color:#c8941a">${d.totalHours}h</div></div></div></div><div class="card"><div class="card-label">Actividad</div><div class="card-text">${escHtml(d.description || '').replace(/\n/g, '<br>')}</div></div><div class="card"><div class="card-label">Horarios</div><table class="schedule"><tbody>${curBlocks}</tbody></table></div>${historyCards ? `<div class="section-title">Historial Reciente</div>${historyCards}` : ''}<footer style="text-align:center;margin-top:32px;color:#a5adc7;font-size:11px">Generado ${generatedAt}</footer></div></body></html>`;
}

// Expose functions to window for inline onclick handlers (for backward compatibility if needed)
declare global { interface Window { removeBlock: typeof removeBlock; downloadLocalBackups: typeof downloadLocalBackups; } }
window.removeBlock = removeBlock;
window.downloadLocalBackups = downloadLocalBackups;