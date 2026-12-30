#!/usr/bin/env node
/**
 * Smoke test del portal /firebaseai.
 *
 * Ejecuta public/firebaseai/app.js en un DOM simulado, con un fetch que sirve los
 * JSON reales generados por collect.cjs, renderiza TODAS las pestanas y falla si
 * alguna vista lanza una excepcion o deja "undefined"/"NaN" en el HTML.
 *
 * Uso: node scripts/firebaseai/smoke-test.cjs
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const PUB = path.join(ROOT, 'public', 'firebaseai');
const DATA = path.join(__dirname, 'private-data');

const problems = [];
const note = (m) => problems.push(m);
const ok = (m) => console.log('  ok  ' + m);

// ------------------------------------------------------------------ fake DOM
function makeEl(id) {
  return {
    id, innerHTML: '', className: '', textContent: '', value: '', checked: false,
    style: {}, attrs: {},
    onclick: null, oninput: null, onchange: null, onkeydown: null,
    focus() {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; },
  };
}
const els = {};
const tabButtons = {};
const document = {
  getElementById(id) { if (!els[id]) els[id] = makeEl(id); return els[id]; },
  querySelector(sel) { return sel === '[data-more]' ? null : (els[sel.replace('#', '')] || null); },
  querySelectorAll(sel) {
    if (sel !== '#tabs button' || !els.tabs) return [];
    const out = [];
    const re = /data-tab="([^"]+)"/g;
    let m;
    while ((m = re.exec(els.tabs.innerHTML)) !== null) {
      const tab = m[1];
      // Cache the button object so the onclick assigned by renderTabs survives.
      if (!tabButtons[tab]) {
        tabButtons[tab] = { getAttribute: (k) => (k === 'data-tab' ? tab : null), onclick: null, tab };
      }
      out.push(tabButtons[tab]);
    }
    return out;
  },
  createElement() { return makeEl('tmp'); },
  body: { appendChild() {}, removeChild() {} },
};

// fetch que sirve los archivos reales del portal
const fetchShim = (url) => {
  const rel = String(url).split('?')[0].replace(/^\.\//, '');
  const file = path.join(PUB, rel);
  return new Promise((resolve) => {
    if (!fs.existsSync(file)) return resolve({ ok: false, status: 404, json: () => Promise.resolve(null) });
    const body = fs.readFileSync(file, 'utf8');
    resolve({ ok: true, status: 200, text: () => Promise.resolve(body), json: () => Promise.resolve(JSON.parse(body)) });
  });
};

// ------------------------------------------------------------------ run app
const src = fs.readFileSync(path.join(PUB, 'app.js'), 'utf8');
const sandbox = {
  document, fetch: fetchShim, console,
  setTimeout, clearTimeout, Promise, Date, JSON, Math, Number, String, Object, Array, isFinite, isNaN, RegExp,
};
sandbox.window = sandbox;
try {
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'app.js' });
} catch (e) {
  console.error('FALLO al evaluar app.js: ' + e.message);
  process.exit(1);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const check = (label, html) => {
  if (!html || html.length < 50) {
    note(label + ': HTML vacio o demasiado corto (' + (html ? html.length : 0) + ')');
    return;
  }
  ['undefined', 'NaN', '[object Object]'].forEach((bad) => {
    if (html.indexOf(bad) !== -1) note(label + ': contiene "' + bad + '"');
  });
  if (/Error cargando datos/.test(html)) note(label + ': mostro el estado de error');
  ok(label + ' (' + html.length + ' chars)');
};

const clickTab = (t) => {
  const btn = document.querySelectorAll('#tabs button').find((b) => b.tab === t);
  if (!btn || typeof btn.onclick !== 'function') {
    note('la pestana "' + t + '" no tiene manejador de click');
    return false;
  }
  btn.onclick();
  return true;
};

// ------------------------------------------------------------------ asserts
(async () => {
  console.log('== Estado de datos ==');
  const required = ['snapshot.json', 'summary.json', 'tasks.json', 'sessions.json', 'uploads.json', 'users.json', 'realtime-db.json', 'camera-policy.json'];
  required.forEach((f) => {
    if (!fs.existsSync(path.join(DATA, f))) note('falta el archivo de datos ' + f);
    else ok('datos: ' + f + ' (' + fs.statSync(path.join(DATA, f)).size + ' bytes)');
  });

  for (let i = 0; i < 60 && els.view.innerHTML.indexOf('Cargando') !== -1; i++) await wait(50);
  await wait(120);

  console.log('\n== Pestanas ==');
  const tabs = ['resumen', 'tareas', 'videos', 'uploads', 'usuarios', 'calidad', 'cuotas', 'realtime', 'camara', 'api', 'descargas'];
  for (const t of tabs) {
    try {
      if (!clickTab(t)) continue;
      check('pestana ' + t, els.view.innerHTML);
    } catch (e) {
      note('pestana ' + t + ' LANZA: ' + e.message);
    }
  }

  console.log('\n== Interacciones ==');
  try {
    clickTab('camara');
    els.dev.value = 'SM-A346';
    els.dev.oninput();
    var out = els.devout.innerHTML || '';
    if (!/NO COMPATIBLE|BLOQUEADO/.test(out)) note('el comprobador no marco SM-A346 como no compatible: ' + out.slice(0, 140));
    else ok('comprobador de dispositivo: SM-A346 -> ' + out.replace(/<[^>]+>/g, '').slice(0, 80));
    els.dev.value = 'Pixel 8';
    els.dev.oninput();
    if (!/PERMITIDO/.test(els.devout.innerHTML)) note('Pixel 8 deberia salir PERMITIDO: ' + els.devout.innerHTML.slice(0, 140));
    else ok('comprobador de dispositivo: Pixel 8 -> PERMITIDO');
  } catch (e) {
    note('el comprobador de dispositivo LANZA: ' + e.message);
  }

  try {
    clickTab('videos');
    els['f-q'].value = 'Oil Change';
    els['f-q'].oninput();
    await wait(400);
    if (els.view.innerHTML.indexOf('Oil Change') === -1) note('la busqueda "Oil Change" no encontro resultados');
    else ok('busqueda en videos: "Oil Change" encontrada en ' + els.view.innerHTML.length + ' chars');
  } catch (e) {
    note('la busqueda LANZA: ' + e.message);
  }

  try {
    clickTab('uploads');
    els['f-flag'].checked = true;
    els['f-flag'].onchange();
    ok('filtro "solo no aprobados" aplicado (' + els.view.innerHTML.length + ' chars)');
  } catch (e) {
    note('el filtro de marcados LANZA: ' + e.message);
  }

  try {
    clickTab('tareas');
    els['f-org'].value = 'Datoric Commercial - LATAM';
    els['f-org'].onchange();
    ok('filtro por organizacion aplicado (' + els.view.innerHTML.length + ' chars)');
  } catch (e) {
    note('el filtro de organizacion LANZA: ' + e.message);
  }

  console.log('\n================ RESULTADO ================');
  if (problems.length) {
    console.log('FALLOS (' + problems.length + '):');
    problems.forEach((p) => console.log('  - ' + p));
    process.exitCode = 1;
  } else {
    console.log('Todo correcto: ' + tabs.length + ' pestanas renderizadas sin errores.');
  }
})();
