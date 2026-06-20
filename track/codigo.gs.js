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
var HEADERS = ['Timestamp', 'Fecha', 'Agente ID', 'Agente Nombre', 'Campaña', 'Descripción', 'Bloques', 'Horas'];

function doOptions(e) {
  // Responder a solicitudes preflight CORS desde el navegador
  return jsonResponse({ ok: true });
}

function doPost(e) {
  try {
    Logger.log('doPost llamado. e.postData: ' + JSON.stringify(e.postData));
    Logger.log('e.parameter: ' + JSON.stringify(e.parameter));
    
    var body = parseRequestBody_(e);
    Logger.log('Cuerpo parseado: ' + JSON.stringify(body));
    
    if (!body) {
      return jsonResponse({ ok: false, error: 'no-body', detail: 'No se pudo leer el cuerpo de la petición' });
    }
    
    if (body.token !== SECRET_TOKEN) {
      Logger.log('Token inválido. Recibido: ' + body.token + ' | Esperado: ' + SECRET_TOKEN);
      return jsonResponse({ ok: false, error: 'unauthorized', detail: 'Token no coincide' });
    }

    var r = body.record || {};
    Logger.log('Registro a guardar: ' + JSON.stringify(r));
    
    var sheet = getDatosSheet_();
    if (!sheet) {
      return jsonResponse({ ok: false, error: 'sheet not found: ' + SHEET_NAME });
    }

    sheet.appendRow([
      r.timestamp || new Date().toISOString(),
      r.fecha || '',
      String(r.agenteId || ''),
      r.agenteNombre || '',
      r.campana || '',
      r.descripcion || '',
      r.bloquesTexto || '',
      parseFloat(r.horas) || 0
    ]);

    Logger.log('Fila guardada exitosamente en hoja: ' + SHEET_NAME);
    return jsonResponse({ ok: true, message: 'Registro guardado correctamente', rows: sheet.getLastRow() });
  } catch (err) {
    Logger.log('Error en doPost: ' + String(err) + ' | Stack: ' + err.stack);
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
  if (!e) {
    Logger.log('parseRequestBody_: e es null');
    return null;
  }

  // Para peticiones form-urlencoded (como las envía el HTML), 
  // los parámetros están en e.parameter
  if (e.parameter && e.parameter.payload) {
    try {
      var parsed = JSON.parse(e.parameter.payload);
      Logger.log('parseRequestBody_: parseado desde e.parameter.payload');
      return parsed;
    } catch (err) {
      Logger.log('Error parseando e.parameter.payload: ' + err);
    }
  }

  // Para peticiones JSON directas
  if (e.postData && e.postData.contents) {
    try {
      var parsed = JSON.parse(e.postData.contents);
      Logger.log('parseRequestBody_: parseado desde e.postData.contents');
      return parsed;
    } catch (err) {
      Logger.log('Error parseando e.postData.contents: ' + err);
    }
  }

  Logger.log('parseRequestBody_: no se encontró cuerpo válido');
  Logger.log('e.postData: ' + JSON.stringify(e.postData));
  Logger.log('e.parameter: ' + JSON.stringify(e.parameter));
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
  var output = ContentService.createTextOutput(JSON.stringify(obj));
  output.setMimeType(ContentService.MimeType.JSON);
  // Headers CORS para permitir peticiones desde el navegador
  try {
    output.setHeader('Access-Control-Allow-Origin', '*');
    output.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    output.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  } catch (e) {
    // Si setHeader no está disponible en este contexto, continuar
    // Google Apps Script a veces agrega CORS automáticamente en despliegues web
  }
  return output;
}
