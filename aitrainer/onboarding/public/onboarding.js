(() => {
  'use strict';

  const base = document.body.dataset.base || '';
  const $ = (id) => document.getElementById(id);

  const views = {
    form: $('view-form'),
    code: $('view-code'),
    done: $('view-done'),
  };

  const els = {
    formStart: $('form-start'),
    formCode: $('form-code'),
    name: $('name'),
    email: $('email'),
    accept: $('accept'),
    code: $('code'),
    btnStart: $('btn-start'),
    btnVerify: $('btn-verify'),
    btnBack: $('btn-back'),
    errorForm: $('error-form'),
    errorCode: $('error-code'),
    emailShown: $('email-shown'),
    doneEmail: $('done-email'),
    year: $('year'),
  };

  let session = null; // { sessionId, email } kept only in memory

  if (els.year) els.year.textContent = String(new Date().getFullYear());

  function show(name) {
    for (const key of Object.keys(views)) views[key].hidden = key !== name;
    const card = views[name];
    if (card) card.scrollIntoView({ block: 'nearest' });
  }

  function setError(el, message) {
    if (el) {
      el.hidden = !message;
      el.textContent = message || '';
    }
  }

  function setBusy(button, busy, busyText, normalText) {
    if (!button) return;
    button.disabled = busy;
    button.textContent = busy ? busyText : normalText;
  }

  async function postJson(path, payload) {
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }
    if (!res.ok || !data || data.ok === false) {
      const err = new Error((data && data.message) || 'Ocurrió un error. Intenta de nuevo.');
      err.code = data && data.code;
      throw err;
    }
    return data;
  }

  function normalizeEmail(value) {
    return String(value || '').trim().toLowerCase();
  }

  els.formStart.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError(els.errorForm, '');

    const email = normalizeEmail(els.email.value);
    const name = els.name.value.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setError(els.errorForm, 'Escribe un correo electrónico válido.');
      els.email.focus();
      return;
    }
    if (!els.accept.checked) {
      setError(els.errorForm, 'Debes aceptar los términos para continuar.');
      return;
    }

    setBusy(els.btnStart, true, 'Enviando…', 'Continuar');
    try {
      const data = await postJson('/api/start', { email, name });
      session = { sessionId: data.sessionId, email };
      els.emailShown.textContent = email;
      els.code.value = '';
      show('code');
      setError(els.errorCode, '');
      els.code.focus();
    } catch (err) {
      setError(els.errorForm, err.message);
    } finally {
      setBusy(els.btnStart, false, 'Enviando…', 'Continuar');
    }
  });

  els.formCode.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError(els.errorCode, '');

    if (!session) {
      setError(els.errorCode, 'La sesión expiró. Vuelve a empezar.');
      show('form');
      return;
    }

    const code = els.code.value.replace(/\D/g, '');
    if (!/^\d{6}$/.test(code)) {
      setError(els.errorCode, 'El código debe tener 6 dígitos.');
      els.code.focus();
      return;
    }

    setBusy(els.btnVerify, true, 'Verificando…', 'Verificar código');
    try {
      const data = await postJson('/api/verify', { sessionId: session.sessionId, code });
      els.doneEmail.textContent = data.email || session.email;
      session = null;
      show('done');
    } catch (err) {
      if (err.code === 'session_expired') {
        session = null;
        setError(els.errorCode, err.message);
        setTimeout(() => show('form'), 1200);
      } else {
        setError(els.errorCode, err.message);
      }
    } finally {
      setBusy(els.btnVerify, false, 'Verificando…', 'Verificar código');
    }
  });

  els.btnBack.addEventListener('click', () => {
    session = null;
    setError(els.errorCode, '');
    els.code.value = '';
    show('form');
    els.email.focus();
  });

  els.code.addEventListener('input', () => {
    els.code.value = els.code.value.replace(/\D/g, '').slice(0, 6);
  });
})();
