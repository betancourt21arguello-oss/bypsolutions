/* Portal QA de Minute — cliente del backend (local o Pages Function).
 * Vista de consulta de cuenta. La gestion de tokens vive en /qa/admin/. */
(function () {
  'use strict';

  var API = new URL('api', window.location.href.replace(/[^/]*$/, '')).pathname.replace(/\/$/, '');
  // Normalizar: el portal de cuenta siempre consume la API en /qa/api.
  if (API.indexOf('/qa/admin') !== -1) API = API.replace('/qa/admin', '/qa');
  var TOKEN = sessionStorage.getItem('qa_token') || '';

  var state = {
    accountVideos: [],
    accountSessions: [],
    q: '',
    filter: '',
    admin: false,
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
  var statusPill = function (approval) {
    if (approval === 'rejected') return '<span class="pill bad">rechazado</span>';
    if (approval === 'approved') return '<span class="pill ok">aprobado</span>';
    return '<span class="pill warn">pendiente</span>';
  };

  function request(method, url, body) {
    var opts = { method: method, headers: { 'Content-Type': 'application/json' } };
    if (TOKEN) opts.headers['x-qa-token'] = TOKEN;
    if (body !== undefined) opts.body = JSON.stringify(body);
    return fetch(API + url, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        // 401 del portal = token de operador. 401/422 de /session = credenciales
        // de Minute invalidas: eso se muestra como error, no como token faltante.
        if (r.status === 401 && j.code !== 'login_failed') showTokenForm(j.error || 'token invalido o ausente');
        return { status: r.status, ok: r.ok, data: j, headers: r.headers };
      });
    });
  }

  function showTokenForm(msg) {
    var panel = $('qa-auth');
    if (!panel) return;
    panel.hidden = false;
    $('qa-auth-status').textContent = TOKEN ? 'El token guardado no es válido. Revísalo o reemplázalo.' : (msg || 'Se requiere un token de operador.');
    $('qa-token').value = TOKEN;
    $('c-error').hidden = true;
    $('c-go').disabled = true;
  }

  function saveToken() {
    var token = $('qa-token').value.trim();
    if (!token) {
      $('qa-auth-status').textContent = 'Ingresa el token de operador.';
      return;
    }
    TOKEN = token;
    sessionStorage.setItem('qa_token', TOKEN);
    window.location.reload();
  }

  function loadCapabilities() {
    return request('GET', '/capabilities').then(function (r) {
      if (r.ok && r.data) {
        state.admin = !!r.data.admin;
        return r.data;
      }
      state.admin = false;
      return null;
    }).catch(function () { state.admin = false; });
  }

  function showView(id) {
    var viewId = id.indexOf('view-') === 0 ? id : 'view-' + id;
    var views = document.querySelectorAll('#views > .view');
    views.forEach(function (v) { v.hidden = v.id !== viewId; });
  }

  function showError(msg) {
    var el = $('c-error');
    el.innerHTML = '<b>Error.</b> ' + esc(msg);
    el.hidden = false;
  }

  function runQuery() {
    var email = $('c-email').value.trim();
    var pass = $('c-pass').value;
    var label = $('c-label').value.trim();
    if (!email || !pass) {
      showError('Escribe el correo y la clave de la cuenta.');
      return;
    }
    $('c-go').disabled = true;
    $('c-status').innerHTML = '<span class="spin"></span> consultando…';
    $('c-error').hidden = true;
    $('c-warning').hidden = true;

    request('POST', '/session', { email: email, password: pass, label: label || null })
      .then(function (r) {
        $('c-go').disabled = false;
        if (!r.ok) {
          $('c-status').textContent = '';
          if (r.status === 401 && r.data.code !== 'login_failed') {
            $('c-go').disabled = true;
            return;
          }
          showError(r.data.error || 'La consulta fallo. Revisa el correo y la clave de Minute.');
          return;
        }
        var warnings = Array.isArray(r.data.warnings) ? r.data.warnings.filter(Boolean) : [];
        $('c-status').textContent = 'Listo: ' + (r.data.videos || []).length + ' videos.';
        if (warnings.length) {
          $('c-warning').innerHTML = '<b>Consulta parcial.</b> ' + warnings.map(esc).join('<br>');
          $('c-warning').hidden = false;
        }
        state.accountVideos = r.data.videos || [];
        state.accountSessions = r.data.sessions || [];
        renderAccount();
      })
      .catch(function (e) {
        $('c-go').disabled = false;
        $('c-status').textContent = '';
        showError(e.message);
      });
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
    var colspan = state.admin ? 9 : 8;
    tb.innerHTML = rows.length ? rows.map(function (v) {
      var videoCell = state.admin
        ? '<td>' + (v.preview_url ? '<a class="btn sm" href="' + esc(v.preview_url) + '" target="_blank" rel="noopener">abrir</a>' : '<span class="muted">—</span>') + '</td>'
        : '';
      return '<tr>' +
        '<td>' + esc(dt(v.recorded_at)) + '</td>' +
        '<td><b>' + esc(v.task_name || '(sin tarea)') + '</b></td>' +
        '<td class="num">' + nf(v.duration_minutes) + '</td>' +
        '<td>' + statusPill(v.approval) + '</td>' +
        '<td>' + (v.rejection_reason ? esc(v.rejection_reason) : '<span class="muted">—</span>') + '</td>' +
        '<td>' + (v.quality_overall ? esc(v.quality_overall) : '<span class="muted">—</span>') + '</td>' +
        '<td class="mono">' + esc(v.file_name || '—') + '</td>' +
        videoCell +
        '<td class="mono">' + esc(v.session_id || '') + '</td>' +
        '</tr>';
    }).join('') : '<tr><td colspan="' + colspan + '" class="muted">Sin resultados.</td></tr>';

    // Ocultar columna Video para no-admin.
    var ths = document.querySelectorAll('.col-video');
    ths.forEach(function (th) { th.style.display = state.admin ? '' : 'none'; });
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

  function wire() {
    $('qa-token-submit').onclick = saveToken;
    $('qa-token').onkeydown = function (e) { if (e.key === 'Enter') saveToken(); };
    $('c-go').onclick = runQuery;
    $('c-clear').onclick = function () {
      $('c-email').value = ''; $('c-pass').value = ''; $('c-label').value = '';
      $('c-result').hidden = true; $('c-error').hidden = true; $('c-warning').hidden = true; $('c-status').textContent = '';
    };
    $('c-email').onkeydown = function (e) { if (e.key === 'Enter') $('c-pass').focus(); };
    $('c-pass').onkeydown = function (e) { if (e.key === 'Enter') runQuery(); };
    $('c-q').oninput = function () { state.q = $('c-q').value; renderAccount(); };
    $('c-filter').onchange = function () { state.filter = $('c-filter').value; renderAccount(); };
    $('c-csv').onclick = function () {
      var headers = state.admin
        ? ['correo', 'fecha', 'tarea', 'minutos', 'estado', 'motivo', 'calidad', 'archivo', 'session_id']
        : ['correo', 'fecha', 'tarea', 'minutos', 'estado', 'motivo', 'calidad', 'archivo', 'session_id'];
      downloadCsv(
        'minute-qa-cuenta.csv',
        headers,
        state.accountVideos.map(function (v) {
          return [v.user_email, v.recorded_at, v.task_name, v.duration_minutes, v.approval,
            v.rejection_reason, v.quality_overall, v.file_name, v.session_id];
        })
      );
    };
  }

  function cleanupServiceWorkers() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistrations().then(function (regs) {
      regs.forEach(function (r) {
        if (r.scope === window.location.origin + '/') r.unregister();
      });
    }).catch(function () { /* sin permiso: se ignora */ });
  }

  wire();
  cleanupServiceWorkers();
  loadCapabilities().then(function () {
    showView('cuenta');
    return request('GET', '/stats');
  }).then(function (r) {
    if (r.ok) {
      $('qa-auth').hidden = true;
      $('c-go').disabled = false;
      $('stamp').className = 'pill ok';
      $('stamp').textContent = 'API lista';
      if (r.headers) {
        var rc = r.headers.get('X-Requests-Total');
        if (rc) window.__qaRequestCount = rc;
      }
    } else if (r.status === 401) {
      $('stamp').className = 'pill warn';
      $('stamp').textContent = 'pide token';
      $('c-status').textContent = '';
      $('c-go').disabled = true;
      showTokenForm(r.data.error || 'Se requiere un token de operador.');
    } else {
      offline();
    }
  }).catch(function () {
    offline();
  });

  function offline() {
    $('qa-auth').hidden = true;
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
