/* Portal QA de Minute — Formulario publico (sin token de operador). */
(function () {
  'use strict';

  var API = '/qa-form/api';

  var currentPass = '';

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  function showView(id) {
    var viewId = id.indexOf('view-') === 0 ? id : 'view-' + id;
    var views = document.querySelectorAll('#views > .view');
    views.forEach(function (v) { v.hidden = v.id !== viewId; });
  }

  function showError(el, msg) {
    el.innerHTML = '<b>Error.</b> ' + esc(msg);
    el.hidden = false;
  }
  function hideError(el) { el.hidden = true; }

  function request(method, url, body) {
    var opts = { method: method, headers: { 'Content-Type': 'application/json' } };
    if (body !== undefined) opts.body = JSON.stringify(body);
    return fetch(API + url, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        return { status: r.status, ok: r.ok, data: j };
      });
    });
  }

  function runQuery() {
    var email = $('f-email').value.trim();
    var pass = $('f-pass').value;
    currentPass = pass;
    if (!email || !pass) {
      showError($('form-error'), 'Escribe el correo y la clave de Minute.');
      return;
    }
    hideError($('form-error'));
    $('f-go').disabled = true;
    $('f-status').innerHTML = '<span class="spin"></span> consultando…';

    request('POST', '/session', { email: email, password: pass })
      .then(function (r) {
        $('f-go').disabled = false;
        $('f-status').textContent = '';
        if (!r.ok) {
          showError($('form-error'), r.data.error || 'Credenciales invalidas o la consulta fallo.');
          return;
        }
        var count = r.data.rejectedCount || 0;
        $('r-count').textContent = count;
        $('r-message').textContent = count === 1
          ? 'Tienes 1 video rechazado en los ultimos 30 dias.'
          : 'Tienes ' + count + ' videos rechazados en los ultimos 30 dias.';
        $('r-ok').hidden = true;
        $('r-status').textContent = '';
        showView('result');
      })
      .catch(function (e) {
        $('f-go').disabled = false;
        $('f-status').textContent = '';
        showError($('form-error'), e.message);
      });
  }

  function solicitarRevision() {
    var email = $('f-email').value.trim();
    var count = Number($('r-count').textContent || 0);
    if (!email) {
      showError($('form-error'), 'No hay una cuenta activa. Consulta primero.');
      return;
    }
    $('r-solicitar').disabled = true;
    $('r-status').textContent = 'registrando…';

    request('POST', '/solicitud', { email: email, rejected_count: count, password: currentPass })
      .then(function (r) {
        $('r-solicitar').disabled = false;
        $('r-status').textContent = '';
        if (!r.ok) {
          showError($('form-error'), r.data.error || 'No se pudo registrar la solicitud.');
          return;
        }
        $('r-ok').hidden = false;
      })
      .catch(function (e) {
        $('r-solicitar').disabled = false;
        $('r-status').textContent = '';
        showError($('form-error'), e.message);
      });
  }

  function wire() {
    $('f-go').onclick = runQuery;
    $('f-email').onkeydown = function (e) { if (e.key === 'Enter') $('f-pass').focus(); };
    $('f-pass').onkeydown = function (e) { if (e.key === 'Enter') runQuery(); };
    $('r-solicitar').onclick = solicitarRevision;
  }

  wire();
  showView('form');
})();
