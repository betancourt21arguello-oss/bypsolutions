/**
 * ============================================================================
 * "Guías de envío" — puente de la hoja con el mini programa del portal.
 * ============================================================================
 * Script NUEVO. No tocar scripts/google-apps-script/Code.gs (syncRecruits): ese
 * es otro dominio y otra hoja.
 *
 * Por que un Apps Script y no gviz / export CSV:
 *   1. La columna F es un HYPERLINK. `gviz` y `export?format=csv` devuelven el
 *      TEXTO de la celda ("Rastrear Envío" / "No encontrado en DB"), nunca el
 *      destino. Sin getRichTextValues() el front no puede abrir el link de Zoom.
 *   2. Compartir la hoja como editor NO habilita escritura desde el navegador:
 *      la API de Sheets es de servidor. Hace falta un endpoint.
 *
 * Despliegue: Deploy → New deployment → Web app → Execute as: Me ·
 *             Who has access: Anyone. Anotar la URL /exec en el README.
 *
 * OJO: la escritura usa la cuenta del dueño del script. Si esa persona sale de
 * la organización, el mini programa deja de poder escribir (sigue leyendo).
 *
 * El token es OBLIGATORIO también en lectura: el script queda desplegado como
 * "cualquiera, anónimo", y sin token sería un endpoint abierto para siempre.
 *
 * ---------------------------------------------------------------------------
 * VERIFICADO EN VIVO (2026-10-01) contra la hoja, no asumido:
 *   - 9 columnas y 68 filas de datos. Encabezados:
 *     A Nombre · B Cedula · C Celular · D Guia · E Oficina de zoom ·
 *     F link de zoom · G Reclutador · H comentarios · I Recibido?
 *   - El ID canónico es `1ezbA9CHXicd8oBzYzsFjy8FV7slckxuv-tGvEa2Hux8`, con
 *     j MINÚSCULA en "Fjy8". Con "FJy8" en mayúscula Google responde 404, que
 *     parece un problema de permisos y hace perder horas.
 *   - La columna F en `export?format=csv` y en `gviz` devuelve el TEXTO de la
 *     celda ("Rastrear Envío" / "No encontrado en DB"), nunca el destino del
 *     HYPERLINK. Confirmado: hace falta leer la fórmula celda a celda.
 *   - `export?format=csv` responde 200 con `Access-Control-Allow-Origin: *`, así
 *     que el fallback gviz también serviría para LEER (no para escribir).
 */

// ----------------------------------------------------------------------------
// CONFIG
// ----------------------------------------------------------------------------
var SHEET_ID = '1ezbA9CHXicd8oBzYzsFjy8FV7slckxuv-tGvEa2Hux8';
var SHEET_NAME = '#de guias';
var TOKEN_PROPERTY = 'GUIAS_TOKEN';

// A..J
var COL_NOMBRE = 1;
var COL_CEDULA = 2;
var COL_CELULAR = 3;
var COL_GUIA = 4;
var COL_OFICINA = 5;
var COL_RECLUTADOR = 6;  // Columna F
var COL_LINK_ZOOM = 7;   // Columna G
var COL_COMENTARIO = 8;  // Columna H
var COL_RECIBIDO = 9;    // Columna I
var COL_OCULTAR = 10;    // Columna J
var ULTIMA_COLUMNA = 10;

var RECIBIDO_SI = 'SI';
var MAX_COMENTARIO = 1000;

function token_() {
  return PropertiesService.getScriptProperties().getProperty(TOKEN_PROPERTY) || '';
}

/**
 * Configura el token. EJECUTAR UNA SOLA VEZ desde el editor y después borrar o
 * vaciar esta función: es el unico momento en que el token queda en el historial.
 */
function setTokenOnce() {
  PropertiesService.getScriptProperties().setProperty(TOKEN_PROPERTY, 'guias-envio-byp-2026-10-06-a8f3c2e1d9b4');
  Logger.log('✓ Token guardado. Borra o vacía setTokenOnce() ahora.');
}

// ----------------------------------------------------------------------------
// HELPERS
// ----------------------------------------------------------------------------
function hoja_() {
  return SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
}

function texto_(v) {
  return v === null || v === undefined ? '' : String(v).trim();
}

/**
 * Resuelve la URL de una celda de la columna F.
 *
 * La columna F es un HYPERLINK, y un HYPERLINK en Apps Script NO es un
 * RichTextValue: es una celda con formula, asi que la URL vive en el texto de
 * la formula (=HYPERLINK("https://…","Rastrear Envío")). Por eso se mira
 * primero getFormula() y solo después getRichTextValue(): si algún día alguien
 * convierte la columna a texto enriquecido de verdad, el segundo camino la
 * encuentra sin tocar este código.
 *
 * Si la celda trae texto plano ("No encontrado en DB") no hay formula ni link
 * y devuelve '': el front no muestra botón en vez de abrir un href vacío.
 */
function linkDeCelda_(celda) {
  var f = celda.getFormula();
  if (f) {
    var m = f.match(/HYPERLINK\s*\(\s*"([^"]+)"/i);
    if (m) return m[1].trim();
  }
  var rt = celda.getRichTextValue();
  if (rt && typeof rt.getLinkUrl === 'function') {
    var url = rt.getLinkUrl();
    if (url) return String(url).trim();
  }
  return '';
}

function leerFila_(fila, valores, indice, linkZoom) {
  var recibido = texto_(valores[COL_RECIBIDO - 1]).toUpperCase();
  var ocultar = texto_(valores[COL_OCULTAR - 1]).toUpperCase();
  return {
    fila: fila,
    nombre: texto_(valores[COL_NOMBRE - 1]),
    cedula: texto_(valores[COL_CEDULA - 1]),
    celular: texto_(valores[COL_CELULAR - 1]),
    guia: texto_(valores[COL_GUIA - 1]),
    oficina: texto_(valores[COL_OFICINA - 1]),
    linkZoom: linkZoom || '',
    reclutador: texto_(valores[COL_RECLUTADOR - 1]),
    comentario: texto_(valores[COL_COMENTARIO - 1]),
    recibido: recibido === RECIBIDO_SI,
    ocultar: ocultar === 'SI'
  };
}

/**
 * Links de Zoom de todo el rango. Se piden celda a celda porque la URL vive en
 * la FORMULA y getValues()/getFormulas() del rango no la devuelven como dato:
 * getFormulas() sí, pero el respaldo de texto enriquecido es por celda.
 */
function leerLinks_(hoja, desdeFila, cantidad) {
  var rango = hoja.getRange(desdeFila, COL_LINK_ZOOM, cantidad, 1);
  var links = new Array(cantidad);
  for (var i = 0; i < cantidad; i++) {
    links[i] = linkDeCelda_(rango.getCell(i + 1, 1));
  }
  return links;
}

function leerTodas_() {
  var hoja = hoja_();
  var ultima = hoja.getLastRow();
  if (ultima < 2) return [];
  var cantidad = ultima - 1;
  var valores = hoja.getRange(2, 1, cantidad, ULTIMA_COLUMNA).getValues();
  var links = leerLinks_(hoja, 2, cantidad);
  var filas = [];
  for (var i = 0; i < valores.length; i++) {
    filas.push(leerFila_(i + 2, valores[i], i, links[i]));
  }
  return filas;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/**
 * El token va en `?token=` en lectura y en el cuerpo en escritura. Comparación
 * exacta: un token adivinado por longitud o por prefijo no sirve, y la hoja la
 * edita gente a mano.
 */
function tokenValido_(candidato) {
  var t = token_();
  if (!t) return false;
  if (!candidato) return false;
  return String(candidato) === t;
}

/** GAS manda Access-Control-Allow-Origin:* en ContentService; el smoke test lo confirma. */
function doGet(e) {
  var params = (e && e.parameter) || {};
  if (!tokenValido_(params.token)) {
    return json_({ ok: false, error: 'token invalido' });
  }

  var accion = params.action || 'filas';
  try {
    if (accion === 'salud') {
      return json_({ ok: true, filas: hoja_().getLastRow() - 1 });
    }
    if (accion === 'filas') {
      return json_({ ok: true, filas: leerTodas_() });
    }
    return json_({ ok: false, error: 'accion desconocida' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * Escritura de H (comentario) e I (recibido), celda a celda y SOLO si vienen
 * en el cuerpo: la hoja la edita gente a mano y un setValues por rango con un
 * getValues viejo pisaría lo que otro escribió entre la lectura y la escritura.
 */
function doPost(e) {
  var params = (e && e.parameter) || {};
  var cuerpo = {};
  if (params.payload) {
    try {
      cuerpo = JSON.parse(params.payload);
    } catch (err) {
      return json_({ ok: false, error: 'json invalido' });
    }
  }

  if (!tokenValido_(cuerpo.token)) {
    return json_({ ok: false, error: 'token invalido' });
  }

  var hoja = hoja_();
  var ultima = hoja.getLastRow();

  var fila = cuerpo.fila;
  // Sin estas dos guardas, alguien que pase fila: 1 sobrescribe los
  // encabezados A1:I1 y la hoja deja de tener sentido para siempre.
  if (
    typeof fila !== 'number' ||
    !isFinite(fila) ||
    fila !== Math.floor(fila) ||
    fila < 2 ||
    fila > ultima
  ) {
    return json_({ ok: false, error: 'fila fuera de rango' });
  }

  var escribeI = Object.prototype.hasOwnProperty.call(cuerpo, 'recibido');
  var escribeH = Object.prototype.hasOwnProperty.call(cuerpo, 'comentario');
  var escribeJ = Object.prototype.hasOwnProperty.call(cuerpo, 'ocultar');

  if (!escribeI && !escribeH && !escribeJ) {
    return json_({ ok: false, error: 'nada que escribir' });
  }

  // Lista blanca: nunca se pasa el input del cliente a setValue.
  var recibido = null;
  if (escribeI) {
    var r = cuerpo.recibido === null ? '' : String(cuerpo.recibido);
    if (r !== RECIBIDO_SI && r !== '') {
      return json_({ ok: false, error: 'recibido invalido' });
    }
    recibido = r;
  }

  var comentario = null;
  if (escribeH) {
    var c = cuerpo.comentario === null ? '' : String(cuerpo.comentario);
    comentario = c.slice(0, MAX_COMENTARIO);
  }

  var ocultar = null;
  if (escribeJ) {
    var o = cuerpo.ocultar === null ? '' : String(cuerpo.ocultar);
    if (o !== RECIBIDO_SI && o !== '') {
      return json_({ ok: false, error: 'ocultar invalido' });
    }
    ocultar = o;
  }

  // Dos personas marcando a la vez no deben pisarse.
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (recibido !== null) hoja.getRange(fila, COL_RECIBIDO).setValue(recibido);
    if (comentario !== null) hoja.getRange(fila, COL_COMENTARIO).setValue(comentario);
    if (ocultar !== null) hoja.getRange(fila, COL_OCULTAR).setValue(ocultar);
  } finally {
    lock.releaseLock();
  }

  // Se devuelve la fila YA escrita para que el front actualice sin recargar.
  var filaLeida = hoja.getRange(fila, 1, 1, ULTIMA_COLUMNA).getValues()[0];
  var actualizada = leerFila_(fila, filaLeida, 0, leerLinks_(hoja, fila, 1)[0]);
  if (comentario !== null) actualizada.comentario = comentario;
  if (recibido !== null) actualizada.recibido = recibido === RECIBIDO_SI;
  if (ocultar !== null) actualizada.ocultar = ocultar === RECIBIDO_SI;

  return json_({ ok: true, fila: actualizada });
}