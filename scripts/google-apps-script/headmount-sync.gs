/**
 * Sincronizacion de headmount -> Google Sheets.
 *
 * Lee la vista public.v_headmount_envios de Supabase y escribe:
 *   - hoja 'datos'  : decision = 'enviar' (headmount en comodato)
 *   - hoja 'ventas' : decision = 'vender' (headmount vendido)
 *
 * La decision la marca el supervisor desde el portal (portal-app > Onboarding >
 * Aprobar). Este script solo la refleja: al marcar "Enviar headmount" la
 * persona aparece en 'datos'; al marcar "Vender headmount", en 'ventas';
 * "Ya tiene headmount" no escribe en ninguna hoja.
 *
 * Configuracion (una sola vez): editar y ejecutar setSecretsOnce().
 * Auto-sync: menu "Sincronizar ahora" > Activar auto-sync (cada 10 min).
 */

var SHEET_DATOS = 'datos';
var SHEET_VENTAS = 'ventas';

// Columnas que se llenan desde Supabase (mapeadas por nombre de columna).
var SUPABASE_COLUMNS = [
  'full_name',    // Nombre y Apellido
  'id_number',    // Cedula
  'whatsapp',     // Telefono
  'address',      // Direccion General
  'estado',       // Estado
  'municipio',    // Municipio
  'parroquia',    // Parroquia
  'zoom_office'   // Oficina de retiro ZOOM
];

// 'datos' conserva las columnas manuales de seguimiento del envio.
var DATOS_HEADERS = [
  'Nombre y Apellido', 'Cedula', 'Telefono', 'Guia', 'Estatus de pago',
  'Estatus de entrega', 'Direccion General', 'Estado', 'Municipio',
  'Parroquia', 'Oficina de retiro ZOOM', 'Link de tracking',
  'Fecha de Envio', 'Guia PDF'
];

// Indices (0-based) de cada columna de Supabase dentro de la fila de 'datos'.
var DATOS_LAYOUT = [
  { header: 'Nombre y Apellido', col: 'full_name' },
  { header: 'Cedula', col: 'id_number' },
  { header: 'Telefono', col: 'whatsapp' },
  { header: 'Guia', col: null },
  { header: 'Estatus de pago', col: null },
  { header: 'Estatus de entrega', col: null },
  { header: 'Direccion General', col: 'address' },
  { header: 'Estado', col: 'estado' },
  { header: 'Municipio', col: 'municipio' },
  { header: 'Parroquia', col: 'parroquia' },
  { header: 'Oficina de retiro ZOOM', col: 'zoom_office' },
  { header: 'Link de tracking', col: null },
  { header: 'Fecha de Envio', col: null },
  { header: 'Guia PDF', col: null }
];

var VENTAS_HEADERS = [
  'Nombre y Apellido', 'Cedula', 'Telefono', 'Direccion General', 'Estado',
  'Municipio', 'Parroquia', 'Oficina de retiro ZOOM'
];

var VENTAS_LAYOUT = [
  { header: 'Nombre y Apellido', col: 'full_name' },
  { header: 'Cedula', col: 'id_number' },
  { header: 'Telefono', col: 'whatsapp' },
  { header: 'Direccion General', col: 'address' },
  { header: 'Estado', col: 'estado' },
  { header: 'Municipio', col: 'municipio' },
  { header: 'Parroquia', col: 'parroquia' },
  { header: 'Oficina de retiro ZOOM', col: 'zoom_office' }
];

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

/** Lee de la vista las decisiones nuevas de un tipo ('enviar' | 'vender'). */
function fetchDecisiones_(decision, fromDecidedAt) {
  var cfg = getProps_();
  if (!cfg.url || !cfg.key) {
    throw new Error(
      'Faltan las credenciales. Edita y ejecuta setSecretsOnce() una vez.'
    );
  }

  var select = SUPABASE_COLUMNS.concat(['decided_at']).join(',');
  var pageSize = 1000;
  var offset = 0;
  var all = [];

  while (true) {
    var params =
      '?select=' + encodeURIComponent(select) +
      '&decision=eq.' + encodeURIComponent(decision) +
      '&order=decided_at.asc' +
      '&limit=' + pageSize +
      '&offset=' + offset;

    if (fromDecidedAt) {
      // gte (no gt): decided_at se repite si dos personas se aprueban en el
      // mismo instante; el dedupe por cedula+telefono evita duplicados.
      params += '&decided_at=gte.' + encodeURIComponent(fromDecidedAt);
    }

    var resp = UrlFetchApp.fetch(cfg.url + '/rest/v1/v_headmount_envios' + params, {
      method: 'get',
      headers: {
        'apikey': cfg.key,
        'Authorization': 'Bearer ' + cfg.key
      },
      muteHttpExceptions: true
    });

    var code = resp.getResponseCode();
    var text = resp.getContentText();

    if (code === 400 && /relation|does not exist|column/i.test(text)) {
      throw new Error(
        'Falta ejecutar la migración en Supabase ' +
        '(20261212000001_onboarding_headmount.sql). Detalle: ' +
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

function normalizeKey_(cedula, telefono) {
  var c = (cedula || '').toString().toUpperCase().replace(/[\s.\-\/]/g, '');
  var t = (telefono || '').toString().replace(/[\s\-()]/g, '');
  if (!c && !t) return null;
  return c + '|' + t;
}

function ensureSheet_(sheetName, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);

  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  var headerValues = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  if (headerValues[0] !== headers[0]) {
    sheet
      .getRange(1, 1, 1, headers.length)
      .setValues([headers])
      .setFontWeight('bold');
    sheet.setFrozenRows(1);
  }

  return sheet;
}

/** Sincroniza una hoja con las decisiones de un tipo. */
function syncSheet_(sheetName, decision, headers, layout, watermarkProperty) {
  var p = PropertiesService.getScriptProperties();
  var sheet = ensureSheet_(sheetName, headers);
  var width = layout.length;

  // 1. Claves ya presentes (cedula + telefono).
  var lastRow = Math.max(sheet.getLastRow(), 1);
  var existing = [];
  if (lastRow > 1) {
    existing = sheet.getRange(2, 1, lastRow - 1, width).getValues();
  }

  var seen = {};
  existing.forEach(function (r) {
    var k = normalizeKey_(r[1], r[2]);
    if (k) seen[k] = true;
  });

  // 2. Fetch de lo nuevo.
  var watermark = p.getProperty(watermarkProperty) || '';
  var rows = fetchDecisiones_(decision, watermark || null);
  if (rows.length === 0) return 0;

  // 3. Mapear y filtrar duplicados.
  var newRows = [];
  var maxDecidedAt = watermark;

  rows.forEach(function (r) {
    if (
      r.decided_at &&
      (!maxDecidedAt || String(r.decided_at) > String(maxDecidedAt))
    ) {
      maxDecidedAt = String(r.decided_at);
    }

    var k = normalizeKey_(r.id_number, r.whatsapp);
    if (k && seen[k]) return; // ya está en la hoja
    if (k) seen[k] = true;    // evita duplicados dentro del lote

    newRows.push(
      layout.map(function (item) {
        if (!item.col) return '';
        var v = r[item.col];
        return v === null || v === undefined ? '' : v;
      })
    );
  });

  // 4. Escribir en bloque al final.
  if (newRows.length > 0) {
    sheet.getRange(lastRow + 1, 1, newRows.length, width).setValues(newRows);
  }
  if (maxDecidedAt) {
    p.setProperty(watermarkProperty, maxDecidedAt);
  }

  return newRows.length;
}

function syncRecruits() {
  try {
    var agregadosDatos = syncSheet_(
      SHEET_DATOS,
      'enviar',
      DATOS_HEADERS,
      DATOS_LAYOUT,
      'LAST_SYNC_DATOS_DECIDED_AT'
    );
    var agregadosVentas = syncSheet_(
      SHEET_VENTAS,
      'vender',
      VENTAS_HEADERS,
      VENTAS_LAYOUT,
      'LAST_SYNC_VENTAS_DECIDED_AT'
    );

    notify_(
      'Sincronización completada ✅\n' +
      'Hoja datos: ' + agregadosDatos + ' nuevos.\n' +
      'Hoja ventas: ' + agregadosVentas + ' nuevos.'
    );
    Logger.log(
      'datos: ' + agregadosDatos + ' nuevos. ventas: ' + agregadosVentas + ' nuevos.'
    );
  } catch (err) {
    Logger.log('ERROR: ' + err.message);
    notify_('Error en la sincronización ❌\n' + err.message);
    throw err;
  }
}

/**
 * Ejecutar UNA sola vez con las credenciales reales y despues vaciar.
 */
function setSecretsOnce() {
  var p = PropertiesService.getScriptProperties();

  var supabaseUrl = 'https://gqairkxdsezjodrlvsue.supabase.co';
  var supabaseKey = 'PEGAR_AQUI_LA_SERVICE_ROLE_KEY';

  p.setProperties({
    'SUPABASE_URL': supabaseUrl,
    'SUPABASE_SERVICE_ROLE_KEY': supabaseKey
  });

  try {
    SpreadsheetApp.getUi().alert('✅ Credenciales guardadas correctamente. Ya puedes sincronizar.');
  } catch (e) {
    Logger.log('✅ Credenciales guardadas correctamente. Ya puedes sincronizar.');
  }
}

/** Limpia los watermarks para volver a sincronizar desde cero (no borra filas). */
function resetWatermarks() {
  var p = PropertiesService.getScriptProperties();
  p.deleteProperty('LAST_SYNC_DATOS_DECIDED_AT');
  p.deleteProperty('LAST_SYNC_VENTAS_DECIDED_AT');
  notify_('Watermarks reiniciados. La próxima sincronización relee todo.');
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🔁 Sincronizar ahora')
    .addItem('Sincronizar ahora', 'syncRecruits')
    .addSeparator()
    .addItem('Activar auto-sync (cada 10 min)', 'installTrigger')
    .addItem('Desactivar auto-sync', 'uninstallTrigger')
    .addSeparator()
    .addItem('Reiniciar watermarks', 'resetWatermarks')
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
