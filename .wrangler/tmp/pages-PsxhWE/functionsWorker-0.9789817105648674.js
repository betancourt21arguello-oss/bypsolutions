var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// ../aitrainer/apply/assistant/portalCoach.ts
var LONGITUD_MINIMA = 8;
var REGLAS_CONTRASENA = [
  { id: "largo", texto: `Al menos ${LONGITUD_MINIMA} caracteres`, patron: `^.{${LONGITUD_MINIMA},}$` },
  { id: "mayus", texto: "Una may\xFAscula", patron: "[A-Z\xC1\xC9\xCD\xD3\xDA\xD1]" },
  { id: "minus", texto: "Una min\xFAscula", patron: "[a-z\xE1\xE9\xED\xF3\xFA\xF1]" },
  { id: "numero", texto: "Un n\xFAmero", patron: "[0-9]" },
  { id: "simbolo", texto: "Un s\xEDmbolo (por ejemplo *)", patron: "[^A-Za-z0-9\\s]" }
];
var EJEMPLO_CONTRASENA = "entrenar.AI2026*";
var AVISO_CONTRASENA = "Evita secuencias muy conocidas (123456, password, tu nombre): el portal las rechaza por ser f\xE1ciles de adivinar.";
var RESUMEN_REGLAS = `${LONGITUD_MINIMA}+ caracteres, 1 may\xFAscula, 1 min\xFAscula, 1 n\xFAmero y 1 s\xEDmbolo`;
var REGLAS_PARA_BRIDGE = {
  reglas: REGLAS_CONTRASENA,
  ejemplo: EJEMPLO_CONTRASENA,
  aviso: AVISO_CONTRASENA,
  resumen: RESUMEN_REGLAS
};

// ../aitrainer/apply/assistant/bridge.ts
var BRIDGE_CHANNEL = "byp-assist";
var BRIDGE_SOURCE = String.raw`
(function () {
  if (window.__bypBridge) return;
  window.__bypBridge = true;

  var CH = '${BRIDGE_CHANNEL}';
  // Requisitos de la contrasena, desde portalCoach.ts. Solo datos: el codigo de
  // abajo los pinta y los marca, y NO publica el valor que el usuario escribe.
  var REGLAS = ${JSON.stringify(REGLAS_PARA_BRIDGE)};
  function post(msg) {
    try { parent.postMessage(Object.assign({ channel: CH }, msg), location.origin); } catch (e) {}
  }

  // --- Utilidades de DOM -----------------------------------------------
  function $(id) { return document.getElementById(id); }
  function visible(node) {
    if (!node) return false;
    if (node.hidden) return false;
    var s = getComputedStyle(node);
    return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
  }
  function fire(el, type) {
    try { el.dispatchEvent(new Event(type, { bubbles: true })); } catch (e) {}
  }
  function norm(s) {
    // Normaliza para comparar: quita tildes, pasa a minusculas y colapsa
    // espacios. Necesario porque el portal escribe 'Merida' donde nosotros
    // tenemos 'Merida' con tilde, o 'La Guaira' frente a 'Vargas'.
    return String(s == null ? '' : s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }
  // Marca la opcion de un <select> que coincida con value, probando primero
  // el atributo value y luego el texto visible.
  //
  // Hay que mirar los dos porque el portal no es homogeneo:
  //   - pais usa <option value="VE">Venezuela (+58)</option>: ahi el valor
  //     util es el CODIGO y el texto visible es otra cosa.
  //   - departamento y ciudadSel se generan como <option>Nombre</option>,
  //     sin atributo value: ahi el texto ES el valor.
  function selectByText(el, value) {
    var want = String(value == null ? "" : value);
    if (!want.trim()) return false;
    var wantNorm = norm(want);
    var opts = el.options;
    var i;
    for (i = 0; i < opts.length; i++) {
      if (String(opts[i].value).trim() === want) { el.selectedIndex = i; return true; }
    }
    for (i = 0; i < opts.length; i++) {
      if (norm(opts[i].textContent || opts[i].text) === wantNorm) { el.selectedIndex = i; return true; }
    }
    return false;
  }

  // Rellena un campo. En <select> busca la opcion por texto; en el resto no
  // toca nada si ya hay algo escrito (nunca pisamos al usuario) y dispara
  // input+change para que la cascada del portal reaccione.
  function fill(id, value) {
    if (value === null || value === undefined || value === '') return;
    var el = $(id);
    if (!el) return;
    var tag = (el.tagName || '').toLowerCase();
    if (tag === 'select') {
      // No respetamos el "solo si vacio": el valor por defecto del portal es
      // Colombia, asi que hay que forzar el cambio aunque haya algo puesto.
      if (selectByText(el, value)) fire(el, 'change');
      return;
    }
    if (String(el.value || '').trim() !== '') return;
    el.value = String(value);
    fire(el, 'input');
    fire(el, 'change');
  }

  // --- Mapeo de datos de ByP a campos de registro.html -----------------
  // El portal encadena los selects: cambiar 'pais' dispara cargarDeptos(),
  // que repuebla 'departamento'; cambiar 'departamento' dispara
  // cargarCiudades(), que a su vez decide si 'ciudad' es un select
  // ('ciudadSel') o un input de texto. Por eso el orden NO es libre: hay que
  // rellenar de arriba abajo y disparar el change de cada uno, o el select
  // siguiente se queda vacio porque su lista aun no existe.
  function prefill(v) {
    if (!v) return;

    // 1) Texto plano (sin dependencias).
    fill('pnom', v.pnom);
    fill('pape', v.pape);
    fill('sape', v.sape);
    fill('email', v.email);
    fill('cedula', v.cedula);
    fill('telefono', v.telefono);
    fill('nacDia', v.nacDia);
    fill('nacMes', v.nacMes);
    fill('nacAnio', v.nacAnio);

    // 2) Pais. Su change puebla 'departamento', asi que va PRIMERO. El
    //    portal arranca en Colombia y el proceso es solo de Venezuela, asi
    //    que se fuerza siempre.
    fill('pais', v.pais || 'VE');

    // 3) Departamento. Su change puebla 'ciudadSel'.
    fill('departamento', v.departamento);

    // 4) Ciudad. Puede ser select (Venezuela) o input (otros paises), y el
    //    portal decide cual segun el departamento. Probamos ambos.
    fill('ciudadSel', v.ciudad);
    fill('ciudad', v.ciudad);

    // 5) El resto, ya sin cascada.
    fill('parroquia', v.parroquia);
    fill('direccion', v.direccion);
    fill('unidad', v.unidad);
    fill('referencia', v.referencia);
    fill('entorno', 'residencial');

    post({ kind: 'prefilled' });
  }
  // --- Ayuda de la contrasena -------------------------------------------
  // El campo del portal anuncia 'Mínimo 8 caracteres' y eso es lo UNICO que
  // valida en el navegador. La complejidad la exige Supabase DESPUES, y llega
  // como un rechazo en ingles que el portal envuelve en un "intenta de nuevo".
  // Este bloque pone los requisitos a la vista, junto al campo, y los va marcando
  // mientras se escribe: el usuario deja de adivinar.
  //
  // NUNCA sale el valor de aqui: 'marcarReglas' lo lee para pintar los ✓/✘ y
  // devuelve un booleano, que es lo unico que se le manda al padre.
  //
  // Guarda ADEMAS que reglas fallan (solo los ids, jamas el texto), que es lo
  // que necesita el bloqueo para decir 'te falta esto' en vez de 'no vale'.
  var ultimosPendientes = [];
  function marcarReglas(valor) {
    var ok = true;
    ultimosPendientes = [];
    for (var i = 0; i < REGLAS.reglas.length; i++) {
      var r = REGLAS.reglas[i];
      var cumple = new RegExp(r.patron).test(valor || '');
      var marca = document.getElementById('byp-pw-' + r.id);
      if (marca) {
        marca.textContent = cumple ? '\u2713' : '\u2022';
        marca.style.color = cumple ? '#1a7f37' : '#8a6d1f';
      }
      if (!cumple) { ok = false; ultimosPendientes.push(r.id); }
    }
    var estado = document.getElementById('byp-pw-estado');
    if (estado) {
      estado.textContent = ok ? 'Cumple los requisitos' : '';
      estado.style.color = '#1a7f37';
    }
    if (ok) ocultarAviso();
    return ok;
  }

  // Reevalua lo que el usuario ha escrito y devuelve los ids que faltan. No
  // pinta nada: solo contesta.
  function pendientesActuales() {
    var inp = $('password');
    if (!inp) return [];
    var faltan = [];
    for (var i = 0; i < REGLAS.reglas.length; i++) {
      var r = REGLAS.reglas[i];
      if (!new RegExp(r.patron).test(inp.value || '')) faltan.push(r.id);
    }
    return faltan;
  }

  // 'Falta: una minuscula' / 'Faltan: una mayuscula, un numero'. Se arma con los
  // textos que ya trae REGLAS, para que el mensaje no pueda desincronizarse de
  // la lista de arriba.
  function fraseFalta(ids) {
    var textos = [];
    for (var i = 0; i < REGLAS.reglas.length; i++) {
      for (var j = 0; j < ids.length; j++) {
        if (REGLAS.reglas[i].id === ids[j]) {
          textos.push(String(REGLAS.reglas[i].texto).charAt(0).toLowerCase() + REGLAS.reglas[i].texto.slice(1));
        }
      }
    }
    if (!textos.length) return '';
    return (textos.length === 1 ? 'Falta: ' : 'Faltan: ') + textos.join(', ');
  }

  // --- BLOQUEO: no se pasa de paso con una contrasena incompleta ----------
  // Lo que hace el portal, si le dejan: valida 8 caracteres en el navegador,
  // llama a Supabase, y Supabase devuelve el rechazo en ingles. El usuario ve
  // 'intenta de nuevo' y no se entera de que le faltaba una minuscula.
  //
  // Aqui se corta ANTES: se intercepta el envio, se le dice que falta, y no se
  // manda nada. Sigue sin pulsarse el boton: interceptar el submit NO es
  // enviar el formulario. Es impedir un envio que ya se sabe que va a fallar.
  function avisoFalta(ids) {
    var inp = $('password');
    if (!inp || !inp.parentNode) return;
    var caja = document.getElementById('byp-pw-falta');
    if (!caja) {
      caja = document.createElement('div');
      caja.id = 'byp-pw-falta';
      caja.setAttribute('role', 'alert');
      caja.setAttribute('aria-live', 'assertive');
      caja.style.cssText =
        'margin-top:8px;padding:10px 12px;border-radius:10px;border:1px solid #f0b6a8;' +
        'background:#fdf1ee;color:#8a2a10;font-size:12.5px;line-height:1.5;font-weight:600';
      var padre = inp.parentNode;
      var conBoton = false;
      try { conBoton = !!(padre.querySelector && padre.querySelector('button')); } catch (e) {}
      if (conBoton && padre.parentNode) padre.parentNode.insertBefore(caja, padre.nextSibling);
      else padre.insertBefore(caja, inp.nextSibling);
    }
    caja.textContent = 'No puedes continuar todavia. ' + fraseFalta(ids) + '.';
  }
  function ocultarAviso() {
    var caja = document.getElementById('byp-pw-falta');
    if (caja && caja.remove) caja.remove();
  }

  // Se engancha al 'submit' del FORMULARIO en fase de captura: corre antes que
  // cualquier listener del portal, y preventDefault impide que se envie nada.
  // Se escucha el submit y no el click del boton a proposito: asi tambien corta
  // el envio por la tecla Enter dentro del campo, que es como mucha gente da.
  function bloquearEnvio() {
    var form = document.querySelector('form') ||
      (document.getElementById('password') || {}).form;
    if (!form || !form.addEventListener) return false;
    if (form.getAttribute && form.getAttribute('data-byp-bloqueo') === '1') return true;
    form.setAttribute('data-byp-bloqueo', '1');
    form.addEventListener('submit', function (ev) {
      var faltan = pendientesActuales();
      if (!faltan.length) return; // cumple: que siga su curso, no intervene
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
      marcarReglas(($('password') || {}).value || '');
      avisoFalta(faltan);
      post({ kind: 'pwBlocked', faltan: faltan });
    }, true);
    return true;
  }

  function ayudaContrasena() {
    var inp = $('password');
    if (!inp || !inp.parentNode) return;
    var hint = document.getElementById('byp-pw-hint');
    // El portal re-renderiza el formulario al cambiar los selects: si nuestro
    // bloque quedo huerfano se rehace, en vez de dejar un duplicado.
    //
    // OJO: 'huerfano' se mira con isConnected, NO con parentNode. Cuando el
    // portal re-renderiza, arranca el formulario viejo del documento, pero los
    // nodos SEPARADOS siguen teniendo parentNode (apuntan al padre viejo, que
    // tampoco esta en el documento). Preguntar solo por parentNode contestaba
    // 'ya esta bien' y la lista se perdia para siempre: el sondeo volvia a
    // llamar a esta funcion y se iba siempre por el 'return' de arriba.
    var colgado = false;
    if (hint) {
      if (hint.isConnected != null) colgado = !!hint.isConnected;
      else if (document.documentElement && document.documentElement.contains) {
        colgado = document.documentElement.contains(hint);
      } else colgado = !!hint.parentNode; // navegador sin isConnected
    }
    if (colgado) return; // ya esta puesto y bien
    if (hint) hint.remove(); // huerfano tras un re-render: se descarta
    hint = document.createElement('div');
    hint.id = 'byp-pw-hint';
    hint.setAttribute('aria-live', 'polite');
    hint.style.cssText = 'margin-top:6px;font-size:12px;line-height:1.55;color:#5b5b5b';
    var html = '<strong>Tu contraseña necesita:</strong><ul style="margin:4px 0 0 18px;padding:0">';
    for (var i = 0; i < REGLAS.reglas.length; i++) {
      var r = REGLAS.reglas[i];
      html += '<li><span id="byp-pw-' + r.id + '" style="font-weight:700">\u2022</span> ' + r.texto + '</li>';
    }
    html += '</ul><div style="margin-top:4px">Ejemplo: <code>' + REGLAS.ejemplo + '</code></div>';
    html += '<div style="margin-top:2px">' + REGLAS.aviso + '</div>';
    html += '<div id="byp-pw-estado" style="margin-top:4px;font-weight:700;color:#1a7f37"></div>';
    hint.innerHTML = html;

    // DONDE va la lista. El portal envuelve el campo en '<div class="pwwrap">'
    // junto al boton de mostrar/ocultar, y ese boton ('.pweye') esta
    // 'position:absolute; top:50%' TOMANDO COMO REFERENCIA '.pwwrap'.
    //
    // Colgar la lista como hermana del input (lo obvio) la deja DENTRO de
    // '.pwwrap', entre el input y el boton. Ahi se descuadra todo: el boton
    // pasa a centrarse respecto a una caja que ahora mide la lista entera, y la
    // lista se dibuja dentro del recuadro del campo en vez de debajo.
    //
    // Asi que: si el padre trae un boton (el caso real del portal), la lista se
    // cuelga despues del ENVOLTORIO, no dentro. Sin boton, el comportamiento de
    // antes, que es el correcto para un input suelto.
    var padre = inp.parentNode;
    var conBoton = false;
    try { conBoton = !!(padre.querySelector && padre.querySelector('button')); } catch (e) {}
    if (conBoton && padre.parentNode) padre.parentNode.insertBefore(hint, padre.nextSibling);
    else padre.insertBefore(hint, inp.nextSibling);

    try { inp.setAttribute('aria-describedby', 'byp-pw-hint'); } catch (e) {}
  }

  function vigilarContrasena() {
    var inp = $('password');
    if (!inp) return;
    ayudaContrasena();
    bloquearEnvio();
    if (inp.getAttribute('data-byp-pw') === '1') return; // listener ya puesto
    inp.setAttribute('data-byp-pw', '1');
    inp.addEventListener('input', function () {
      post({ kind: 'pwRules', cumple: marcarReglas(this.value) });
    }, true);
    post({ kind: 'pwRules', cumple: marcarReglas(inp.value || '') });
  }
  // --- Deteccion de pantalla / step ------------------------------------
  var STEP_LABELS = {
    screenDevice: 'Elige tu equipo',
    screenConfirm: 'Confirma el modelo',
    verdictOk: 'Equipo verificado',
    verdictNo: 'Equipo no compatible',
    verdictAmbar: 'Equipo distinto al elegido',
    verdictBloqueo: 'Equipo bloqueado',
    'data-paso=1': 'Paso 1 de 2 - Tu cuenta',
    'data-paso=2': 'Paso 2 de 2 - Contacto y envio',
    gateCk: 'Acepta la politica de datos',
    // Paso propio para cuando el campo de contrasena esta a la vista: el coach
    // de arriba aprovecha para recordar los requisitos con el ejemplo.
    screenPassword: 'Elige tu contrasena'
  };
  function detectStep() {
    // registro.html marca el paso con [data-paso] hidden.
    var p1 = document.querySelector('[data-paso="1"]');
    var p2 = document.querySelector('[data-paso="2"]');
    if (p1 && p2) {
      if (visible(p2)) return { step: 'data-paso=2', label: STEP_LABELS['data-paso=2'] };
      if (visible(p1)) {
        var pw = $('password');
        if (pw && visible(pw)) return { step: 'screenPassword', label: STEP_LABELS.screenPassword };
        return { step: 'data-paso=1', label: STEP_LABELS['data-paso=1'] };
      }
    }
    var gate = $('gateCk');
    if (gate && visible(gate)) return { step: 'gateCk', label: STEP_LABELS.gateCk };
    var keys = ['verdictOk', 'verdictAmbar', 'verdictNo', 'verdictBloqueo', 'screenConfirm', 'screenDevice'];
    for (var i = 0; i < keys.length; i++) {
      var n = $(keys[i]);
      if (n && visible(n)) return { step: keys[i], label: STEP_LABELS[keys[i]] };
    }
    return null;
  }
  var lastStep = null;
  function pollStep() {
    var s = detectStep();
    if (s && s.step !== lastStep) {
      lastStep = s.step;
      post({ kind: 'step', step: s.step, label: s.label });
      // El portal reescribe el formulario al validar el equipo y al cambiar de
      // paso. Al llegar a la contrasena se reinicia la ventana de sondeo para
      // tener otros 10s para volver a colgar el hint si el portal lo borra.
      if (s.step === 'screenPassword') arrancarSondeo();
    }
    // Idempotente: si el hint quedo huerfano, lo vuelve a poner.
    vigilarContrasena();
  }
  var iv = null;
  var ticks = 0;
  function arrancarSondeo() {
    if (iv) clearInterval(iv);
    ticks = 0;
    iv = setInterval(function () {
      pollStep();
      if (++ticks > 40) clearInterval(iv); // ~10s a 250ms
    }, 250);
  }

  // --- Observacion de #msg (exito / error del registro) ----------------
  // mostrar(tipo, texto) hace: m.className = 'msg show ' + tipo.
  // 'ok'  -> la cuenta se creo (o el correo de confirmacion salio).
  // 'err' -> fallo de validacion, con el texto que ya sabe explicar el coach.
  function observeMsg() {
    var m = $('msg');
    if (!m || !window.MutationObserver) return;
    var mo = new MutationObserver(function () {
      var cls = String(m.className || '');
      var text = String(m.textContent || '').trim();
      if (cls.indexOf('show') === -1) { post({ kind: 'status', state: 'idle', text: '' }); return; }
      if (cls.indexOf('ok') !== -1) { post({ kind: 'status', state: 'ok', text: text }); return; }
      if (cls.indexOf('err') !== -1) { post({ kind: 'status', state: 'error', text: text }); }
    });
    mo.observe(m, { attributes: true, attributeFilter: ['class'], childList: true, characterData: true, subtree: true });
  }

  // --- Boton de envio: solo avisamos, nunca pulsamos --------------------
  function watchSubmit() {
    var b = $('btn');
    if (!b) return;
    b.addEventListener('click', function () { post({ kind: 'submitted' }); }, true);
  }

  // --- Consentimiento de cookies ---------------------------------------
  // El banner de cookies del portal venia DENTRO de assets/js/analytics.js,
  // que este proxy no sirve (ver BLOQUEAR_ANALYTICS en functions/empowerlink).
  // Sin ese archivo no corre ningun pixel, pero registro.html seguia enviando a
  // su Supabase la evidencia 'cookies_registro' como si el usuario hubiera
  // aceptado. Eso es firmar un consentimiento que nadie dio.
  //
  // Desde aqui: se muestra un aviso de cookies propio y esa evidencia SOLO
  // viaja si el usuario acepta de forma explicita. La decision se recuerda en
  // localStorage, que es el mismo origen para el iframe y la pagina padre.
  var CLAVE_CONSENT = 'byp_cookies_consent';
  function consentLeer() {
    try { return localStorage.getItem(CLAVE_CONSENT); } catch (e) { return null; }
  }
  function consentGuardar(v) {
    try { localStorage.setItem(CLAVE_CONSENT, v); } catch (e) {}
  }

  // Envuelve el cliente de Supabase del portal para no dejar pasar la evidencia
  // de consentimiento de cookies sin decision del usuario. Todo lo demas
  // (aviso-firma, RPC del flujo) pasa intacto.
  function vigilarConsentimiento() {
    var sb = window.sb;
    if (!sb || !sb.functions || typeof sb.functions.invoke !== 'function') return false;
    if (sb.functions.invoke.__bypConsent) return true;
    var orig = sb.functions.invoke.bind(sb.functions);
    var envuelto = function (fn, opts) {
      try {
        var body = opts && opts.body;
        if (fn === 'evidencia-consentimiento' && body && body.tipo === 'cookies_registro' && consentLeer() !== 'accepted') {
          // No se firma: el usuario no acepto (todavia) las cookies.
          return Promise.resolve({ data: null, error: null, skipped: 'byp-consent' });
        }
      } catch (e) {}
      return orig(fn, opts);
    };
    envuelto.__bypConsent = true;
    sb.functions.invoke = envuelto;
    return true;
  }

  // Engancha un hijo al padre con lo que haya disponible. El DOM del portal es
  // real, pero el bridge tambien corre en simuladores de DOM con menos API, y
  // el aviso de cookies es una mejora: no puede tumbar el resto del bridge.
  function adjuntar(padre, hijo) {
    if (!padre) return false;
    try {
      if (typeof padre.appendChild === 'function') { padre.appendChild(hijo); return true; }
      if (typeof padre.insertBefore === 'function') { padre.insertBefore(hijo, null); return true; }
    } catch (e) {}
    return false;
  }

  function bannerCookies() {
    try {
      if (consentLeer()) return;
      if (!document.getElementById || document.getElementById('byp-ck')) return;
      var caja = document.createElement('div');
      caja.id = 'byp-ck';
      caja.setAttribute('role', 'dialog');
      caja.setAttribute('aria-label', 'Cookies');
      caja.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#fff;color:#241F52;box-shadow:0 -10px 34px rgba(12,9,32,.3);padding:14px 16px;font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:center';
      var txt = document.createElement('div');
      txt.style.cssText = 'flex:1 1 260px;max-width:560px';
      txt.innerHTML = '<b>Cookies</b><br>Esta pagina no carga pixeles de seguimiento ni publicidad. Solo usamos las cookies necesarias para completar tu registro.';
      var ok = document.createElement('button');
      ok.type = 'button';
      ok.textContent = 'Aceptar';
      ok.style.cssText = 'border:0;border-radius:10px;padding:10px 18px;font:inherit;font-weight:700;cursor:pointer;background:#241F52;color:#fff';
      var min = document.createElement('button');
      min.type = 'button';
      min.textContent = 'Solo las necesarias';
      min.style.cssText = 'border:1px solid #C9C5DE;border-radius:10px;padding:10px 18px;font:inherit;font-weight:700;cursor:pointer;background:#fff;color:#241F52';
      function cerrar(v) {
        consentGuardar(v);
        try { if (caja.parentNode && typeof caja.parentNode.removeChild === 'function') caja.parentNode.removeChild(caja); } catch (e) {}
      }
      ok.addEventListener('click', function () { cerrar('accepted'); });
      min.addEventListener('click', function () { cerrar('minimal'); });
      adjuntar(caja, txt);
      adjuntar(caja, ok);
      adjuntar(caja, min);
      adjuntar(document.body || document.documentElement, caja);
    } catch (e) {}
  }

  function iniciarConsentimiento() {
    bannerCookies();
    vigilarConsentimiento();
    // El portal crea su cliente de Supabase en su propio script; si por lo que
    // sea todavia no existe cuando corremos, se reintenta un momento y ya.
    var n = 0;
    var iv = setInterval(function () {
      if (vigilarConsentimiento() || ++n > 40) clearInterval(iv);
    }, 150);
  }

  // --- Arranque -------------------------------------------------------
  function boot() {
    post({ kind: 'ready', page: location.pathname });
    observeMsg();
    watchSubmit();
    pollStep();
    // El portal reescribe el DOM al validar el equipo; sondeamos un poco
    // para que el coach siga la pantalla sin un observer por cada pantalla.
    arrancarSondeo();
    vigilarContrasena();
    iniciarConsentimiento();

    window.addEventListener('message', function (ev) {
      if (ev.origin !== location.origin) return;
      var d = ev.data;
      if (!d || d.channel !== CH) return;
      if (d.kind === 'prefill') prefill(d.values);
      if (d.kind === 'ping') { post({ kind: 'ready', page: location.pathname }); pollStep(); }
    });
    // Ping para que el padre responda con los datos aunque ya hubiéramos
    // enviado 'ready' antes de que registrara su listener.
    parent.postMessage({ channel: CH, kind: 'ping' }, location.origin);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
`;

// empowerlink/[[path]].js
var UPSTREAM = "https://app.empowerlinkbpo.com";
var PREFIX = "/empowerlink";
var BLOQUEAR_ANALYTICS = true;
var ALLOWED_PAGES = /* @__PURE__ */ new Set([
  "validacion.html",
  "registro.html",
  "app.html",
  "capacitacion.html",
  "examen.html",
  "firma.html",
  "cita.html",
  "pago.html"
]);
var ROUTE_ALIASES = {
  "/registro": "registro.html",
  "/app": "app.html",
  "/capacitacion": "capacitacion.html",
  "/examen": "examen.html",
  "/firma": "firma.html",
  "/cita": "cita.html",
  "/pago": "pago.html",
  "/validacion": "validacion.html"
};
var STRIP_REQUEST_HEADERS = ["cookie", "authorization", "host"];
var STRIP_RESPONSE_HEADERS = [
  "x-frame-options",
  "content-security-policy",
  "content-security-policy-report-only",
  "set-cookie",
  "set-cookie2",
  "strict-transport-security",
  "report-to",
  "nel",
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "cache-control",
  "etag",
  "age",
  "x-nf-request-id"
];
var ORIGENES_PUBLICIDAD = /https:\/\/connect\.facebook\.net|https:\/\/www\.facebook\.com|https:\/\/analytics\.tiktok\.com|https:\/\/www\.googletagmanager\.com|https:\/\/www\.googleadservices\.com|https:\/\/googleads\.g\.doubleclick\.net|https:\/\/ad\.doubleclick\.net/g;
function construirCsp() {
  const base = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "upgrade-insecure-requests",
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://connect.facebook.net https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://www.google.com https://analytics.tiktok.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://www.facebook.com https://*.supabase.co https://www.google.com https://www.google.com.co https://www.google.co.ve https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://ad.doubleclick.net https://analytics.tiktok.com",
    "media-src 'self' blob: https://*.supabase.co https://pub-41ce403a1e6c428f87520adfd699204f.r2.dev",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://connect.facebook.net https://www.facebook.com https://www.google.com https://www.google.com.co https://www.google.co.ve https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://ad.doubleclick.net https://analytics.tiktok.com",
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
    "form-action 'self'"
  ];
  if (!BLOQUEAR_ANALYTICS) return base.join("; ");
  return base.map((d) => d.replace(ORIGENES_PUBLICIDAD, "").replace(/\s{2,}/g, " ").trim()).join("; ");
}
__name(construirCsp, "construirCsp");
function isAllowed(rel) {
  if (rel.startsWith("assets/")) {
    return !rel.includes("..") && !rel.includes("//");
  }
  return ALLOWED_PAGES.has(rel);
}
__name(isAllowed, "isAllowed");
var MODELOS_SAMSUNG_GARANTIZADOS = "'SM-S942':'galaxy','SM-S947':'galaxy','SM-S948':'galaxy',";
function garantizarWhitelistPortal(html) {
  if (html.indexOf("SAM_OK") === -1) return html;
  return html.replace(/SAM_OK(\s*)=(\s*)\{/, function(m) {
    return m + " " + MODELOS_SAMSUNG_GARANTIZADOS;
  });
}
__name(garantizarWhitelistPortal, "garantizarWhitelistPortal");
function rewriteHtml(html) {
  let out = html;
  out = out.split("window.location.origin").join(JSON.stringify(UPSTREAM));
  out = out.replace(/(["'])assets\//g, "$1" + PREFIX + "/assets/");
  for (const page of ALLOWED_PAGES) {
    out = out.replace(new RegExp(`(['"])` + page + "\\b", "g"), "$1" + PREFIX + "/" + page);
  }
  for (const [route, page] of Object.entries(ROUTE_ALIASES)) {
    const escaped = route.replace(/\//g, "\\/");
    out = out.replace(
      new RegExp(`(\\shref=)(['"])` + escaped + "\\2", "g"),
      "$1$2" + PREFIX + "/" + page + "$2"
    );
  }
  if (BLOQUEAR_ANALYTICS) {
    out = out.replace(
      /<script\b[^>]*\bsrc=["'][^"']*\/assets\/js\/analytics\.js[^"']*["'][^>]*>\s*<\/script>/gi,
      "<!-- analytics.js no se sirve bajo este dominio (BLOQUEAR_ANALYTICS) -->"
    );
  }
  out = garantizarWhitelistPortal(out);
  const tag = "<script data-byp-bridge>\n" + BRIDGE_SOURCE + "\n<\/script>";
  if (out.includes("</body>")) {
    out = out.replace("</body>", tag + "\n</body>");
  } else {
    out += tag;
  }
  return out;
}
__name(rewriteHtml, "rewriteHtml");
async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const url = new URL(request.url);
  let rel = url.pathname.startsWith(PREFIX + "/") ? url.pathname.slice(PREFIX.length + 1) : url.pathname.slice(PREFIX.length);
  rel = rel.replace(/^\/+/, "");
  if (rel === "" || rel === "/") rel = "validacion.html";
  let decoded;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    return new Response("Bad Request", { status: 400 });
  }
  if (decoded.includes("..") || decoded.includes("\\")) {
    return new Response("Bad Request", { status: 400 });
  }
  const alias = ROUTE_ALIASES["/" + decoded];
  if (alias) decoded = alias;
  if (!isAllowed(decoded)) {
    return new Response("Not Found", { status: 404 });
  }
  if (BLOQUEAR_ANALYTICS && /^assets\/js\/analytics\.js$/i.test(decoded)) {
    return new Response("Not Found", {
      status: 404,
      headers: { "Cache-Control": "no-store" }
    });
  }
  const upstreamUrl = UPSTREAM + "/" + decoded + url.search;
  const headers = new Headers();
  for (const [k, v] of request.headers) {
    if (!STRIP_REQUEST_HEADERS.includes(k.toLowerCase())) headers.set(k, v);
  }
  headers.set("accept-encoding", "identity");
  let upstream;
  try {
    upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      redirect: "manual",
      cf: { cacheEverything: false, cacheTtl: 0 }
    });
  } catch {
    return new Response("Upstream unreachable", { status: 502 });
  }
  const outHeaders = new Headers();
  for (const [k, v] of upstream.headers) {
    if (!STRIP_RESPONSE_HEADERS.includes(k.toLowerCase())) outHeaders.set(k, v);
  }
  outHeaders.set("Content-Security-Policy", construirCsp());
  outHeaders.set("X-Content-Type-Options", "nosniff");
  outHeaders.set("Referrer-Policy", "strict-origin-when-cross-origin");
  const contentType = upstream.headers.get("content-type") || "";
  const isHtml = contentType.includes("text/html");
  if (isHtml) {
    const html = await upstream.text();
    const rewritten = rewriteHtml(html);
    outHeaders.set("Content-Type", "text/html; charset=UTF-8");
    outHeaders.set("Cache-Control", "no-store");
    return new Response(rewritten, { status: upstream.status, headers: outHeaders });
  }
  if (decoded.startsWith("assets/")) {
    outHeaders.set(
      "Cache-Control",
      upstream.headers.get("cache-control") || "public, max-age=3600"
    );
  } else {
    outHeaders.set("Cache-Control", "no-store");
  }
  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}
__name(onRequest, "onRequest");

// cedula-ve.js
var UPSTREAM2 = "https://api.cedula.com.ve/api/v1";
var RATE_LIMIT = 20;
var RATE_WINDOW_MS = 6e4;
var MAX_DIGITS = 8;
var NACIONALIDADES = /* @__PURE__ */ new Set(["V", "E"]);
var JSON_HEADERS = {
  "Content-Type": "application/json; charset=UTF-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}
__name(json, "json");
var CNE_URLS = {
  // El nombre publicado por el CNE. Hoy no resuelve en DNS publico, pero si lo
  // vuelven a publicar esta es la URL correcta, y cuando el nombre no resuelve
  // el fallo es inmediato (no cuesta presupuesto).
  gob: "http://www.cne.gob.ve/web/registro_electoral/ce.php",
  // El mismo servicio por el dominio .gov.ve, cuyo apex si tiene IPs.
  gov: "http://www.cne.gov.ve/web/registro_electoral/ce.php"
};
var CNE_IPS = ["200.44.45.5", "190.9.130.14"];
var CNE_BUDGET_MS = 5500;
var CNE_INTENTO_MS = 2e3;
var CNE_COOLDOWN_MS = 5 * 6e4;
var cneCaidoHasta = 0;
var CNE_HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "es-VE,es;q=0.9,en;q=0.5",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
};
var ENTIDADES = {
  nbsp: " ",
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  aacute: "\xE1",
  eacute: "\xE9",
  iacute: "\xED",
  oacute: "\xF3",
  uacute: "\xFA",
  ntilde: "\xF1",
  uuml: "\xFC",
  Aacute: "\xC1",
  Eacute: "\xC9",
  Iacute: "\xCD",
  Oacute: "\xD3",
  Uacute: "\xDA",
  Ntilde: "\xD1"
};
function decodificar(texto) {
  return texto.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match2, codigo) => {
    if (codigo[0] === "#") {
      const hex = codigo[1] === "x" || codigo[1] === "X";
      const n = parseInt(codigo.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(n) && n > 0 && n <= 1114111 ? String.fromCodePoint(n) : match2;
    }
    return ENTIDADES[codigo] || ENTIDADES[codigo.toLowerCase()] || match2;
  });
}
__name(decodificar, "decodificar");
function celdasDe(html) {
  const celdas = [];
  const re = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    celdas.push(
      decodificar(m[1].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim()
    );
  }
  return celdas;
}
__name(celdasDe, "celdasDe");
var normalizar = /* @__PURE__ */ __name((s) => (s || "").toLowerCase().replace(/[:.]/g, "").replace(/\s+/g, " ").trim(), "normalizar");
function valorDeEtiqueta(celdas, etiquetas) {
  const buscadas = etiquetas.map(normalizar);
  for (let i = 0; i < celdas.length - 1; i++) {
    if (buscadas.includes(normalizar(celdas[i]))) {
      const valor = celdas[i + 1];
      if (valor && !buscadas.includes(normalizar(valor))) return valor;
    }
  }
  return "";
}
__name(valorDeEtiqueta, "valorDeEtiqueta");
function sinPrefijo(valor) {
  return (valor || "").replace(/\s+/g, " ").trim().replace(/^(MUNICIPIO|PARROQUIA|ESTADO|EDO|MUN|PARQ|MP)(?=[\s.]|$)\s*\.?\s*/i, "").trim();
}
__name(sinPrefijo, "sinPrefijo");
function partirNombre(completo) {
  const partes = (completo || "").split(/\s+/).filter(Boolean);
  if (partes.length <= 1) {
    return {
      primer_nombre: partes[0] || "",
      segundo_nombre: "",
      primer_apellido: "",
      segundo_apellido: ""
    };
  }
  if (partes.length === 2) {
    return {
      primer_nombre: partes[0],
      segundo_nombre: "",
      primer_apellido: partes[1],
      segundo_apellido: ""
    };
  }
  if (partes.length === 3) {
    return {
      primer_nombre: partes[0],
      segundo_nombre: "",
      primer_apellido: partes[1],
      segundo_apellido: partes[2]
    };
  }
  return {
    primer_nombre: partes[0],
    segundo_nombre: partes[1],
    primer_apellido: partes.slice(2, -1).join(" "),
    segundo_apellido: partes[partes.length - 1]
  };
}
__name(partirNombre, "partirNombre");
var hits = /* @__PURE__ */ new Map();
function rateLimited(ip) {
  const now = Date.now();
  const prev = hits.get(ip);
  if (!prev || now - prev.start > RATE_WINDOW_MS) {
    hits.set(ip, { start: now, n: 1 });
    if (hits.size > 5e3) {
      for (const [k, v] of hits) if (now - v.start > RATE_WINDOW_MS) hits.delete(k);
    }
    return false;
  }
  prev.n += 1;
  return prev.n > RATE_LIMIT;
}
__name(rateLimited, "rateLimited");
function datosDeCNE(html, digitos) {
  const celdas = celdasDe(html);
  if (!celdas.length) return null;
  let nombre = valorDeEtiqueta(celdas, [
    "Nombre y Apellido",
    "Nombres y Apellidos",
    "Nombre"
  ]);
  let estado = valorDeEtiqueta(celdas, ["Estado"]);
  let municipio = valorDeEtiqueta(celdas, ["Municipio"]);
  let parroquia = valorDeEtiqueta(celdas, ["Parroquia"]);
  let centro = valorDeEtiqueta(celdas, ["Centro Electoral", "Centro", "Direcci\xF3n"]);
  if (!nombre) {
    const valores = [11, 13, 15, 17, 19, 21].map((i) => celdas[i] || "");
    const cedulaEnPagina = (valores[0] || "").replace(/\D/g, "");
    if (cedulaEnPagina && cedulaEnPagina.endsWith(digitos)) {
      nombre = valores[1];
      estado = valores[2];
      municipio = valores[3];
      parroquia = valores[4];
      centro = valores[5];
    }
  }
  nombre = (nombre || "").replace(/\s+/g, " ").trim();
  if (!nombre || nombre.split(" ").length < 2) return null;
  if (/no\s+(se\s+)?encuentra|sin\s+registro/i.test(nombre)) return null;
  return {
    nombre,
    estado: sinPrefijo(estado),
    municipio: sinPrefijo(municipio),
    parroquia: sinPrefijo(parroquia),
    centro: (centro || "").replace(/\s+/g, " ").trim()
  };
}
__name(datosDeCNE, "datosDeCNE");
function urlCNE(base, nac, digitos) {
  return `${base}?nacionalidad=${encodeURIComponent(nac)}&cedula=${encodeURIComponent(digitos)}`;
}
__name(urlCNE, "urlCNE");
async function consultarCNE(nac, digitos) {
  if (Date.now() < cneCaidoHasta) return null;
  const intentos = [
    { url: urlCNE(CNE_URLS.gob, nac, digitos) },
    ...CNE_IPS.map((ip) => ({
      url: urlCNE(CNE_URLS.gov, nac, digitos),
      cf: { resolveOverride: ip }
    })),
    { url: urlCNE(`http://${CNE_IPS[0]}/web/registro_electoral/ce.php`, nac, digitos) }
  ];
  const limite = Date.now() + CNE_BUDGET_MS;
  for (const intento of intentos) {
    const restante = limite - Date.now();
    if (restante <= 250) break;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), Math.min(CNE_INTENTO_MS, restante));
    try {
      const res = await fetch(intento.url, {
        method: "GET",
        headers: CNE_HEADERS,
        signal: ctrl.signal,
        ...intento.cf ? { cf: intento.cf } : {}
      });
      if (!res.ok) continue;
      const datos = datosDeCNE(await res.text(), digitos);
      if (datos) {
        cneCaidoHasta = 0;
        return datos;
      }
    } catch (e) {
      console.warn("cedula-ve: el CNE no respondio:", intento.url, e?.name || e);
    } finally {
      clearTimeout(t);
    }
  }
  cneCaidoHasta = Date.now() + CNE_COOLDOWN_MS;
  return null;
}
__name(consultarCNE, "consultarCNE");
async function onRequest2(context) {
  const { request, env } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET" } });
  }
  const url = new URL(request.url);
  const ip = request.headers.get("CF-Connecting-IP") || "desconocida";
  if (rateLimited(ip)) {
    return json({ found: false, reason: "muchas_consultas" }, 429);
  }
  const crud = url.searchParams.get("cedula") ?? "";
  const nac = (url.searchParams.get("nacionalidad") ?? "V").toUpperCase();
  if (!NACIONALIDADES.has(nac)) {
    return json({ found: false, reason: "nacionalidad_invalida" });
  }
  const digitos = crud.replace(/\D/g, "").slice(0, MAX_DIGITS);
  if (digitos.length < 6) {
    return json({ found: false, reason: "cedula_invalida" });
  }
  const cne = await consultarCNE(nac, digitos);
  if (cne) {
    return json({
      found: true,
      fuente: "cne",
      nacionalidad: nac,
      cedula: digitos,
      ...partirNombre(cne.nombre),
      rif: "",
      cne: {
        estado: cne.estado,
        municipio: cne.municipio,
        parroquia: cne.parroquia,
        centro_electoral: cne.centro
      }
    });
  }
  const APP_ID = env.CEDULA_APP_ID;
  const TOKEN = env.CEDULA_TOKEN;
  if (!APP_ID || !TOKEN) {
    console.warn(
      "cedula-ve: sin respuesta del CNE y faltan CEDULA_APP_ID/CEDULA_TOKEN; se sigue sin autocompletar"
    );
    return json({ found: false, reason: "sin_configuracion" });
  }
  const upstreamUrl = `${UPSTREAM2}?app_id=${encodeURIComponent(APP_ID)}&token=${encodeURIComponent(TOKEN)}&nacionalidad=${encodeURIComponent(nac)}&cedula=${encodeURIComponent(digitos)}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 4e3);
  try {
    const upstream = await fetch(upstreamUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: ctrl.signal
    });
    if (!upstream.ok) {
      return json({ found: false, reason: "servicio_no_disponible" });
    }
    const crudo = await upstream.json();
    if (crudo?.error || !crudo?.data) {
      return json({ found: false, reason: "sin_registro" });
    }
    const d = crudo.data;
    return json({
      found: true,
      primer_nombre: d.primer_nombre || "",
      segundo_nombre: d.segundo_nombre || "",
      primer_apellido: d.primer_apellido || "",
      segundo_apellido: d.segundo_apellido || "",
      rif: d.rif || "",
      cne: {
        estado: d.cne?.estado || "",
        municipio: d.cne?.municipio || "",
        parroquia: d.cne?.parroquia || "",
        centro_electoral: d.cne?.centro_electoral || ""
      }
    });
  } catch (e) {
    console.warn("cedula-ve: upstream fallo o timeout:", e?.name || e);
    return json({ found: false, reason: "sin_red" });
  } finally {
    clearTimeout(t);
  }
}
__name(onRequest2, "onRequest");

// ../.wrangler/tmp/pages-PsxhWE/functionsRoutes-0.04937858074325363.mjs
var routes = [
  {
    routePath: "/empowerlink/:path*",
    mountPath: "/empowerlink",
    method: "",
    middlewares: [],
    modules: [onRequest]
  },
  {
    routePath: "/cedula-ve",
    mountPath: "/",
    method: "",
    middlewares: [],
    modules: [onRequest2]
  }
];

// ../node_modules/path-to-regexp/dist.es2015/index.js
function lexer(str) {
  var tokens = [];
  var i = 0;
  while (i < str.length) {
    var char = str[i];
    if (char === "*" || char === "+" || char === "?") {
      tokens.push({ type: "MODIFIER", index: i, value: str[i++] });
      continue;
    }
    if (char === "\\") {
      tokens.push({ type: "ESCAPED_CHAR", index: i++, value: str[i++] });
      continue;
    }
    if (char === "{") {
      tokens.push({ type: "OPEN", index: i, value: str[i++] });
      continue;
    }
    if (char === "}") {
      tokens.push({ type: "CLOSE", index: i, value: str[i++] });
      continue;
    }
    if (char === ":") {
      var name = "";
      var j = i + 1;
      while (j < str.length) {
        var code = str.charCodeAt(j);
        if (
          // `0-9`
          code >= 48 && code <= 57 || // `A-Z`
          code >= 65 && code <= 90 || // `a-z`
          code >= 97 && code <= 122 || // `_`
          code === 95
        ) {
          name += str[j++];
          continue;
        }
        break;
      }
      if (!name)
        throw new TypeError("Missing parameter name at ".concat(i));
      tokens.push({ type: "NAME", index: i, value: name });
      i = j;
      continue;
    }
    if (char === "(") {
      var count = 1;
      var pattern = "";
      var j = i + 1;
      if (str[j] === "?") {
        throw new TypeError('Pattern cannot start with "?" at '.concat(j));
      }
      while (j < str.length) {
        if (str[j] === "\\") {
          pattern += str[j++] + str[j++];
          continue;
        }
        if (str[j] === ")") {
          count--;
          if (count === 0) {
            j++;
            break;
          }
        } else if (str[j] === "(") {
          count++;
          if (str[j + 1] !== "?") {
            throw new TypeError("Capturing groups are not allowed at ".concat(j));
          }
        }
        pattern += str[j++];
      }
      if (count)
        throw new TypeError("Unbalanced pattern at ".concat(i));
      if (!pattern)
        throw new TypeError("Missing pattern at ".concat(i));
      tokens.push({ type: "PATTERN", index: i, value: pattern });
      i = j;
      continue;
    }
    tokens.push({ type: "CHAR", index: i, value: str[i++] });
  }
  tokens.push({ type: "END", index: i, value: "" });
  return tokens;
}
__name(lexer, "lexer");
function parse(str, options) {
  if (options === void 0) {
    options = {};
  }
  var tokens = lexer(str);
  var _a = options.prefixes, prefixes = _a === void 0 ? "./" : _a, _b = options.delimiter, delimiter = _b === void 0 ? "/#?" : _b;
  var result = [];
  var key = 0;
  var i = 0;
  var path = "";
  var tryConsume = /* @__PURE__ */ __name(function(type) {
    if (i < tokens.length && tokens[i].type === type)
      return tokens[i++].value;
  }, "tryConsume");
  var mustConsume = /* @__PURE__ */ __name(function(type) {
    var value2 = tryConsume(type);
    if (value2 !== void 0)
      return value2;
    var _a2 = tokens[i], nextType = _a2.type, index = _a2.index;
    throw new TypeError("Unexpected ".concat(nextType, " at ").concat(index, ", expected ").concat(type));
  }, "mustConsume");
  var consumeText = /* @__PURE__ */ __name(function() {
    var result2 = "";
    var value2;
    while (value2 = tryConsume("CHAR") || tryConsume("ESCAPED_CHAR")) {
      result2 += value2;
    }
    return result2;
  }, "consumeText");
  var isSafe = /* @__PURE__ */ __name(function(value2) {
    for (var _i = 0, delimiter_1 = delimiter; _i < delimiter_1.length; _i++) {
      var char2 = delimiter_1[_i];
      if (value2.indexOf(char2) > -1)
        return true;
    }
    return false;
  }, "isSafe");
  var safePattern = /* @__PURE__ */ __name(function(prefix2) {
    var prev = result[result.length - 1];
    var prevText = prefix2 || (prev && typeof prev === "string" ? prev : "");
    if (prev && !prevText) {
      throw new TypeError('Must have text between two parameters, missing text after "'.concat(prev.name, '"'));
    }
    if (!prevText || isSafe(prevText))
      return "[^".concat(escapeString(delimiter), "]+?");
    return "(?:(?!".concat(escapeString(prevText), ")[^").concat(escapeString(delimiter), "])+?");
  }, "safePattern");
  while (i < tokens.length) {
    var char = tryConsume("CHAR");
    var name = tryConsume("NAME");
    var pattern = tryConsume("PATTERN");
    if (name || pattern) {
      var prefix = char || "";
      if (prefixes.indexOf(prefix) === -1) {
        path += prefix;
        prefix = "";
      }
      if (path) {
        result.push(path);
        path = "";
      }
      result.push({
        name: name || key++,
        prefix,
        suffix: "",
        pattern: pattern || safePattern(prefix),
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    var value = char || tryConsume("ESCAPED_CHAR");
    if (value) {
      path += value;
      continue;
    }
    if (path) {
      result.push(path);
      path = "";
    }
    var open = tryConsume("OPEN");
    if (open) {
      var prefix = consumeText();
      var name_1 = tryConsume("NAME") || "";
      var pattern_1 = tryConsume("PATTERN") || "";
      var suffix = consumeText();
      mustConsume("CLOSE");
      result.push({
        name: name_1 || (pattern_1 ? key++ : ""),
        pattern: name_1 && !pattern_1 ? safePattern(prefix) : pattern_1,
        prefix,
        suffix,
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    mustConsume("END");
  }
  return result;
}
__name(parse, "parse");
function match(str, options) {
  var keys = [];
  var re = pathToRegexp(str, keys, options);
  return regexpToFunction(re, keys, options);
}
__name(match, "match");
function regexpToFunction(re, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.decode, decode = _a === void 0 ? function(x) {
    return x;
  } : _a;
  return function(pathname) {
    var m = re.exec(pathname);
    if (!m)
      return false;
    var path = m[0], index = m.index;
    var params = /* @__PURE__ */ Object.create(null);
    var _loop_1 = /* @__PURE__ */ __name(function(i2) {
      if (m[i2] === void 0)
        return "continue";
      var key = keys[i2 - 1];
      if (key.modifier === "*" || key.modifier === "+") {
        params[key.name] = m[i2].split(key.prefix + key.suffix).map(function(value) {
          return decode(value, key);
        });
      } else {
        params[key.name] = decode(m[i2], key);
      }
    }, "_loop_1");
    for (var i = 1; i < m.length; i++) {
      _loop_1(i);
    }
    return { path, index, params };
  };
}
__name(regexpToFunction, "regexpToFunction");
function escapeString(str) {
  return str.replace(/([.+*?=^!:${}()[\]|/\\])/g, "\\$1");
}
__name(escapeString, "escapeString");
function flags(options) {
  return options && options.sensitive ? "" : "i";
}
__name(flags, "flags");
function regexpToRegexp(path, keys) {
  if (!keys)
    return path;
  var groupsRegex = /\((?:\?<(.*?)>)?(?!\?)/g;
  var index = 0;
  var execResult = groupsRegex.exec(path.source);
  while (execResult) {
    keys.push({
      // Use parenthesized substring match if available, index otherwise
      name: execResult[1] || index++,
      prefix: "",
      suffix: "",
      modifier: "",
      pattern: ""
    });
    execResult = groupsRegex.exec(path.source);
  }
  return path;
}
__name(regexpToRegexp, "regexpToRegexp");
function arrayToRegexp(paths, keys, options) {
  var parts = paths.map(function(path) {
    return pathToRegexp(path, keys, options).source;
  });
  return new RegExp("(?:".concat(parts.join("|"), ")"), flags(options));
}
__name(arrayToRegexp, "arrayToRegexp");
function stringToRegexp(path, keys, options) {
  return tokensToRegexp(parse(path, options), keys, options);
}
__name(stringToRegexp, "stringToRegexp");
function tokensToRegexp(tokens, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.strict, strict = _a === void 0 ? false : _a, _b = options.start, start = _b === void 0 ? true : _b, _c = options.end, end = _c === void 0 ? true : _c, _d = options.encode, encode = _d === void 0 ? function(x) {
    return x;
  } : _d, _e = options.delimiter, delimiter = _e === void 0 ? "/#?" : _e, _f = options.endsWith, endsWith = _f === void 0 ? "" : _f;
  var endsWithRe = "[".concat(escapeString(endsWith), "]|$");
  var delimiterRe = "[".concat(escapeString(delimiter), "]");
  var route = start ? "^" : "";
  for (var _i = 0, tokens_1 = tokens; _i < tokens_1.length; _i++) {
    var token = tokens_1[_i];
    if (typeof token === "string") {
      route += escapeString(encode(token));
    } else {
      var prefix = escapeString(encode(token.prefix));
      var suffix = escapeString(encode(token.suffix));
      if (token.pattern) {
        if (keys)
          keys.push(token);
        if (prefix || suffix) {
          if (token.modifier === "+" || token.modifier === "*") {
            var mod = token.modifier === "*" ? "?" : "";
            route += "(?:".concat(prefix, "((?:").concat(token.pattern, ")(?:").concat(suffix).concat(prefix, "(?:").concat(token.pattern, "))*)").concat(suffix, ")").concat(mod);
          } else {
            route += "(?:".concat(prefix, "(").concat(token.pattern, ")").concat(suffix, ")").concat(token.modifier);
          }
        } else {
          if (token.modifier === "+" || token.modifier === "*") {
            throw new TypeError('Can not repeat "'.concat(token.name, '" without a prefix and suffix'));
          }
          route += "(".concat(token.pattern, ")").concat(token.modifier);
        }
      } else {
        route += "(?:".concat(prefix).concat(suffix, ")").concat(token.modifier);
      }
    }
  }
  if (end) {
    if (!strict)
      route += "".concat(delimiterRe, "?");
    route += !options.endsWith ? "$" : "(?=".concat(endsWithRe, ")");
  } else {
    var endToken = tokens[tokens.length - 1];
    var isEndDelimited = typeof endToken === "string" ? delimiterRe.indexOf(endToken[endToken.length - 1]) > -1 : endToken === void 0;
    if (!strict) {
      route += "(?:".concat(delimiterRe, "(?=").concat(endsWithRe, "))?");
    }
    if (!isEndDelimited) {
      route += "(?=".concat(delimiterRe, "|").concat(endsWithRe, ")");
    }
  }
  return new RegExp(route, flags(options));
}
__name(tokensToRegexp, "tokensToRegexp");
function pathToRegexp(path, keys, options) {
  if (path instanceof RegExp)
    return regexpToRegexp(path, keys);
  if (Array.isArray(path))
    return arrayToRegexp(path, keys, options);
  return stringToRegexp(path, keys, options);
}
__name(pathToRegexp, "pathToRegexp");

// ../node_modules/wrangler/templates/pages-template-worker.ts
var escapeRegex = /[.+?^${}()|[\]\\]/g;
function* executeRequest(request) {
  const requestPath = new URL(request.url).pathname;
  for (const route of [...routes].reverse()) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult) {
      for (const handler of route.middlewares.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: mountMatchResult.path
        };
      }
    }
  }
  for (const route of routes) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: true
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult && route.modules.length) {
      for (const handler of route.modules.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: matchResult.path
        };
      }
      break;
    }
  }
}
__name(executeRequest, "executeRequest");
var pages_template_worker_default = {
  async fetch(originalRequest, env, workerContext) {
    let request = originalRequest;
    const handlerIterator = executeRequest(request);
    let data = {};
    let isFailOpen = false;
    const next = /* @__PURE__ */ __name(async (input, init) => {
      if (input !== void 0) {
        let url = input;
        if (typeof input === "string") {
          url = new URL(input, request.url).toString();
        }
        request = new Request(url, init);
      }
      const result = handlerIterator.next();
      if (result.done === false) {
        const { handler, params, path } = result.value;
        const context = {
          request: new Request(request.clone()),
          functionPath: path,
          next,
          params,
          get data() {
            return data;
          },
          set data(value) {
            if (typeof value !== "object" || value === null) {
              throw new Error("context.data must be an object");
            }
            data = value;
          },
          env,
          waitUntil: workerContext.waitUntil.bind(workerContext),
          passThroughOnException: /* @__PURE__ */ __name(() => {
            isFailOpen = true;
          }, "passThroughOnException")
        };
        const response = await handler(context);
        if (!(response instanceof Response)) {
          throw new Error("Your Pages function should return a Response");
        }
        return cloneResponse(response);
      } else if ("ASSETS") {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      } else {
        const response = await fetch(request);
        return cloneResponse(response);
      }
    }, "next");
    try {
      return await next();
    } catch (error) {
      if (isFailOpen) {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      }
      throw error;
    }
  }
};
var cloneResponse = /* @__PURE__ */ __name((response) => (
  // https://fetch.spec.whatwg.org/#null-body-status
  new Response(
    [101, 204, 205, 304].includes(response.status) ? null : response.body,
    response
  )
), "cloneResponse");
export {
  pages_template_worker_default as default
};
