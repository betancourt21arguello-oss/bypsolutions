/* Portal QA de Minute — admin (gestion de tokens). */
(function () {
  'use strict';

  var API = '/qa/api';
  var TOKEN = sessionStorage.getItem('qa_token') || '';

  var state = {
    admin: false,
    tokens: [],
  };

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var dt = function (s) {
    if (!s) return '—';
    var d = new Date(s);
    if (isNaN(d.getTime())) return esc(s);
    return d.toLocaleString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  function request(method, url, body) {
    var opts = { method: method, headers: { 'Content-Type': 'application/json' } };
    if (TOKEN) opts.headers['x-qa-token'] = TOKEN;
    if (body !== undefined) opts.body = JSON.stringify(body);
    return fetch(API + url, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) showTokenForm(j.error || 'token invalido o ausente');
        return { status: r.status, ok: r.ok, data: j, headers: r.headers };
      });
    });
  }

  function showTokenForm(msg) {
    var panel = $('qa-auth');
    if (!panel) return;
    panel.hidden = false;
    $('qa-auth-status').textContent = TOKEN ? 'El token guardado no es válido. Revísalo o reemplázalo.' : (msg || 'Se requiere un token de administrador.');
    $('qa-token').value = TOKEN;
  }

  function saveToken() {
    var token = $('qa-token').value.trim();
    if (!token) {
      $('qa-auth-status').textContent = 'Ingresa el token de administrador.';
      return;
    }
    TOKEN = token;
    sessionStorage.setItem('qa_token', TOKEN);
    window.location.reload();
  }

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

  function renderTokens() {
    var box = $('tokens-list');
    if (!state.admin) {
      box.innerHTML = '<div class="alert err">Se requiere un token de administrador para gestionar tokens.</div>';
      return;
    }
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
        deleteToken(id).then(function () { renderTokens(); }).catch(function (e) { showError(e.message); });
      };
    });
  }

  function showError(msg) {
    var el = $('t-error');
    el.innerHTML = '<b>Error.</b> ' + esc(msg);
    el.hidden = false;
  }

  function wire() {
    $('qa-token-submit').onclick = saveToken;
    $('qa-token').onkeydown = function (e) { if (e.key === 'Enter') saveToken(); };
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
        renderTokens();
      }).catch(function (e) {
        $('t-go').disabled = false;
        $('t-status').textContent = '';
        $('t-error').hidden = false;
        $('t-error').innerHTML = '<b>Error.</b> ' + esc(e.message);
      });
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
    if (state.admin) {
      return loadTokens().then(function () { renderTokens(); });
    }
    renderTokens();
    return Promise.resolve();
  }).then(function () {
    return request('GET', '/stats');
  }).then(function (r) {
    if (r.ok) {
      $('qa-auth').hidden = true;
      $('stamp').className = 'pill ok';
      $('stamp').textContent = 'API lista';
    } else if (r.status === 401) {
      $('stamp').className = 'pill warn';
      $('stamp').textContent = 'pide token';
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
    var box = $('t-error');
    box.innerHTML = '<b>El portal necesita su backend.</b>';
    box.hidden = false;
  }
})();
