// ============================================================
// Bridge entre el portal de EmpowerLink (embebido via el proxy
// /empowerlink/*) y la pagina anfitriona /aitrainer/apply/.
//
// Este archivo exporta una STRING con el codigo que el proxy inyecta antes
// de </body> de cada pagina .html. Al ejecutarse dentro del iframe, corre
// en el mismo origen que el padre (gracias al proxy), asi que puede:
//   - avisar en que pantalla/step esta el usuario,
//   - observar #msg para detectar el exito o el error de registro.html,
//   - rellenar los campos con los datos que ByP ya tiene.
//
// REGLA INNEGOCIABLE: el bridge NUNCA pulsa #btn, NUNCA marca #aceptaPolitica
// y NUNCA escribe en #password. Eso son decisiones del usuario. El objetivo
// es que llegue a la pantalla final con el trabajo tedioso hecho, no que se
// registre en su nombre.
// ============================================================

export const BRIDGE_CHANNEL = "byp-assist";

// Los requisitos de la contrasena viven en un solo modulo (portalCoach.ts) y
// entran al script interpolados: la lista que ve el usuario junto al campo y la
// que usa la traduccion del error son, por construccion, las mismas.
import { REGLAS_PARA_BRIDGE } from "./portalCoach";

export type BridgeInbound =
  | { channel: typeof BRIDGE_CHANNEL; kind: "prefill"; values: Record<string, string> }
  | { channel: typeof BRIDGE_CHANNEL; kind: "ping" };

export type BridgeOutbound =
  | { channel: typeof BRIDGE_CHANNEL; kind: "ready"; page: string }
  // El bridge cierra su arranque con un 'ping' para pedir los datos aunque su
  // 'ready' se hubiera perdido (ver boot() en BRIDGE_SOURCE). El padre lo
  // responde con el prefill: NUNCA con otro 'ping', que seria un bucle.
  | { channel: typeof BRIDGE_CHANNEL; kind: "ping" }
  | { channel: typeof BRIDGE_CHANNEL; kind: "step"; step: string; label: string }
  | { channel: typeof BRIDGE_CHANNEL; kind: "status"; state: "ok" | "error" | "idle"; text: string }
  | { channel: typeof BRIDGE_CHANNEL; kind: "submitted" }
  // Estado de los requisitos de la contrasena. Lo manda el bridge cada vez que
  // el usuario escribe en `#password`; el padre solo recibe el veredicto, nunca
  // el valor.
  | { channel: typeof BRIDGE_CHANNEL; kind: "pwRules"; cumple: boolean }
  // El usuario intento continuar sin cumplir los requisitos. El bridge YA
  // intercepto el envio, asi que esto no es un fallo: es informacion de por que
  // no se avanza, con los ids de lo que falta (nunca el texto de la contrasena).
  | { channel: typeof BRIDGE_CHANNEL; kind: "pwBlocked"; faltan: string[] }
  | { channel: typeof BRIDGE_CHANNEL; kind: "prefilled" };

// Como el proxy reescribe window.location.origin, el unico origen valido
// para postMessage es el propio. Aceptamos '*' al recibir y reenviamos con
// location.origin, que es lo que el padre valida.
export const BRIDGE_SOURCE = String.raw`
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
