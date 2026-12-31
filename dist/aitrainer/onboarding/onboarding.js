(() => {
  'use strict';

  const base = document.body.dataset.base || '';
  const $ = (id) => document.getElementById(id);

  const views = {
    step1: $('view-step1'),
    step2: $('view-step2'),
    step34: $('view-step34'),
  };

  const els = {
    formPre: $('form-pre-registro'),
    nombre: $('nombre'),
    email: $('email'),
    ciudad: $('ciudad'),
    pais: $('pais'),
    telefono: $('telefono'),
    acepta: $('acepta'),
    btnStep1: $('btn-step1'),
    btnBackStep1: $('btn-back-step1'),
    btnStep2: $('btn-step2'),
    errorStep1: $('error-step1'),
    errorLink: $('error-link'),
    errorConfirm: $('error-confirm'),
    checkEmail: $('check-email'),
    inviteEmail: $('invite-email'),
    inviteLink: $('invite-link'),
    btnConfirm: $('btn-confirm'),
    confirmDone: $('confirm-done'),
    confirmHint: $('confirm-hint'),
    year: $('year'),
  };

  const state = {
    inviteUrl: '',
    preRegistro: null,
    confirmado: false,
  };

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PHONE_RE = /^[+\d][\d\s().-]{5,24}$/;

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

  function clean(value, max) {
    return String(value || '').trim().slice(0, max);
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
      err.errors = data && data.errors;
      throw err;
    }
    return data;
  }

  function applyInviteLink() {
    let validUrl = '';
    try {
      if (state.inviteUrl) {
        const parsed = new URL(state.inviteUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') validUrl = parsed.href;
      }
    } catch (_) {
      validUrl = '';
    }

    if (validUrl) {
      els.inviteLink.href = validUrl;
      els.inviteLink.removeAttribute('aria-disabled');
      setError(els.errorLink, '');
    } else {
      els.inviteLink.removeAttribute('href');
      els.inviteLink.setAttribute('aria-disabled', 'true');
      setError(
        els.errorLink,
        'El enlace de vinculación aún no está disponible. Contacta al equipo de ByP Solutions BPO.'
      );
    }
  }

  async function loadConfig() {
    try {
      const res = await fetch(`${base}/api/config`, {
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
      const data = await res.json();
      if (res.ok && data && data.ok && typeof data.inviteUrl === 'string') {
        state.inviteUrl = data.inviteUrl;
      }
    } catch (_) {
      state.inviteUrl = '';
    }
    applyInviteLink();
  }

  els.inviteLink.addEventListener('click', (event) => {
    if (els.inviteLink.getAttribute('aria-disabled') === 'true') {
      event.preventDefault();
      setError(
        els.errorLink,
        'El enlace de vinculación aún no está disponible. Contacta al equipo de ByP Solutions BPO.'
      );
    }
  });

  els.formPre.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError(els.errorStep1, '');

    const nombre = clean(els.nombre.value, 120);
    const email = clean(els.email.value, 254).toLowerCase();
    const ciudad = clean(els.ciudad.value, 100);
    const pais = clean(els.pais.value, 80);
    const telefono = clean(els.telefono.value, 40);
    const acepta = els.acepta.checked === true;

    if (nombre.length < 2) return setError(els.errorStep1, 'Escribe tu nombre completo.');
    if (!EMAIL_RE.test(email)) return setError(els.errorStep1, 'Escribe un correo electrónico válido.');
    if (ciudad.length < 2) return setError(els.errorStep1, 'Escribe tu ciudad.');
    if (pais.length < 2) return setError(els.errorStep1, 'Escribe tu país.');
    if (!PHONE_RE.test(telefono)) return setError(els.errorStep1, 'Escribe un teléfono de contacto válido.');
    if (!acepta) {
      return setError(els.errorStep1, 'Debes confirmar que eres mayor de 18 años y participas voluntariamente.');
    }

    setBusy(els.btnStep1, true, 'Guardando…', 'Continuar');
    try {
      const data = await postJson('/api/pre-registro', {
        nombre,
        email,
        ciudad,
        pais,
        telefono,
        acepta_condiciones: acepta,
      });
      state.preRegistro = data.registro || { id: '', email };
      state.confirmado = false;

      els.checkEmail.textContent = email;
      els.inviteEmail.textContent = email;
      els.confirmDone.hidden = true;
      els.confirmHint.hidden = false;
      els.btnConfirm.disabled = false;
      setError(els.errorConfirm, '');
      setError(els.errorLink, '');

      show('step2');
      applyInviteLink();
    } catch (err) {
      setError(els.errorStep1, err.message);
    } finally {
      setBusy(els.btnStep1, false, 'Guardando…', 'Continuar');
    }
  });

  els.btnBackStep1.addEventListener('click', () => {
    setError(els.errorStep1, '');
    show('step1');
  });

  els.btnStep2.addEventListener('click', () => {
    applyInviteLink();
    show('step34');
  });

  els.btnConfirm.addEventListener('click', async () => {
    setError(els.errorConfirm, '');
    if (!state.preRegistro) {
      setError(els.errorConfirm, 'No encontramos tu pre-registro. Vuelve al paso 1.');
      return;
    }
    if (state.confirmado) return;

    setBusy(els.btnConfirm, true, 'Actualizando…', 'Ya completé mi registro y acepté los términos');
    try {
      const data = await postJson('/api/confirmacion', {
        registroId: state.preRegistro.id,
        email: state.preRegistro.email,
      });
      state.confirmado = true;
      const record = data.registro || {};
      const stamp = record.actualizadoEn ? new Date(record.actualizadoEn) : new Date();
      const stampText = Number.isNaN(stamp.getTime())
        ? ''
        : ` el ${stamp.toLocaleString('es-VE', { hour12: false })}`;
      const message = els.confirmDone.querySelector('p');
      if (message) {
        message.textContent = `Tu vinculación quedó marcada como pendiente${stampText}. El equipo de ByP Solutions BPO validará tu registro antes de activar tu cuenta.`;
      }
      els.confirmDone.hidden = false;
      els.confirmHint.hidden = true;
    } catch (err) {
      setError(els.errorConfirm, err.message);
    } finally {
      els.btnConfirm.disabled = state.confirmado;
      els.btnConfirm.textContent = 'Ya completé mi registro y acepté los términos';
    }
  });

  loadConfig();
})();
