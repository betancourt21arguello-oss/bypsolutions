// Despliega este archivo en Google Apps Script como Web App:
// Ejecutar como: yo | Quién tiene acceso: cualquiera
// Copia la URL /exec en APPS_SCRIPT_URL de index.html

var SECRET_TOKEN = 'betancourt-y-paez_token_2026';
var SPREADSHEET_ID = '1hJY9gQPYGihwvOr5V-pU56gP2TjTJTfU1DOb1EK1emI';
var SHEET_NAME = 'Datos';

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (!body || body.token !== SECRET_TOKEN) {
      return jsonResponse({ ok: false, error: 'unauthorized' });
    }

    var r = body.record || {};
    var sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
    if (!sheet) {
      return jsonResponse({ ok: false, error: 'sheet not found' });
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
  return jsonResponse({ ok: true, message: 'ByP Sheet writer online' });
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
