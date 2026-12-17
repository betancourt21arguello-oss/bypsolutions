(() => {
  'use strict';

  const base = document.body.dataset.base || '';
  const $ = (id) => document.getElementById(id);

  const views = {
    form: $('view-form'),
    code: $('view-code'),
    location: $('view-location'),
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
    btnLocation: $('btn-location'),
    btnLocationFallback: $('btn-location-fallback'),
    btnClose: $('btn-close'),
    errorForm: $('error-form'),
    errorCode: $('error-code'),
    errorLocation: $('error-location'),
    emailShown: $('email-shown'),
    locationEmail: $('location-email'),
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

  function handleSessionExpired(err, errorEl) {
    if (err && err.code === 'session_expired') {
      session = null;
      setError(errorEl, err.message);
      setTimeout(() => show('form'), 1300);
      return true;
    }
    return false;
  }

  function finishSuccess(email) {
    els.doneEmail.textContent = email || (session && session.email) || '';
    session = null;
    show('done');
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage({ type: 'byp-onboarding-complete', email }, '*');
      }
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'byp-onboarding-complete', email }, '*');
      }
    } catch (_) {
      /* ignore */
    }
    // Close the popup automatically when opened with window.open().
    if (window.opener) {
      setTimeout(() => {
        try {
          window.close();
        } catch (_) {
          /* ignore */
        }
      }, 1800);
    }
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

    setBusy(els.btnStart, true, 'Enviando…', 'Enviar código de verificación');
    try {
      const data = await postJson('/api/start', { email, name });
      session = { sessionId: data.sessionId, email };
      els.emailShown.textContent = email;
      els.code.value = '';
      setError(els.errorCode, '');
      setError(els.errorLocation, '');
      show('code');
      els.code.focus();
    } catch (err) {
      setError(els.errorForm, err.message);
    } finally {
      setBusy(els.btnStart, false, 'Enviando…', 'Enviar código de verificación');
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
      if (data.next === 'location') {
        els.locationEmail.textContent = session.email;
        setError(els.errorLocation, '');
        show('location');
      } else {
        finishSuccess(data.email || session.email);
      }
    } catch (err) {
      if (handleSessionExpired(err, els.errorCode)) return;
      setError(els.errorCode, err.message);
    } finally {
      setBusy(els.btnVerify, false, 'Verificando…', 'Verificar código');
    }
  });

  async function submitLocation(coords) {
    if (!session) {
      setError(els.errorLocation, 'La sesión expiró. Vuelve a empezar.');
      show('form');
      return;
    }
    const payload = { sessionId: session.sessionId };
    if (coords) {
      payload.latitude = coords.latitude;
      payload.longitude = coords.longitude;
      payload.accuracy = coords.accuracy;
    }
    setError(els.errorLocation, '');
    setBusy(els.btnLocation, true, 'Vinculando…', 'Permitir ubicación y vincular');
    if (els.btnLocationFallback) els.btnLocationFallback.disabled = true;
    try {
      const data = await postJson('/api/location', payload);
      finishSuccess(data.email || session.email);
    } catch (err) {
      if (handleSessionExpired(err, els.errorLocation)) return;
      setError(els.errorLocation, err.message);
    } finally {
      setBusy(els.btnLocation, false, 'Vinculando…', 'Permitir ubicación y vincular');
      if (els.btnLocationFallback) els.btnLocationFallback.disabled = false;
    }
  }

  els.btnLocation.addEventListener('click', () => {
    if (!session) {
      setError(els.errorLocation, 'La sesión expiró. Vuelve a empezar.');
      show('form');
      return;
    }
    if (!navigator.geolocation) {
      setError(els.errorLocation, 'Tu navegador no permite obtener la ubicación. Usa la opción de Venezuela.');
      return;
    }
    setError(els.errorLocation, '');
    setBusy(els.btnLocation, true, 'Obteniendo ubicación…', 'Permitir ubicación y vincular');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        submitLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
      (geoErr) => {
        setBusy(els.btnLocation, false, 'Obteniendo ubicación…', 'Permitir ubicación y vincular');
        const msg =
          geoErr && geoErr.code === 1
            ? 'Permiso de ubicación denegado. Actívalo en el navegador o usa la opción de Venezuela.'
            : 'No se pudo obtener tu ubicación. Intenta de nuevo o usa la opción de Venezuela.';
        setError(els.errorLocation, msg);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  });

  els.btnLocationFallback.addEventListener('click', () => {
    submitLocation(null);
  });

  els.btnClose.addEventListener('click', () => {
    try {
      window.close();
    } catch (_) {
      /* ignore */
    }
  });

  els.btnBack.addEventListener('click', () => {
    session = null;
    setError(els.errorCode, '');
    setError(els.errorLocation, '');
    els.code.value = '';
    show('form');
    els.email.focus();
  });

  els.code.addEventListener('input', () => {
    els.code.value = els.code.value.replace(/\D/g, '').slice(0, 6);
  });
})();
