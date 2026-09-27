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
  | { channel: typeof BRIDGE_CHANNEL; kind: "prefilled" };

// Como el proxy reescribe window.location.origin, el unico origen valido
// para postMessage es el propio. Aceptamos '*' al recibir y reenviamos con
// location.origin, que es lo que el padre valida.
export const BRIDGE_SOURCE = String.raw`
(function () {
  if (window.__bypBridge) return;
  window.__bypBridge = true;

  var CH = '${BRIDGE_CHANNEL}';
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
    gateCk: 'Acepta la politica de datos'
  };
  function detectStep() {
    // registro.html marca el paso con [data-paso] hidden.
    var p1 = document.querySelector('[data-paso="1"]');
    var p2 = document.querySelector('[data-paso="2"]');
    if (p1 && p2) {
      if (visible(p2)) return { step: 'data-paso=2', label: STEP_LABELS['data-paso=2'] };
      if (visible(p1)) return { step: 'data-paso=1', label: STEP_LABELS['data-paso=1'] };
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
    }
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

  // --- Arranque -------------------------------------------------------
  function boot() {
    post({ kind: 'ready', page: location.pathname });
    observeMsg();
    watchSubmit();
    pollStep();
    // El portal reescribe el DOM al validar el equipo; sondeamos un poco
    // para que el coach siga la pantalla sin un observer por cada pantalla.
    var ticks = 0;
    var iv = setInterval(function () {
      pollStep();
      if (++ticks > 40) clearInterval(iv); // ~10s a 250ms
    }, 250);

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
