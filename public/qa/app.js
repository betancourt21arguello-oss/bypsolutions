/* Portal QA de Minute — cliente del backend (local o Pages Function).
 * Todo lo que se muestra viene de la API real de Minute o de Supabase. */
(function () {
  'use strict';

  /* La API vive junto a la pagina (api/ relativo), asi el mismo build sirve
   * en http://127.0.0.1:5178/qa/ y en https://<dominio>/qa/. */
  var API = new URL('api', window.location.href.replace(/[^/]*$/, '')).pathname.replace(/\/$/, '');
  var TOKEN = sessionStorage.getItem('qa_token') || '';

  var state = {
    accountVideos: [],
    accountSessions: [],
    q: '',
    filter: '',
    admin: false,
    tokens: [],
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
    return '<span class="pill ok">aprobado</span>';
  };

  function request(method, url, body) {
    var opts = { method: method, headers: { 'Content-Type': 'application/json' } };
    if (TOKEN) opts.headers['x-qa-token'] = TOKEN;
    if (body !== undefined) opts.body = JSON.stringify(body);
    return fetch(API + url, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) askToken(j.error || 'token invalido o ausente');
        return { status: r.status, ok: r.ok, data: j, headers: r.headers };
      });
    });
  }

  /** Pide el token del operador (lo exige la API cuando esta expuesta). */
  function askToken(msg) {
    if (window.__qaTokenAsked) return;
    window.__qaTokenAsked = true;
    var t = window.prompt(
      'La API pide un token de operador.\n\n' + (msg || '') + '\n\nToken:',
      TOKEN
    );
    if (t) {
      TOKEN = t.trim();
      sessionStorage.setItem('qa_token', TOKEN);
      window.location.reload();
    } else {
      window.__qaTokenAsked = false;
    }
  }

  // ------ gestion de tokens (admin) ---------------------------------------
  function maskToken(t) {
    if (!t) return '';
    var len = t.length;
    if (len <= 8) return '****';
    return t.slice(0, 4) + '…' + t.slice(-4);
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

  function loadTokens() {
    if (!state.admin) return Promise.resolve();
    return request('GET', '/tokens').then(function (r) {
      if (r.ok) state.tokens = r.data.tokens || [];
    }).catch(function () { state.tokens = []; });
  }

  function createToken(name, token, isAdmin) {
    return request('POST', '/tokens', { name: name, token: token, is_admin: !!isAdmin }).then(function (r) {
      if (r.ok) { loadTokens(); return r.data; }
      throw new Error(r.data.error || 'no se pudo crear el token');
    });
  }

  function deleteToken(id) {
    return request('DELETE', '/tokens/' + id).then(function (r) {
      if (r.ok) { loadTokens(); }
      else throw new Error(r.data.error || 'no se pudo eliminar el token');
    });
  }

  function showView(id) {
    var views = document.querySelectorAll('#views > .view');
    views.forEach(function (v) { v.hidden = v.id !== id; });
    document.querySelectorAll('nav.tabs button').forEach(function (b) {
      b.classList.toggle('active', b.id === 'tab-' + id);
    });
  }

  function renderTokens() {
    var box = $('tokens-list');
    if (!state.admin) { box.hidden = true; return; }
    box.hidden = false;
    var toks = state.tokens || [];
    if (!toks.length) {
      box.innerHTML = '<div class="loading">Sin tokens creados.</div>';
      return;
    }
    box.innerHTML = '<table><thead><tr><th>Nombre</th><th>Token</th><th>Admin</th><th>Activo</th><th>Usos</th><th>Ultimo uso</th><th>IP</th><th></th></tr></thead><tbody>' +
      toks.map(function (t) {
        var last = t.last_used_at ? dt(t.last_used_at) : '—';
        return '<tr>' +
          '<td>' + esc(t.name || '(sin nombre)') + '</td>' +
          '<td class="mono">' + esc(maskToken(t.token)) + '</td>' +
          '<td>' + (t.is_admin ? '<span class="pill info">si</span>' : '<span class="muted">no</span>') + '</td>' +
          '<td>' + (t.active ? '<span class="pill ok">si</span>' : '<span class="pill bad">no</span>') + '</td>' +
          '<td class="num">' + esc(t.use_count || 0) + '</td>' +
          '<td class="mono">' + esc(last) + '</td>' +
          '<td class="mono">' + esc(t.last_used_ip || '—') + '</td>' +
          '<td><button class="btn sm btn-delete" data-id="' + esc(t.id) + '" title="Eliminar token">eliminar</button></td>' +
          '</tr>';
      }).join('') +
      '</tbody></table>';
    box.querySelectorAll('.btn-delete').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-id');
        if (!confirm('¿Eliminar este token?')) return;
        deleteToken(id).catch(function (e) { showError(e.message); });
      };
    });
  }

  function showError(msg) {
    var el = $('c-error');
    el.innerHTML = '<b>Error.</b> ' + esc(msg);
    el.hidden = false;
  }

  // --------------------------------------------------------------- consulta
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

    request('POST', '/session', { email: email, password: pass, label: label || null })
      .then(function (r) {
        $('c-go').disabled = false;
        if (!r.ok) {
          $('c-status').textContent = '';
          showError(r.data.error || 'La consulta fallo.');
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

  // ------------------------------------------------------------------ wire
  function wire() {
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

    // ------ tabs ------
    $('tab-cuenta').onclick = function () { showView('cuenta'); };
    $('tab-tokens').onclick = function () { showView('tokens'); };

    // ------ crear token ------
    $('t-go').onclick = function () {
      var name = $('t-name').value.trim();
      var token = $('t-token').value.trim() || null;
      var isAdmin = $('t-admin').checked;
      if (!token) {
        token = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2) +
          Math.random().toString(36).slice(2);
      }
      $('t-go').disabled = true;
      $('t-status').textContent = 'creando…';
      $('t-error').hidden = true;
      $('t-ok').hidden = true;
      createToken(name, token, isAdmin).then(function (data) {
        $('t-go').disabled = false;
        $('t-status').textContent = '';
        $('t-ok').hidden = false;
        $('t-ok').innerHTML = 'Token creado: <span class="mono">' + esc(maskToken(data.token)) + '</span> ' +
          '(guarda este valor, no se mostrara de nuevo).';
        $('t-name').value = ''; $('t-token').value = ''; $('t-admin').checked = false;
      }).catch(function (e) {
        $('t-go').disabled = false;
        $('t-status').textContent = '';
        $('t-error').hidden = false;
        $('t-error').innerHTML = '<b>Error.</b> ' + esc(e.message);
      });
    };
  }

  /**
   * Autolimpieza de service workers.
   *
   * En los despliegues viejos el SW del portal-app se publicaba en la raiz
   * (/sw.js) y quedaba con scope "/", o sea, interceptaba el dominio entero:
   * rompia esta pagina ("The FetchEvent for .../qa/ resulted in a network
   * error") y en sus navegaciones servia el portal-app cacheado en vez del
   * portal QA. Cualquier SW con scope "/" se desregistra aqui.
   */
  function cleanupServiceWorkers() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistrations().then(function (regs) {
      regs.forEach(function (r) {
        if (r.scope === window.location.origin + '/') r.unregister();
      });
    }).catch(function () { /* sin permiso: se ignora */ });
  }

  // ------------------------------------------------------------------ boot
  wire();
  cleanupServiceWorkers();
  loadCapabilities().then(function () {
    if (state.admin) {
      $('tab-tokens').hidden = false;
      return loadTokens().then(function () { renderTokens(); });
    }
    $('tab-cuenta').classList.add('active');
    showView('cuenta');
    return Promise.resolve();
  }).then(function () {
    return request('GET', '/stats');
  }).then(function (r) {
    if (r.ok) {
      $('stamp').className = 'pill ok';
      $('stamp').textContent = 'API lista';
      if (r.headers) {
        var rc = r.headers.get('X-Requests-Total');
        if (rc) window.__qaRequestCount = rc;
      }
    } else if (r.status === 401) {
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
