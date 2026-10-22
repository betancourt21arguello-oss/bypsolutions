/* Portal QA de Minute — cliente del servidor (local o Pages Function).
 * Todo lo que se muestra viene de la API real de Minute o de Supabase. */
(function () {
  'use strict';

  /* La API vive junto a la pagina (api/ relativo), asi el mismo build sirve
   * en http://127.0.0.1:5178/qa/ y en https://<dominio>/qa/. */
  var API = new URL('api', window.location.href.replace(/[^/]*$/, '')).pathname.replace(/\/$/, '');
  var TOKEN = sessionStorage.getItem('qa_token') || '';
  var state = {
    tab: 'cuenta',
    accountVideos: [],
    accountSessions: [],
    q: '',
    filter: '',
    dq: '',
    dApproval: '',
    dUser: '',
    videos: [],
    sessions: [],
    users: [],
    stats: null,
    caps: { bulk: false, bulkHint: '' },
    polling: null,
  };

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var nf = function (n, d) {
    if (n == null || n === '') return '—';
    var v = Number(n);
    if (!isFinite(v)) return '—';
    return v.toLocaleString('es-VE', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
  };
  var dt = function (s) {
    if (!s) return '—';
    var d = new Date(s);
    if (isNaN(d.getTime())) return esc(s);
    return d.toLocaleString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  var pill = function (ok, label, cls) {
    return '<span class="pill ' + (cls || (ok ? 'ok' : 'bad')) + '">' + esc(label) + '</span>';
  };
  var statusPill = function (approval) {
    if (approval === 'rejected') return pill(false, 'rechazado', 'bad');
    return pill(true, 'aprobado', 'ok');
  };

  function request(method, url, body) {
    var opts = { method: method, headers: { 'Content-Type': 'application/json' } };
    if (TOKEN) opts.headers['x-qa-token'] = TOKEN;
    if (body !== undefined) opts.body = JSON.stringify(body);
    return fetch(API + url, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401 && !j.__tokenPrompt) {
          j.__tokenPrompt = true;
          askToken(j.error || 'token invalido');
        }
        return { status: r.status, ok: r.ok, data: j };
      });
    });
  }

  /** Pide el token del operador (lo exige la API cuando esta expuesta). */
  function askToken(msg) {
    var t = window.prompt(
      'La API pide un token de operador.\n\n' + (msg || '') + '\n\nToken:',
      TOKEN
    );
    if (t) {
      TOKEN = t.trim();
      sessionStorage.setItem('qa_token', TOKEN);
      window.location.reload();
    }
  }

  // ------------------------------------------------------------------ tabs
  function showTab(name) {
    state.tab = name;
    ['cuenta', 'lista', 'carga', 'dashboard', 'docs'].forEach(function (t) {
      var v = $('view-' + t);
      if (v) v.hidden = (t !== name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) {
      b.className = (b.getAttribute('data-tab') === name) ? 'active' : '';
    });
    if (name === 'lista') loadAccounts();
    if (name === 'dashboard') loadDashboard();
  }

  // --------------------------------------------------------------- consulta
  function runQuery() {
    var email = $('c-email').value.trim();
    var pass = $('c-pass').value;
    var label = $('c-label').value.trim();
    if (!email || !pass) {
      showError('c-error', 'Escribe el correo y la clave de la cuenta.');
      return;
    }
    $('c-go').disabled = true;
    $('c-status').innerHTML = '<span class="spin"></span> consultando…';
    $('c-error').hidden = true;

    request('POST', '/session', { email: email, password: pass, label: label || null })
      .then(function (r) {
        $('c-go').disabled = false;
        if (!r.ok) {
          $('c-status').textContent = '';
          showError('c-error', r.data.error || 'La consulta fallo.');
          return;
        }
        $('c-status').textContent = 'Listo: ' + (r.data.videos || []).length + ' videos.';
        state.accountVideos = r.data.videos || [];
        state.accountSessions = r.data.sessions || [];
        renderAccount();
      })
      .catch(function (e) {
        $('c-go').disabled = false;
        $('c-status').textContent = '';
        showError('c-error', e.message);
      });
  }

  function showError(id, msg) {
    var el = $(id);
    el.innerHTML = '<b>Error.</b> ' + esc(msg);
    el.hidden = false;
  }

  function renderAccount() {
    var box = $('c-result');
    box.hidden = false;
    var vids = state.accountVideos;
    var flagged = vids.filter(function (v) { return v.approval === 'rejected'; });
    var minutes = state.accountSessions.reduce(function (a, s) { return a + Number(s.duration_minutes || 0); }, 0);
    var tasks = {};
    vids.forEach(function (v) { if (v.task_name) tasks[v.task_name] = 1; });
    $('c-kpis').innerHTML = [
      ['Videos', vids.length, 'subidos'],
      ['Sesiones', state.accountSessions.length, 'grabaciones'],
      ['Minutos', nf(minutes), 'grabados'],
      ['Tareas', Object.keys(tasks).length, 'distintas'],
      ['Marcados', flagged.length, 'rechazados en revision'],
    ].map(function (i) {
      return '<div class="kpi glass"><div class="k">' + esc(i[0]) + '</div><div class="v">' + esc(i[1]) +
        '</div><div class="h">' + esc(i[2]) + '</div></div>';
    }).join('');

    var q = state.q.toLowerCase();
    var rows = vids.filter(function (v) {
      if (state.filter && v.approval !== state.filter) return false;
      if (!q) return true;
      return Object.keys(v).some(function (k) {
        var val = v[k];
        return val != null && String(val).toLowerCase().indexOf(q) !== -1;
      });
    });
    $('c-count').textContent = rows.length + ' de ' + vids.length + ' videos';
    var tb = $('c-table').querySelector('tbody');
    tb.innerHTML = rows.length ? rows.map(function (v) {
      return '<tr>' +
        '<td>' + esc(dt(v.recorded_at)) + '</td>' +
        '<td><b>' + esc(v.task_name || '(sin tarea)') + '</b></td>' +
        '<td class="num">' + nf(v.duration_minutes) + '</td>' +
        '<td>' + statusPill(v.approval) + '</td>' +
        '<td>' + (v.rejection_reason ? esc(v.rejection_reason) : '<span class="muted">—</span>') + '</td>' +
        '<td>' + (v.quality_overall ? esc(v.quality_overall) : '<span class="muted">—</span>') + '</td>' +
        '<td class="mono">' + esc(v.file_name || '—') + '</td>' +
        '<td>' + (v.preview_url ? '<a class="btn sm" href="' + esc(v.preview_url) + '" target="_blank" rel="noopener">abrir</a>' : '<span class="muted">—</span>') + '</td>' +
        '<td class="mono">' + esc(v.session_id || '') + '</td>' +
        '</tr>';
    }).join('') : '<tr><td colspan="9" class="muted">Sin resultados.</td></tr>';
  }

  function downloadCsv(name, headers, rows) {
    var lines = [headers.join(',')].concat(rows.map(function (r) {
      return r.map(function (c) {
        var s = String(c == null ? '' : c);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }));
    var blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }

  // ----------------------------------------------------------------- lista
  function loadAccounts() {
    request('GET', '/accounts').then(function (r) {
      if (!r.ok) return;
      var rows = r.data.accounts || [];
      $('l-count').textContent = rows.length + ' cuentas';
      $('l-table').querySelector('tbody').innerHTML = rows.length ? rows.map(function (a) {
        return '<tr>' +
          '<td><b>' + esc(a.email) + '</b>' + (a.has_password ? '' : ' <span class="pill warn">sin clave</span>') + '</td>' +
          '<td>' + esc(a.label || '—') + '</td>' +
          '<td>' + (a.last_status ? pill(a.last_status === 'ok', a.last_status, a.last_status === 'ok' ? 'ok' : 'bad') : '<span class="muted">—</span>') + '</td>' +
          '<td class="num">' + esc(a.sessions_count == null ? '—' : a.sessions_count) + '</td>' +
          '<td class="num">' + esc(a.videos_count == null ? '—' : a.videos_count) + '</td>' +
          '<td class="num">' + esc(a.flagged_count == null ? '—' : a.flagged_count) + '</td>' +
          '<td class="num">' + nf(a.minutes_total) + '</td>' +
          '<td>' + esc(dt(a.last_login_at)) + '</td>' +
          '<td class="muted">' + esc(a.last_error || '—') + '</td>' +
          '</tr>';
      }).join('') : '<tr><td colspan="9" class="muted">Sin cuentas guardadas.</td></tr>';
    });
  }

  // ----------------------------------------------------------------- carga
  function parseList(text) {
    var out = [];
    text.split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line || line.charAt(0) === '#') return;
      var parts = line.split(/[;,\t]/).map(function (s) { return s.trim(); });
      if (!parts[0]) return;
      out.push({ email: parts[0], password: parts[1] || '', label: parts[2] || null });
    });
    return out;
  }

  function saveList() {
    var list = parseList($('m-list').value);
    if (!list.length) { $('m-status').textContent = 'La lista esta vacia.'; return null; }
    $('m-status').innerHTML = '<span class="spin"></span> guardando ' + list.length + ' cuentas…';
    return request('POST', '/accounts', { accounts: list }).then(function (r) {
      if (!r.ok) { $('m-status').textContent = 'Error: ' + (r.data.error || 'desconocido'); return null; }
      $('m-status').textContent = list.length + ' cuentas guardadas en Supabase.';
      return list;
    });
  }

  function startRun() {
    saveList().then(function (list) {
      if (!list) return;
      // En el portal de la nube no se puede correr la carga completa desde el
      // navegador (limite de tiempo del Worker): la lista queda guardada y se
      // ejecuta desde el PC.
      if (!state.caps.bulk) {
        $('m-status').textContent = 'Lista guardada. ' + (state.caps.bulkHint || '');
        $('m-progress').hidden = true;
        $('m-stop').disabled = true;
        return;
      }
      $('m-stop').disabled = false;
      request('POST', '/run', {
        mode: $('m-mode').value,
        workers: Number($('m-workers').value),
        maxSessions: Number($('m-max').value) || undefined,
      }).then(function (r) {
        if (!r.ok) { $('m-status').textContent = 'Error: ' + (r.data.error || 'desconocido'); return; }
        $('m-progress').hidden = false;
        pollRun();
      });
    });
  }

  function pollRun() {
    if (state.polling) clearInterval(state.polling);
    state.polling = setInterval(function () {
      request('GET', '/run/current').then(function (r) {
        if (!r.ok) return;
        var j = r.data || {};
        $('m-progress').hidden = false;
        var pct = j.total ? Math.round((j.done || 0) * 100 / j.total) : 0;
        $('m-bar').style.width = pct + '%';
        $('m-detail').innerHTML = (j.status || 'idle') + ' &middot; ' + (j.done || 0) + '/' + (j.total || 0) +
          ' cuentas &middot; ' + (j.ok || 0) + ' ok &middot; ' + (j.failed || 0) + ' fallidas' +
          ' &middot; ' + (j.videos || 0) + ' videos &middot; ' + (j.flagged || 0) + ' marcados' +
          (j.current ? ' &middot; ahora: <span class="mono">' + esc(j.current) + '</span>' : '');
        if (j.status === 'done' || j.status === 'failed') {
          clearInterval(state.polling); state.polling = null;
          $('m-stop').disabled = true;
          $('m-status').textContent = j.status === 'done' ? 'Corrida terminada.' : ('Corrida fallo: ' + (j.error || ''));
        }
      });
    }, 1500);
  }

  // ------------------------------------------------------------- dashboard
  function loadDashboard() {
    request('GET', '/stats').then(function (r) {
      if (!r.ok) return;
      state.stats = r.data;
      var s = r.data || {};
      $('d-kpis').innerHTML = [
        ['Videos', s.videos || 0, 'en Supabase'],
        ['Sesiones', s.sessions || 0, 'grabaciones'],
        ['Cuentas', s.accounts || 0, 'guardadas'],
        ['Aprobados', s.approved || 0, 'sin flag'],
        ['Rechazados', s.rejected || 0, 'marcados'],
        ['Sesiones marcadas', s.flaggedSessions || 0, 'con motivo'],
      ].map(function (i) {
        return '<div class="kpi glass"><div class="k">' + esc(i[0]) + '</div><div class="v">' + esc(i[1]) +
          '</div><div class="h">' + esc(i[2]) + '</div></div>';
      }).join('');
      var sel = $('d-user');
      var users = (s.accountStatuses || []).map(function (a) { return a.email; });
      var current = sel.value;
      sel.innerHTML = '<option value="">Todas las cuentas</option>' + users.map(function (e) {
        return '<option value="' + esc(e) + '">' + esc(e) + '</option>';
      }).join('');
      sel.value = current;
    });
    request('GET', '/videos?limit=1000').then(function (r) {
      if (!r.ok) return;
      state.videos = r.data.videos || [];
      renderDashboard();
    });
    request('GET', '/sessions').then(function (r) {
      if (!r.ok) return;
      state.sessions = r.data.sessions || [];
      renderDashboard();
    });
  }

  function renderDashboard() {
    var q = state.dq.toLowerCase();
    var rows = state.videos.filter(function (v) {
      if (state.dApproval && v.approval !== state.dApproval) return false;
      if (state.dUser && v.user_email !== state.dUser) return false;
      if (!q) return true;
      return Object.keys(v).some(function (k) {
        var val = v[k];
        return val != null && String(val).toLowerCase().indexOf(q) !== -1;
      });
    });
    $('d-count').textContent = rows.length + ' de ' + state.videos.length + ' videos';
    $('d-table').querySelector('tbody').innerHTML = rows.length ? rows.slice(0, 400).map(function (v) {
      return '<tr>' +
        '<td class="mono">' + esc(v.user_email) + '</td>' +
        '<td>' + esc(dt(v.recorded_at)) + '</td>' +
        '<td><b>' + esc(v.task_name || '—') + '</b><div class="muted mono">' + esc(v.task_category || '') + '</div></td>' +
        '<td class="num">' + nf(v.duration_minutes) + '</td>' +
        '<td>' + (v.flagged ? pill(false, 'si', 'warn') : '<span class="muted">sin flag</span>') + '</td>' +
        '<td>' + statusPill(v.approval) + (v.review_verdict ? ' ' + pill(false, v.review_verdict, 'info') : '') + '</td>' +
        '<td>' + (v.rejection_reason ? esc(v.rejection_reason) : '<span class="muted">—</span>') + '</td>' +
        '<td>' + (v.quality_overall ? esc(v.quality_overall) : '<span class="muted">—</span>') + '</td>' +
        '<td class="mono">' + esc(v.file_name || '—') + '</td>' +
        '<td>' + (v.preview_url ? '<a class="btn sm" href="' + esc(v.preview_url) + '" target="_blank" rel="noopener">abrir</a>' : '<span class="muted">—</span>') + '</td>' +
        '</tr>';
    }).join('') : '<tr><td colspan="10" class="muted">Sin resultados.</td></tr>';

    var srows = state.sessions.filter(function (s) {
      if (state.dUser && s.user_email !== state.dUser) return false;
      if (state.dApproval && s.approval !== state.dApproval) return false;
      return true;
    });
    $('d-sessions').querySelector('tbody').innerHTML = srows.length ? srows.slice(0, 300).map(function (s) {
      var reasons = (s.flag_reasons || []).map(function (r) { return r.title || r.key; }).join(', ');
      return '<tr>' +
        '<td class="mono">' + esc(s.user_email) + '</td>' +
        '<td>' + esc(dt(s.recorded_at)) + '</td>' +
        '<td><b>' + esc(s.task_name || '—') + '</b></td>' +
        '<td class="num">' + nf(s.duration_minutes) + '</td>' +
        '<td class="num">' + esc(s.file_count == null ? '—' : s.file_count) + '</td>' +
        '<td>' + statusPill(s.approval) + '</td>' +
        '<td>' + (reasons ? esc(reasons) : '<span class="muted">—</span>') + '</td>' +
        '</tr>';
    }).join('') : '<tr><td colspan="7" class="muted">Sin resultados.</td></tr>';
  }

  function exportDashboardCsv() {
    var q = state.dq.toLowerCase();
    var rows = state.videos.filter(function (v) {
      if (state.dApproval && v.approval !== state.dApproval) return false;
      if (state.dUser && v.user_email !== state.dUser) return false;
      if (!q) return true;
      return Object.keys(v).some(function (k) {
        var val = v[k];
        return val != null && String(val).toLowerCase().indexOf(q) !== -1;
      });
    });
    downloadCsv(
      'minute-qa-videos.csv',
      ['correo', 'fecha', 'tarea', 'categoria', 'minutos', 'revisado', 'estado', 'veredicto', 'motivo', 'calidad', 'archivo', 'session_id', 'upload_id'],
      rows.map(function (v) {
        return [v.user_email, v.recorded_at, v.task_name, v.task_category, v.duration_minutes,
          v.flagged ? 'si' : 'no', v.approval, v.review_verdict, v.rejection_reason,
          v.quality_overall, v.file_name, v.session_id, v.upload_id];
      })
    );
  }

  // ------------------------------------------------------------------ wire
  function wire() {
    Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) {
      b.onclick = function () { showTab(b.getAttribute('data-tab')); };
    });
    $('c-go').onclick = runQuery;
    $('c-clear').onclick = function () {
      $('c-email').value = ''; $('c-pass').value = ''; $('c-label').value = '';
      $('c-result').hidden = true; $('c-error').hidden = true; $('c-status').textContent = '';
    };
    $('c-email').onkeydown = function (e) { if (e.key === 'Enter') $('c-pass').focus(); };
    $('c-pass').onkeydown = function (e) { if (e.key === 'Enter') runQuery(); };
    $('c-q').oninput = function () { state.q = $('c-q').value; renderAccount(); };
    $('c-filter').onchange = function () { state.filter = $('c-filter').value; renderAccount(); };
    $('c-csv').onclick = function () {
      downloadCsv(
        'minute-qa-cuenta.csv',
        ['correo', 'fecha', 'tarea', 'minutos', 'estado', 'motivo', 'calidad', 'archivo', 'session_id'],
        state.accountVideos.map(function (v) {
          return [v.user_email, v.recorded_at, v.task_name, v.duration_minutes, v.approval,
            v.rejection_reason, v.quality_overall, v.file_name, v.session_id];
        })
      );
    };
    $('l-reload').onclick = loadAccounts;
    $('m-save').onclick = function () { saveList(); };
    $('m-run').onclick = startRun;
    $('m-stop').onclick = function () { pollRun(); };
    $('d-reload').onclick = loadDashboard;
    $('d-q').oninput = function () { state.dq = $('d-q').value; renderDashboard(); };
    $('d-approval').onchange = function () { state.dApproval = $('d-approval').value; renderDashboard(); };
    $('d-user').onchange = function () { state.dUser = $('d-user').value; renderDashboard(); };
    $('d-csv').onclick = exportDashboardCsv;
  }

  // ------------------------------------------------------------------ boot
  wire();
  showTab('cuenta');
  request('GET', '/capabilities').then(function (r) {
    if (!r.ok) return;
    state.caps = r.data || state.caps;
    var hint = $('m-hint');
    if (hint && !state.caps.bulk) {
      hint.hidden = false;
      hint.innerHTML = '<b>Nota.</b> Esta instancia corre en la nube: la lista se guarda en ' +
        'Supabase, pero la carga completa se ejecuta desde tu PC ' +
        '(<span class="mono">npm run qa:scrape -- --from=supabase</span>), porque una invocacion ' +
        'del servidor web tiene limite de tiempo. La consulta de una cuenta suelta si funciona aqui.';
    }
  }).catch(function () { /* sin capabilities se siguen los valores por defecto */ });
  request('GET', '/stats').then(function (r) {
    if (r.ok) {
      $('stamp').className = 'pill ok';
      $('stamp').textContent = 'API lista · ' + (r.data.videos || 0) + ' videos en Supabase';
    } else if (r.status === 401) {
      // El backend esta ahi, pero pide el token de operador.
      $('stamp').className = 'pill warn';
      $('stamp').textContent = 'pide token';
      var box = $('c-error');
      box.hidden = false;
      box.innerHTML = '<b>Falta el token del operador.</b> La API pide un token para poder usarse. ' +
        'El navegador te lo va a pedir arriba; si no aparece, recarga la pagina.<br><br>' +
        'El token esta en <span class="mono">scripts/firebaseai/qa/.qa-token</span> en el equipo ' +
        'donde corre el portal (se genera con ' +
        '<span class="mono">node scripts/firebaseai/qa/set-secrets.cjs</span>).';
      $('c-go').disabled = true;
    } else {
      offline();
    }
  }).catch(function () {
    offline();
  });

  /** Sin backend la pagina es solo la maqueta: lo dice, no falla en silencio. */
  function offline() {
    $('stamp').className = 'pill bad';
    $('stamp').textContent = 'sin servidor';
    var box = $('c-error');
    box.innerHTML = '<b>El portal necesita su backend.</b> Esta pagina es la interfaz; los datos ' +
      'llegan del servidor que corre el scrape (el local o el de la nube).<br><br>' +
      'En tu equipo: <span class="mono">npm run qa:portal</span> y abre ' +
      '<span class="mono">http://127.0.0.1:5178/qa/</span>.';
    box.hidden = false;
    $('c-go').disabled = true;
  }
})();
