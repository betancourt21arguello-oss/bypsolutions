// =============================================================================
// GOOGLE APPS SCRIPT — pegar SOLO esto en el editor (Archivo > Código.gs)
// NO pegues código de index.html aquí (document, fetch, etc. rompen el script)
// =============================================================================
// Despliegue: Implementar > Nueva implementación > Aplicación web
//   Ejecutar como: Yo  |  Quién tiene acceso: Cualquiera
// Copia la URL .../exec en APPS_SCRIPT_URL de index.html
// =============================================================================

var SECRET_TOKEN = 'betancourt-y-paez_token_2026';
var SPREADSHEET_ID = '1hJY9gQPYGihwvOr5V-pU56gP2TjTJTfU1DOb1EK1emI';
var SHEET_NAME = 'Datos';
var HEADERS = ['Timestamp', 'Fecha', 'Agente ID', 'Agente Nombre', 'Descripción', 'Bloques', 'Horas'];

function doPost(e) {
  try {
    var body = parseRequestBody_(e);
    if (!body || body.token !== SECRET_TOKEN) {
      return jsonResponse({ ok: false, error: 'unauthorized' });
    }

    var r = body.record || {};
    var sheet = getDatosSheet_();
    if (!sheet) {
      return jsonResponse({ ok: false, error: 'sheet not found: ' + SHEET_NAME });
    }

    sheet.appendRow([
      r.timestamp || new Date().toISOString(),
      r.fecha || '',
      String(r.agenteId || ''),
      r.agenteNombre || '',
      r.descripcion || '',
      r.bloquesTexto || '',
      parseFloat(r.horas) || 0
    ]);

    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doGet() {
  var sheet = getDatosSheet_();
  return jsonResponse({
    ok: true,
    message: 'ByP Sheet writer online',
    sheet: SHEET_NAME,
    sheetFound: !!sheet,
    lastRow: sheet ? sheet.getLastRow() : 0
  });
}

/** Ejecuta esto desde el editor (▶) para probar sin el formulario web */
function testWrite() {
  var result = doPost({
    postData: {
      contents: JSON.stringify({
        token: SECRET_TOKEN,
        record: {
          timestamp: new Date().toISOString(),
          fecha: '19/06/2026',
          agenteId: 'TEST',
          agenteNombre: 'Prueba Apps Script',
          descripcion: 'Registro de prueba manual',
          bloquesTexto: 'B1: 9:00 AM - 5:00 PM',
          horas: 8
        }
      })
    }
  });
  Logger.log(result.getContent());
}

function parseRequestBody_(e) {
  if (!e) return null;

  if (e.postData && e.postData.contents) {
    return JSON.parse(e.postData.contents);
  }

  if (e.parameter && e.parameter.payload) {
    return JSON.parse(e.parameter.payload);
  }

  return null;
}

function getDatosSheet_() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) return null;

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
  }

  return sheet;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
