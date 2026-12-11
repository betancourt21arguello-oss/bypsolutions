/**
 * Sincronizacion de headmount -> Google Sheets
 * ============================================================================
 *
 * Lee public.v_headmount_envios de Supabase y refleja la decision del
 * supervisor (portal-app > Onboarding > Aprobar) en dos hojas:
 *
 *   - 'datos'  : decision = 'enviar'  (headmount en comodato)
 *                Incluye la columna "Modo de envio":
 *                  - Cobro a destino (se paga al recibir)
 *                  - Envio con gasto pagado (se paga al enviar)
 *   - 'ventas' : decision = 'vender'  (headmount vendido)
 *   - 'propio' (ya tiene headmount): NO escribe en ninguna hoja.
 *
 * La sincronizacion es AUTORITATIVA e idempotente: en cada corrida compara la
 * hoja contra Supabase y
 *   - agrega a quien falte,
 *   - actualiza los datos de quien ya esta (incluye cambio de modo de envio),
 *   - mueve de hoja si la decision cambio (vender <-> enviar),
 *   - quita de la hoja a quien ya no corresponde (p. ej. decision Cambiada a
 *     "propio"), pero SOLO si la fila no tiene datos manuales (guia, estatus,
 *     tracking...) para no borrar trabajo del equipo.
 *
 * Configuracion (una sola vez):
 *   1. Editar setSecretsOnce() con la URL y la SERVICE_ROLE key y ejecutarlo.
 *   2. Menu "Sync headmount" > "Activar auto-sync (cada 5 min)".
 *
 * Con el auto-sync activado la hoja se actualiza sola; no hay que pulsar nada
 * despues de aprobar en el portal.
 */

var SHEET_DATOS = 'datos';
var SHEET_VENTAS = 'ventas';

var SHIPPING_LABEL = {
  cobro_destino: 'Cobro a destino (se paga al recibir)',
  envio_pagado: 'Envio con gasto pagado (se paga al enviar)'
};

/**
 * Layout de la hoja 'datos'. `col` = columna de la vista v_headmount_envios.
 * `col: null` = columna manual (el script NUNCA la sobrescribe ni la borra).
 * '__shipping' = etiqueta legible de shipping_mode.
 */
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
  { header: 'Guia PDF', col: null },
  { header: 'Modo de envio', col: '__shipping' }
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

/** Lee TODAS las decisiones de la vista (paginado). */
function fetchDecisiones_() {
  var cfg = getProps_();
  if (!cfg.url || !cfg.key) {
    throw new Error(
      'Faltan las credenciales. Edita y ejecuta setSecretsOnce() una vez.'
    );
  }

  var select = [
    'recruit_id',
    'decision',
    'shipping_mode',
    'decided_at',
    'full_name',
    'id_number',
    'whatsapp',
    'address',
    'estado',
    'municipio',
    'parroquia',
    'zoom_office'
  ].join(',');

  var pageSize = 1000;
  var offset = 0;
  var all = [];

  while (true) {
    var params =
      '?select=' + encodeURIComponent(select) +
      '&order=decided_at.asc' +
      '&limit=' + pageSize +
      '&offset=' + offset;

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
        'Falta ejecutar la migracion en Supabase ' +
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

/** Valor de una celda segun el layout, a partir de una fila de la vista. */
function valueFor_(item, row) {
  if (!item.col) return null; // manual: lo conserva el llamante
  if (item.col === '__shipping') {
    return SHIPPING_LABEL[row.shipping_mode] || '';
  }
  var v = row[item.col];
  return v === null || v === undefined ? '' : v;
}

function syncRecruits() {
  try {
    var rows = fetchDecisiones_();

    var enviar = rows.filter(function (r) {
      return r.decision === 'enviar';
    });
    var vender = rows.filter(function (r) {
      return r.decision === 'vender';
    });

    var datos = syncHoja_(SHEET_DATOS, DATOS_LAYOUT, enviar);
    var ventas = syncHoja_(SHEET_VENTAS, VENTAS_LAYOUT, vender);

    notify_(
      'Sincronizacion completada ✅\n' +
      'Hoja datos: ' + datos + ' filas.\n' +
      'Hoja ventas: ' + ventas + ' filas.'
    );
  } catch (err) {
    Logger.log('ERROR: ' + err.message);
    notify_('Error en la sincronizacion ❌\n' + err.message);
    throw err;
  }
}

/** Wrapper con el ancho real de la hoja para limpiar/reescribir. */
function syncHoja_(sheetName, layout, expected) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);

  var width = layout.length;
  var headerRow = sheet.getRange(1, 1, 1, width).getValues()[0];
  var headersOk = headerRow.every(function (h, i) {
    return String(h) === layout[i].header;
  });
  if (!headersOk) {
    sheet.getRange(1, 1, 1, width).setValues([
      layout.map(function (item) {
        return item.header;
      })
    ]);
    sheet.getRange(1, 1, 1, width).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }

  var lastRow = sheet.getLastRow();
  var lastCol = Math.max(sheet.getLastColumn(), width);
  var actuales = lastRow > 1
    ? sheet.getRange(2, 1, lastRow - 1, lastCol).getValues()
    : [];

  var porClave = {};
  actuales.forEach(function (row, idx) {
    var k = normalizeKey_(row[1], row[2]);
    if (k && porClave[k] === undefined) porClave[k] = idx;
  });

  var salida = [];
  var consumidas = {};

  expected.forEach(function (r) {
    var k = normalizeKey_(r.id_number, r.whatsapp);
    var previa = null;
    if (k && porClave[k] !== undefined && !consumidas[k]) {
      previa = actuales[porClave[k]];
      consumidas[k] = true;
    }

    var values = new Array(lastCol);
    for (var i = 0; i < lastCol; i++) {
      var item = layout[i];
      if (item) {
        if (item.col) {
          values[i] = valueFor_(item, r);
        } else {
          values[i] = previa ? previa[i] : '';
        }
      } else {
        values[i] = previa ? previa[i] : '';
      }
    }
    salida.push(values);
  });

  actuales.forEach(function (row) {
    var k = normalizeKey_(row[1], row[2]);
    if (k && consumidas[k]) return;
    var tieneManual = false;
    for (var i = 0; i < lastCol; i++) {
      var item = layout[i];
      if (item && item.col) continue; // columna de datos: no cuenta
      if (String(row[i] || '').trim() !== '') {
        tieneManual = true;
        break;
      }
    }
    if (tieneManual) salida.push(row);
  });

  if (actuales.length > 0) {
    sheet.getRange(2, 1, actuales.length, lastCol).clearContent();
  }
  if (salida.length > 0) {
    sheet.getRange(2, 1, salida.length, lastCol).setValues(salida);
  }
  // Si quedaron filas fisicas vacias al final, se eliminan para que la hoja
  // quede limpia (los datos ya se reescribieron arriba).
  if (salida.length < actuales.length && typeof sheet.deleteRows === 'function') {
    try {
      sheet.deleteRows(salida.length + 2, actuales.length - salida.length);
    } catch (e) {
      Logger.log('No se pudieron borrar filas vacias: ' + e.message);
    }
  }

  return salida.length;
}

/**
 * Ejecutar UNA sola vez con tus credenciales reales.
 *
 * IMPORTANTE: usa la service_role key (no la anon). No la compartas ni la
 * dejes escrita en el repositorio.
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
    SpreadsheetApp.getUi().alert(
      '✅ Credenciales guardadas. Ya puedes usar "Sync headmount" > "Sincronizar ahora".'
    );
  } catch (e) {
    Logger.log('✅ Credenciales guardadas.');
  }
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Sync headmount')
    .addItem('Sincronizar ahora', 'syncRecruits')
    .addSeparator()
    .addItem('Activar auto-sync (cada 5 min)', 'installTrigger')
    .addItem('Desactivar auto-sync', 'uninstallTrigger')
    .addToUi();
}

function installTrigger() {
  uninstallTrigger();
  ScriptApp.newTrigger('syncRecruits').timeBased().everyMinutes(5).create();
  notify_('Auto-sync activado: la hoja se actualizara sola cada 5 minutos. 🔁');
}

function uninstallTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncRecruits') {
      ScriptApp.deleteTrigger(t);
    }
  });
  Logger.log('Triggers de syncRecruits eliminados.');
}

/**
 * (Opcional) Endpoint para que Supabase avise al instante al marcar una
 * decision. Si mas adelante se configura un webhook de base de datos que haga
 * POST a la URL de este script publicado como aplicacion web, la hoja se
 * actualiza en segundos en vez de esperar el ciclo de 5 minutos.
 */
function doPost(e) {
  try {
    syncRecruits();
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err && err.message || err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
