var SHEET_NAME = 'datos';

// Mapeo columna hoja (A..K) -> columna Supabase. null = columna manual.
var SHEET_COLUMNS = [
  'full_name',    // A: Nombre y Apellido
  'id_number',    // B: Cedula
  'whatsapp',     // C: Telefono
  null,           // D: Guia (manual)
  null,           // E: Estatus de pago (manual)
  null,           // F: Estatus de entrega (manual)
  'address',      // G: Direccion General
  'estado',       // H: Estado
  'municipio',    // I: Municipio
  'parroquia',    // J: Parroquia
  'zoom_office'   // K: Oficina de retiro ZOOM
];

var HEADERS = [
  'Nombre y Apellido', 'Cedula', 'Telefono', 'Guia', 'Estatus de pago',
  'Estatus de entrega', 'Direccion General', 'Estado', 'Municipio',
  'Parroquia', 'Oficina de retiro ZOOM', 'Link de tracking',
  'Fecha de Envio', 'Guia PDF'
];

// ------------------------------------------------------------------
// CONFIGURACIÓN: ejecuta esta función UNA sola vez, con tus datos.
// ------------------------------------------------------------------
function setSecretsOnce() {
  var p = PropertiesService.getScriptProperties();
  p.setProperty('SUPABASE_URL', 'https://TU-PROYECTO.supabase.co');
  p.setProperty('SUPABASE_SERVICE_ROLE_KEY', 'PEGA_AQUI_TU_SERVICE_ROLE_KEY');
  Logger.log('✓ Credenciales guardadas. Borra o vacía esta función después.');
}

function getProps_() {
  var p = PropertiesService.getScriptProperties();
  return {
    url: (p.getProperty('SUPABASE_URL') || '').replace(/\/+$/, ''),
    key: p.getProperty('SUPABASE_SERVICE_ROLE_KEY') || ''
  };
}

function notify_(msg) {
  try {
    SpreadsheetApp.getUi().alert(msg);
  } catch (e) {
    Logger.log(msg);
  }
}

// ------------------------------------------------------------------
// Fetch paginado desde Supabase (PostgREST)
// ------------------------------------------------------------------
function fetchRecruits_(fromAccountCreatedAt) {
  var cfg = getProps_();
  if (!cfg.url || !cfg.key) {
    throw new Error(
      'Faltan las credenciales. Edita y ejecuta setSecretsOnce() una vez.'
    );
  }

  var select =
    'full_name,id_number,whatsapp,address,estado,municipio,' +
    'parroquia,zoom_office,empowerlink_account_created_at';

  var pageSize = 1000;
  var offset = 0;
  var all = [];

  while (true) {
    var params =
      '?select=' + encodeURIComponent(select) +
      '&empowerlink_account_created_at=not.is.null' +
      '&order=empowerlink_account_created_at.asc' +
      '&limit=' + pageSize +
      '&offset=' + offset;

    if (fromAccountCreatedAt) {
      params += '&empowerlink_account_created_at=gte.' + encodeURIComponent(fromAccountCreatedAt);
    }

    var resp = UrlFetchApp.fetch(cfg.url + '/rest/v1/recruits' + params, {
      method: 'get',
      headers: {
        'apikey': cfg.key,
        'Authorization': 'Bearer ' + cfg.key
      },
      muteHttpExceptions: true
    });

    var code = resp.getResponseCode();
    var text = resp.getContentText();

    if (code === 400 && /column|does not exist/i.test(text)) {
      throw new Error(
        'Falta ejecutar la migración en Supabase ' +
        '(20240101000044_empowerlink_registration_queue.sql). Detalle: ' +
        text.slice(0, 300)
      );
    }
    if (code >= 300) {
      throw new Error('Error Supabase HTTP ' + code + ': ' + text.slice(0, 300));
    }

    var rows = JSON.parse(text);
    if (!Array.isArray(rows) || rows.length === 0) break;

    all = all.concat(rows);
    if (rows.length < pageSize) break;
    offset += pageSize;
  }

  return all;
}

// ------------------------------------------------------------------
// Clave de dedupe: Cédula + Teléfono normalizados
// ------------------------------------------------------------------
function normalizeKey_(cedula, telefono) {
  var c = (cedula || '').toString().toUpperCase().replace(/[\s.\-\/]/g, '');
  var t = (telefono || '').toString().replace(/[\s\-()]/g, '');
  if (!c && !t) return null;
  return c + '|' + t;
}

function ensureSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }

  var headerValues = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  if (headerValues[0] !== 'Nombre y Apellido') {
    sheet
      .getRange(1, 1, 1, HEADERS.length)
      .setValues([HEADERS])
      .setFontWeight('bold');
    sheet.setFrozenRows(1);
  }

  return sheet;
}

// ------------------------------------------------------------------
// Sincronización principal
// ------------------------------------------------------------------
function syncRecruits() {
  try {
    var p = PropertiesService.getScriptProperties();
    var sheet = ensureSheet_();

    // 1. Leer filas existentes y armar el set de claves ya presentes.
    var lastRow = Math.max(sheet.getLastRow(), 1);
    var existing = [];
    if (lastRow > 1) {
      existing = sheet.getRange(2, 1, lastRow - 1, 11).getValues(); // B=1, C=2
    }

    var seen = {};
    existing.forEach(function (r) {
      var k = normalizeKey_(r[1], r[2]);
      if (k) seen[k] = true;
    });

// 2. Fetch solo cuentas creadas por EmpowerLink; usa gte para no perder timestamps iguales.
    var watermark = p.getProperty('LAST_SYNC_EMPOWERLINK_ACCOUNT_CREATED_AT') || '';
    var rows = fetchRecruits_(watermark || null);

    if (rows.length === 0) {
      notify_('Sincronización completada ✅\nNo hay registros nuevos que agregar.');
      return;
    }

    // 3. Mapear y filtrar duplicados.
    var newRows = [];
    var maxAccountCreatedAt = watermark;

    rows.forEach(function (r) {
      if (
        r.empowerlink_account_created_at &&
        (!maxAccountCreatedAt || String(r.empowerlink_account_created_at) > String(maxAccountCreatedAt))
      ) {
        maxAccountCreatedAt = String(r.empowerlink_account_created_at);
      }

      var k = normalizeKey_(r.id_number, r.whatsapp);
      if (k && seen[k]) return; // ya está en la hoja
      if (k) seen[k] = true;    // evita duplicados dentro del lote

      var row = SHEET_COLUMNS.map(function (col) {
        if (!col) return '';
        var v = r[col];
        return v === null || v === undefined ? '' : v;
      });
      newRows.push(row);
    });

    // 4. Escribir en bloque al final de la hoja.
    if (newRows.length > 0) {
      sheet.getRange(lastRow + 1, 1, newRows.length, 11).setValues(newRows);
    }
    if (maxAccountCreatedAt) {
      p.setProperty('LAST_SYNC_EMPOWERLINK_ACCOUNT_CREATED_AT', maxAccountCreatedAt);
    }

    notify_(
      'Sincronización completada ✅\n' +
      'Se agregaron ' + newRows.length + ' registros nuevos.'
    );
    Logger.log('Agregados ' + newRows.length + ' registros nuevos. Total leídos: ' + rows.length);
  } catch (err) {
    Logger.log('ERROR: ' + err.message);
    notify_('Error en la sincronización ❌\n' + err.message);
    throw err;
  }
}

// ============================================================================
// Track page — Guardar registros de actividad en Google Sheets
// Endpoint web app: doPost recibe { token, record } y escribe una fila.
// ============================================================================

var TRACK_SHEET_ID = '1hJY9gQPYGihwvOr5V-pU56gP2TjTJTfU1DOb1EK1emI';
var TRACK_SHEET_NAME = 'Registros';
var TRACK_TOKEN_PROPERTY = 'TRACK_APPS_SCRIPT_TOKEN';

function trackToken_() {
  return PropertiesService.getScriptProperties().getProperty(TRACK_TOKEN_PROPERTY) || '';
}

function trackTokenValido_(candidato) {
  var t = trackToken_();
  if (!t) return false;
  if (!candidato) return false;
  return String(candidato) === t;
}

function trackJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Configura el token. EJECUTAR UNA SOLA VEZ desde el editor y después borrar.
 * El token debe coincidir con VITE_GOOGLE_APPS_SCRIPT_TOKEN del .env.
 */
function setTrackTokenOnce() {
  PropertiesService.getScriptProperties().setProperty(TRACK_TOKEN_PROPERTY, 'betancourt-y-paez_token_2026');
  Logger.log('✓ Token de track guardado. Borra o vacía setTrackTokenOnce() ahora.');
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (!trackTokenValido_(params.token)) {
    return trackJson_({ ok: false, error: 'token invalido' });
  }
  return trackJson_({ ok: true, message: 'track endpoint activo' });
}

function doPost(e) {
  var params = (e && e.parameter) || {};
  var cuerpo = {};
  if (params.payload) {
    try {
      cuerpo = JSON.parse(params.payload);
    } catch (err) {
      return trackJson_({ ok: false, error: 'json invalido' });
    }
  }

  if (!trackTokenValido_(cuerpo.token)) {
    return trackJson_({ ok: false, error: 'token invalido' });
  }

  var record = cuerpo.record;
  if (!record) {
    return trackJson_({ ok: false, error: 'record requerido' });
  }

  try {
    var ss = SpreadsheetApp.openById(TRACK_SHEET_ID);
    var sheet = ss.getSheetByName(TRACK_SHEET_NAME);
    if (!sheet) {
      sheet = ss.insertSheet(TRACK_SHEET_NAME);
      sheet.appendRow([
        'Timestamp', 'Fecha', 'Agente ID', 'Agente Nombre', 'Campaña',
        'Descripción', 'Bloques', 'Horas', 'Reporte'
      ]);
    }

    sheet.appendRow([
      record.timestamp || '',
      record.fecha || '',
      record.agenteId || '',
      record.agenteNombre || '',
      record.campana || '',
      record.descripcion || '',
      record.bloquesTexto || '',
      record.horas || '',
      record.reporte || ''
    ]);

    return trackJson_({ ok: true });
  } catch (err) {
    return trackJson_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

// ------------------------------------------------------------------
// Menú en la hoja
// ------------------------------------------------------------------
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🔁 Sync Recruits')
    .addItem('Sincronizar ahora', 'syncRecruits')
    .addSeparator()
    .addItem('Activar auto-sync (cada 10 min)', 'installTrigger')
    .addItem('Desactivar auto-sync', 'uninstallTrigger')
    .addToUi();
}

function installTrigger() {
  uninstallTrigger();
  ScriptApp.newTrigger('syncRecruits').timeBased().everyMinutes(10).create();
  notify_('Auto-sync activado: se sincronizará cada 10 minutos. 🔁');
}

function uninstallTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncRecruits') {
      ScriptApp.deleteTrigger(t);
    }
  });
  Logger.log('Triggers de syncRecruits eliminados.');
}