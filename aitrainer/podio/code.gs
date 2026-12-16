/**
 * Google Apps Script para calcular nómina desde Supabase
 * 
 * Requiere configurar en Propiedades del Script (File > Project properties > Script properties):
 * - SUPABASE_URL: URL del proyecto Supabase
 * - SUPABASE_ANON_KEY: Clave anónima de Supabase
 * 
 * Uso: Ejecutar la función main() o configurar un trigger horario
 */

// ==================== CONFIGURACIÓN ====================
function getConfig() {
  const props = PropertiesService.getScriptProperties();
  return {
    supabaseUrl: props.getProperty('SUPABASE_URL'),
    supabaseAnonKey: props.getProperty('SUPABASE_ANON_KEY'),
    sheetName: props.getProperty('SHEET_NAME') || 'Nómina',
    spreadsheetId: props.getProperty('SPREADSHEET_ID')
  };
}

// ==================== TARIFAS Y CONSTANTES ====================
// Vigentes desde 2026-12 (spec: aitrainer/podio/src/utils/tarifas.ts).
const TARIFA_BASE = 2.0;        // Tier 1: 1-99h
const TARIFA_RACHA = 2.5;       // Tier 1: 100h (las 100h completas se pagan a $2.50)
const TARIFA_EXCEDENTE = 3.33;  // Tier 1: cada hora después de 100h

const TARIFA_T2_1 = 2.0;  // Tier 2: 1-50h
const TARIFA_T2_2 = 2.5;  // Tier 2: 51-80h
const TARIFA_T2_3 = 3.0;  // Tier 2: 81-100h
const TARIFA_T2_4 = 3.5;  // Tier 2: 101h+ (Pro/Elite conservan $3.50/h)

const META_MENSUAL_HORAS = 100; // Tier 1
const META_T2_HORAS = 101;      // Tier 2: retención (cerrar el mes con 101h+)
const UMBRAL_T2_PRO = 115;      // Tier 2 → Pro/Elite al cerrar el mes (badge)

// ==================== FUNCIÓN PRINCIPAL ====================
function main() {
  try {
    const config = getConfig();
    if (!config.supabaseUrl || !config.supabaseAnonKey) {
      throw new Error('Faltan SUPABASE_URL y/o SUPABASE_ANON_KEY en Propiedades del Script');
    }

    console.log('Iniciando cálculo de nómina...');
    
    // 1. Obtener miembros del equipo
    const members = fetchEquipoMembers(config);
    console.log(`Miembros obtenidos: ${members.length}`);
    
    // 2. Obtener horas del mes actual
    const monthlyHours = fetchMonthlyHours(config);
    console.log(`Registros de horas mensuales: ${monthlyHours.length}`);
    
    // 3. Obtener ajustes manuales
    const ajustes = fetchAjustesManuales(config);
    console.log(`Ajustes manuales: ${ajustes.length}`);

    // 3b. Tier efectivo del mes (podio_tier_mes; vacío si aún no corre el cron)
    const tierEfectivoMap = fetchTierEfectivoMes(config);

    // 3c. Horas aceptadas de TTAI New Codes del mes (solo Tier 0)
    const newCodesMap = fetchNewCodesMes(config);

    // 4. Procesar y calcular nómina
    const nomina = calculateNomina(members, monthlyHours, ajustes, tierEfectivoMap, newCodesMap);
    console.log(`Nómina calculada para ${nomina.length} personas`);
    
    // 5. Exportar a Google Sheets
    if (config.spreadsheetId) {
      exportToSheets(config, nomina);
      console.log('Exportado a Google Sheets correctamente');
    } else {
      console.log('SPREADSHEET_ID no configurado. Resultado:');
      console.log(JSON.stringify(nomina, null, 2));
    }
    
    return nomina;
    
  } catch (error) {
    console.error('Error en main():', error);
    throw error;
  }
}

// ==================== FETCH DESDE SUPABASE ====================
function fetchEquipoMembers(config) {
  const url = `${config.supabaseUrl}/rest/v1/rpc/get_podio_equipo`;
  const response = UrlFetchApp.fetch(url, {
    method: 'POST',
    headers: getHeaders(config),
    payload: JSON.stringify({}),
    muteHttpExceptions: true
  });
  
  checkResponse(response, 'get_podio_equipo');
  const data = JSON.parse(response.getContentText());
  return unwrapRpcResult(data, 'get_podio_equipo');
}

function fetchMonthlyHours(config) {
  const url = `${config.supabaseUrl}/rest/v1/rpc/get_podio_mes`;
  const response = UrlFetchApp.fetch(url, {
    method: 'POST',
    headers: getHeaders(config),
    payload: JSON.stringify({}),
    muteHttpExceptions: true
  });
  
  checkResponse(response, 'get_podio_mes');
  const data = JSON.parse(response.getContentText());
  return unwrapRpcResult(data, 'get_podio_mes');
}

function fetchAjustesManuales(config) {
  const url = `${config.supabaseUrl}/rest/v1/rpc/get_podio_ajustes_manuales`;
  const response = UrlFetchApp.fetch(url, {
    method: 'POST',
    headers: getHeaders(config),
    payload: JSON.stringify({}),
    muteHttpExceptions: true
  });
  
  checkResponse(response, 'get_podio_ajustes_manuales');
  const data = JSON.parse(response.getContentText());
  return unwrapRpcResult(data, 'get_podio_ajustes_manuales');
}

/**
 * Tier EFECTIVO del mes corriente por persona, calculado en Supabase
 * (migración 20261211000000: podio_tier_mes + cron el día 1). Devuelve
 * Map<nombre_normalizado, {tier, rango, ...}>. Si la RPC no existe aún o
 * falla, devuelve Map vacío y el caller cae al tier del roster (member.tier).
 */
function fetchTierEfectivoMes(config) {
  try {
    const d = new Date();
    const mes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const url = `${config.supabaseUrl}/rest/v1/rpc/get_podio_tier_mes`;
    const response = UrlFetchApp.fetch(url, {
      method: 'POST',
      headers: getHeaders(config),
      payload: JSON.stringify({ p_desde: mes, p_hasta: mes }),
      muteHttpExceptions: true
    });
    if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
      console.warn(`get_podio_tier_mes HTTP ${response.getResponseCode()}: usando tier del roster. ${response.getContentText()}`);
      return new Map();
    }
    const rows = unwrapRpcResult(JSON.parse(response.getContentText()), 'get_podio_tier_mes');
    const map = new Map();
    rows.forEach(r => map.set(normalizarNombre(r.nombre), r));
    console.log(`Tier efectivo del mes: ${map.size} filas de podio_tier_mes`);
    return map;
  } catch (e) {
    console.warn('fetchTierEfectivoMes falló, usando tier del roster:', e);
    return new Map();
  }
}

/**
 * Horas ACEPTADAS de TTAI New Codes del mes corriente por persona (solo Tier 0).
 * Fuente: RPC get_podio_new_codes_mes (migración 20261215120000). Devuelve
 * Map<nombre_normalizado, horas>. Si la RPC no existe o falla, Map vacío: el
 * Tier 0 sigue cobrando sus horas normales.
 */
function fetchNewCodesMes(config) {
  const map = new Map();
  try {
    const d = new Date();
    const mes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
    const url = `${config.supabaseUrl}/rest/v1/rpc/get_podio_new_codes_mes`;
    const response = UrlFetchApp.fetch(url, {
      method: 'POST',
      headers: getHeaders(config),
      payload: JSON.stringify({ p_mes: mes }),
      muteHttpExceptions: true
    });
    if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
      console.warn(`get_podio_new_codes_mes HTTP ${response.getResponseCode()}: Tier 0 solo con horas normales. ${response.getContentText()}`);
      return map;
    }
    const rows = JSON.parse(response.getContentText());
    if (!Array.isArray(rows)) return map;
    rows.forEach(r => {
      if (!r || !r.nombre) return;
      const key = normalizarNombre(r.nombre);
      const horas = parseHoras(r.horas_aprobadas_mes);
      if (key) map.set(key, (map.get(key) || 0) + horas);
    });
    console.log(`New Codes del mes: ${rows.length} filas (${map.size} personas)`);
  } catch (e) {
    console.warn('fetchNewCodesMes falló: Tier 0 solo con horas normales:', e);
  }
  return map;
}

/** Normalización espejo de aitrainer/podio/src/utils/racha.ts normalizarNombre. */
function normalizarNombre(n) {
  return String(n || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// ==================== HELPERS HTTP ====================
function getHeaders(config) {
  return {
    'Authorization': `Bearer ${config.supabaseAnonKey}`,
    'apikey': config.supabaseAnonKey,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
  };
}

function checkResponse(response, context) {
  const code = response.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error(`Error HTTP ${code} en ${context}: ${response.getContentText()}`);
  }
}

function unwrapRpcResult(data, rpcName) {
  // Las RPC devuelven jsonb que puede venir como array directo o envuelto en { rpcName: [...] }
  if (Array.isArray(data)) {
    if (data.length > 0 && typeof data[0] === 'object' && data[0] !== null && rpcName in data[0]) {
      return data[0][rpcName] || [];
    }
    return data;
  }
  if (data && typeof data === 'object' && rpcName in data) {
    return data[rpcName] || [];
  }
  return [];
}

// ==================== PARSING Y CÁLCULOS ====================
function parseHoras(valor) {
  if (valor === null || valor === undefined || valor === '') return 0;
  const limpio = String(valor).trim().replace(/\s/g, '').replace(',', '.');
  const n = parseFloat(limpio);
  return isFinite(n) ? n : 0;
}

function getNetHours(horasAprobadas, prevMonth) {
  const horas = parseHoras(horasAprobadas);
  const prev = parseHoras(prevMonth);
  return prev > 0 ? Math.max(0, horas - prev) : horas;
}

function getHorasMes(member, monthlyHoursMap, tier2HorasMap, horasNewCodes) {
  const nombre = member.nombre;

  // Tier 0 (TTAI New Codes): horas = normales (mismo criterio que Tier 1:
  // aprobadas del mes si hay fila en get_podio_mes; si no, acumulado −
  // prev_month) + aceptadas de New Codes del mes. Espejo de utils/horas.ts.
  if (Number(member.tier) === 0) {
    const row = monthlyHoursMap.get(nombre);
    const normales = row && (row.mes_cubierto !== false || row.horas_mes !== undefined)
      ? (row.horas_mes || 0)
      : getNetHours(member.horas_aprobadas, member.prev_month);
    return normales + (parseHoras(horasNewCodes) || 0);
  }

  // Prioridad 1: horas Tier 2 si existe
  if (member.tier === 2 && tier2HorasMap.has(nombre)) {
    return parseHoras(tier2HorasMap.get(nombre));
  }
  
  // Prioridad 2: horas del mes desde get_podio_mes (producción real)
  if (monthlyHoursMap.has(nombre)) {
    const row = monthlyHoursMap.get(nombre);
    if (row.mes_cubierto !== false || row.horas_mes !== undefined) {
      return row.horas_mes || 0;
    }
  }
  
  // Prioridad 3: fallback a horas_aprobadas - prev_month
  return getNetHours(member.horas_aprobadas, member.prev_month);
}

function getTarifaTier2(horas) {
  if (horas <= 0) return 0;
  if (horas <= 50) return TARIFA_T2_1;
  if (horas <= 80) return TARIFA_T2_2;
  if (horas <= 100) return TARIFA_T2_3;
  return TARIFA_T2_4;
}

function calcPago(horasMes, enRacha, tier) {
  const horas = Math.max(0, horasMes);

  // Tier 0 (TTAI New Codes): tarifa plana $2.00/h sobre TODAS las horas del
  // mes (normales + New Codes aceptadas). Sin meta de racha ni excedente.
  if (tier === 0) {
    const pagoTotal = horas * TARIFA_BASE;
    return {
      horas,
      enRacha,
      tier: 0,
      metaAlcanzada: false,
      tarifaBase: TARIFA_BASE,
      horasBase: horas,
      pagoBase: pagoTotal,
      horasExcedente: 0,
      tarifaExcedente: 0,
      pagoExcedente: 0,
      pagoTotal,
      tarifaEfectiva: TARIFA_BASE
    };
  }
  
  if (tier === 2) {
    const tarifa = getTarifaTier2(horas);
    const pagoTotal = horas * tarifa;
    return {
      horas,
      enRacha,
      tier: 2,
      metaAlcanzada: horas >= META_T2_HORAS,
      tarifaBase: tarifa,
      horasBase: horas,
      pagoBase: pagoTotal,
      horasExcedente: 0,
      tarifaExcedente: 0,
      pagoExcedente: 0,
      pagoTotal,
      tarifaEfectiva: tarifa
    };
  }
  
  // Tier 1
  const metaAlcanzada = horas >= META_MENSUAL_HORAS;
  const horasBase = Math.min(horas, META_MENSUAL_HORAS);
  const horasExcedente = Math.max(0, horas - META_MENSUAL_HORAS);
  const tarifaBase = metaAlcanzada ? TARIFA_RACHA : TARIFA_BASE;
  const pagoBase = horasBase * tarifaBase;
  const pagoExcedente = horasExcedente * TARIFA_EXCEDENTE;
  const pagoTotal = pagoBase + pagoExcedente;
  
  return {
    horas,
    enRacha,
    tier: 1,
    metaAlcanzada,
    tarifaBase,
    horasBase,
    pagoBase,
    horasExcedente,
    tarifaExcedente: TARIFA_EXCEDENTE,
    pagoExcedente,
    pagoTotal,
    tarifaEfectiva: horas > 0 ? pagoTotal / horas : 0
  };
}

// ==================== LÓGICA PRINCIPAL DE NÓMINA ====================
function calculateNomina(members, monthlyHours, ajustes, tierEfectivoMap, newCodesMap) {
  // Map<nombre_norm, fila podio_tier_mes> del mes corriente. Vacío si la RPC
  // no existe aún → se usa el tier del roster como fallback.
  tierEfectivoMap = tierEfectivoMap || new Map();
  // Map<nombre_norm, horas> aceptadas de TTAI New Codes del mes (Tier 0).
  newCodesMap = newCodesMap || new Map();

  // Crear maps para lookup rápido
  const monthlyHoursMap = new Map();
  monthlyHours.forEach(row => monthlyHoursMap.set(row.nombre, row));
  
  const tier2HorasMap = new Map();
  members.filter(m => m.tier === 2).forEach(m => {
    if (m.tier2_horas_aprobadas) {
      tier2HorasMap.set(m.nombre, m.tier2_horas_aprobadas);
    }
  });
  
  const ajustesMap = new Map();
  ajustes.forEach(a => ajustesMap.set(a.nombre, a));
  
  // Determinar enRacha (simplificado: se necesitaría fetch de rachas semanales)
  // Por ahora asumimos false; para producción se debería llamar a get_podio_semanal
  const rachaMap = new Map(); // nombre -> boolean
  
  const nomina = members.map(member => {
    const nombre = member.nombre;
    // tier del ROSTER (get_podio_equipo): decide la FUENTE de horas y los
    // campos de contacto (equipo_tier2 vs equipo_empowerlink).
    // OJO: el Tier 0 es 0 (falsy): no usar `member.tier || 1`.
    const tierRoster = member.tier != null ? Number(member.tier) : 1;
    // tier EFECTIVO del mes (podio_tier_mes, transiciones automáticas el día 1):
    // decide la TARIFA y el label. Fallback: tier del roster.
    const filaTier = tierEfectivoMap.get(normalizarNombre(nombre));
    const tier = filaTier ? (filaTier.tier === 2 ? 2 : filaTier.tier === 0 ? 0 : 1) : tierRoster;
    const rango = filaTier && (filaTier.rango === 'pro' || filaTier.rango === 'elite')
      ? filaTier.rango
      : 'base';
    // Horas New Codes aceptadas del mes: solo cuentan para el roster Tier 0.
    const horasNewCodes = tierRoster === 0
      ? (newCodesMap.get(normalizarNombre(nombre)) || 0)
      : 0;
    const horasMes = getHorasMes(member, monthlyHoursMap, tier2HorasMap, horasNewCodes);
    const enRacha = rachaMap.get(nombre) || false;

    // Calcular pago base (tarifa según el tier efectivo)
    let pago = calcPago(horasMes, enRacha, tier);
    
    // Aplicar ajustes manuales (en horas)
    const ajuste = ajustesMap.get(nombre);
    let ajusteHoras = 0;
    let ajusteConcepto = '';
    let ajusteMonto = 0;
    
    if (ajuste) {
      ajusteHoras = parseHoras(ajuste.ajuste_manual_monto);
      ajusteConcepto = ajuste.ajuste_manual_concepto || '';
      // Recalcular con horas ajustadas
      const horasConAjuste = horasMes + ajusteHoras;
      const pagoAjustado = calcPago(horasConAjuste, enRacha, tier);
      ajusteMonto = pagoAjustado.pagoTotal - pago.pagoTotal;
      pago = pagoAjustado;
    }
    
    // Construir fila de nómina
    const binanceId = getBinanceId(member);
    const whatsapp = getWhatsApp(member);
    const tipoContrato = getTipoContrato(member);
    const missingFields = getMissingFields(member);
    
    return {
      binanceId,
      amountToBePaid: Number(pago.pagoTotal.toFixed(2)),
      horasMes: Number(horasMes.toFixed(2)),
      tier:
        tier === 2
          ? rango === 'elite'
            ? 'Tier 2 Elite'
            : rango === 'pro'
            ? 'Tier 2 Pro'
            : 'Tier 2'
          : tier === 0
          ? 'Tier 0'
          : 'Tier 1',
      tierRoster: tierRoster === 2 ? 'Tier 2' : tierRoster === 0 ? 'Tier 0' : 'Tier 1',
      nombreCompleto: member.nombre,
      email: member.email || '',
      whatsapp,
      tipoContrato,
      missingFields,
      // Campos adicionales para debug/verificación
      horasAprobadas: parseHoras(member.horas_aprobadas),
      prevMonth: parseHoras(member.prev_month),
      metaAlcanzada: pago.metaAlcanzada,
      tarifaEfectiva: Number(pago.tarifaEfectiva.toFixed(4)),
      pagoBase: Number(pago.pagoBase.toFixed(2)),
      pagoExcedente: Number(pago.pagoExcedente.toFixed(2)),
      ajusteHoras,
      ajusteConcepto,
      ajusteMonto: Number(ajusteMonto.toFixed(2)),
      supervisor: member.supervisor || '',
      miembroKey: member.miembro_key || '',
      headmountPropio: member.headmount_propio || false
    };
  });
  
  // Ordenar por nombre
  nomina.sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto));
  
  return nomina;
}

// ==================== HELPERS CAMPOS FALTANTES ====================
/**
 * Obtiene Binance ID de las fuentes disponibles:
 * 1. equipo_empowerlink (via get_podio_equipo) -> binance_id
 * 2. equipo_tier2 -> binance_id
 * Si no existe, devuelve link para agregarlo
 */
function getBinanceId(member) {
  const nombre = member.nombre;
  
  // 1. equipo_empowerlink (Tier 1) - campo binance_id
  if (member.binance_id) return member.binance_id;
  if (member.binanceId) return member.binanceId;
  
  // 2. equipo_tier2 (Tier 2) - campo binance_id
  if (member.tier === 2) {
    if (member.tier2_binance_id) return member.tier2_binance_id;
    if (member.tier2_binanceId) return member.tier2_binanceId;
  }
  
  // No encontrado - generar link de instrucción
  return `⚠️ FALTA: Agregar binance_id a ${member.tier === 2 ? 'equipo_tier2' : 'equipo_empowerlink'} para "${nombre}" | SQL: UPDATE ${member.tier === 2 ? 'equipo_tier2' : 'equipo_empowerlink'} SET binance_id = 'TU_BINANCE_ID' WHERE nombre = '${nombre.replace(/'/g, "''")}';`;
}

/**
 * Obtiene WhatsApp de las fuentes disponibles
 */
function getWhatsApp(member) {
  if (member.whatsapp) return member.whatsapp;
  if (member.telefono) return member.telefono;
  if (member.phone) return member.phone;
  if (member.tier === 2 && member.tier2_whatsapp) return member.tier2_whatsapp;
  if (member.tier === 2 && member.tier2_telefono) return member.tier2_telefono;
  
  return `⚠️ FALTA: Agregar whatsapp/telefono a ${member.tier === 2 ? 'equipo_tier2' : 'equipo_empowerlink'} para "${member.nombre}"`;
}

/**
 * Obtiene tipo de contrato (Comercial/Residencial/Rate)
 */
function getTipoContrato(member) {
  if (member.tipo_contrato) return member.tipo_contrato;
  if (member.contract_type) return member.contract_type;
  if (member.flag === 'comercial') return 'Comercial';
  if (member.flag === 'residencial') return 'Residencial';
  if (member.tier === 2 && member.tier2_tipo_contrato) return member.tier2_tipo_contrato;
  if (member.tier === 2 && member.tier2_contract_type) return member.tier2_contract_type;
  
  return `⚠️ FALTA: Agregar tipo_contrato (Comercial/Residencial/Rate) a ${member.tier === 2 ? 'equipo_tier2' : 'equipo_empowerlink'} para "${member.nombre}"`;
}

/**
 * Genera resumen de campos faltantes para el miembro
 */
function getMissingFields(member) {
  const missing = [];
  const table = member.tier === 2 ? 'equipo_tier2' : 'equipo_empowerlink';
  
  if (!member.binance_id && !member.binanceId && !(member.tier === 2 && (member.tier2_binance_id || member.tier2_binanceId))) {
    missing.push(`binance_id en ${table}`);
  }
  if (!member.whatsapp && !member.telefono && !member.phone && !(member.tier === 2 && (member.tier2_whatsapp || member.tier2_telefono))) {
    missing.push(`whatsapp/telefono en ${table}`);
  }
  if (!member.tipo_contrato && !member.contract_type && member.flag !== 'comercial' && member.flag !== 'residencial' && !(member.tier === 2 && (member.tier2_tipo_contrato || member.tier2_contract_type))) {
    missing.push(`tipo_contrato en ${table}`);
  }
  
  return missing.length > 0 ? missing.join(' | ') : '✅ Completo';
}

// ==================== EXPORTAR A GOOGLE SHEETS ====================
function exportToSheets(config, nomina) {
  const ss = SpreadsheetApp.openById(config.spreadsheetId);
  let sheet = ss.getSheetByName(config.sheetName);
  
  if (!sheet) {
    sheet = ss.insertSheet(config.sheetName);
  } else {
    sheet.clear();
  }
  
  // Headers
  const headers = [
    'Binance ID',
    'AMOUNT TO BE PAID ($)',
    'Horas del Mes',
    'Tier',
    'Nombre Completo',
    'Email de Registro',
    'WhatsApp',
    'Comercial / Residencial / Rate',
    'Supervisor',
    'Meta Alcanzada',
    'Tarifa Efectiva ($/h)',
    'Pago Base ($)',
    'Pago Excedente ($)',
    'Ajuste Horas',
    'Ajuste Concepto',
    'Ajuste Monto ($)',
    'Miembro Key',
    'Headmount Propio',
    'Campos Faltantes'
  ];
  
  // Data rows
  const rows = nomina.map(item => [
    item.binanceId,
    item.amountToBePaid,
    item.horasMes,
    item.tier,
    item.nombreCompleto,
    item.email,
    item.whatsapp,
    item.tipoContrato,
    item.supervisor,
    item.metaAlcanzada ? 'SÍ' : 'NO',
    item.tarifaEfectiva,
    item.pagoBase,
    item.pagoExcedente,
    item.ajusteHoras,
    item.ajusteConcepto,
    item.ajusteMonto,
    item.miembroKey,
    item.headmountPropio ? 'SÍ' : 'NO',
    item.missingFields
  ]);
  
  // Escribir todo de una vez
  const data = [headers, ...rows];
  sheet.getRange(1, 1, data.length, data[0].length).setValues(data);
  
  // Formato
  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setFontWeight('bold');
  headerRange.setBackground('#4285F4');
  headerRange.setFontColor('#FFFFFF');
  
  // Formato moneda para columnas de dinero
  const moneyCols = [2, 11, 12, 13, 16]; // 1-indexed
  moneyCols.forEach(col => {
    sheet.getRange(2, col, rows.length, 1).setNumberFormat('$#,##0.00');
  });
  
  // Formato número para horas
  sheet.getRange(2, 3, rows.length, 1).setNumberFormat('#,##0.00');
  sheet.getRange(2, 10, rows.length, 1).setNumberFormat('#,##0.0000');
  sheet.getRange(2, 14, rows.length, 1).setNumberFormat('#,##0.00');
  
  // Auto-resize
  sheet.autoResizeColumns(1, headers.length);
  
  // Congelar header
  sheet.setFrozenRows(1);
  
  console.log(`Escrito en hoja "${config.sheetName}" (${rows.length} filas)`);
}

// ==================== FUNCIONES DE UTILIDAD ====================
function testConnection() {
  const config = getConfig();
  try {
    const members = fetchEquipoMembers(config);
    console.log(`Conexión OK. Miembros: ${members.length}`);
    console.log('Primer miembro:', JSON.stringify(members[0], null, 2));
    return { success: true, count: members.length, sample: members[0] };
  } catch (error) {
    console.error('Error de conexión:', error);
    return { success: false, error: error.toString() };
  }
}

function previewNomina() {
  const config = getConfig();
  const members = fetchEquipoMembers(config);
  const monthlyHours = fetchMonthlyHours(config);
  const ajustes = fetchAjustesManuales(config);
  const tierEfectivoMap = fetchTierEfectivoMes(config);
  const newCodesMap = fetchNewCodesMes(config);
  const nomina = calculateNomina(members, monthlyHours, ajustes, tierEfectivoMap, newCodesMap);
  console.log('Vista previa nómina:', JSON.stringify(nomina.slice(0, 3), null, 2));
  return nomina;
}

// ==================== CONFIGURACIÓN INICIAL ====================
function setupScriptProperties() {
  const ui = SpreadsheetApp.getUi();
  const response = ui.prompt(
    'Configurar Supabase',
    'Ingrese SUPABASE_URL:',
    ui.ButtonSet.OK_CANCEL
  );
  
  if (response.getSelectedButton() !== ui.Button.OK) return;
  const url = response.getResponseText().trim();
  
  const response2 = ui.prompt(
    'Configurar Supabase',
    'Ingrese SUPABASE_ANON_KEY:',
    ui.ButtonSet.OK_CANCEL
  );
  
  if (response2.getSelectedButton() !== ui.Button.OK) return;
  const key = response2.getResponseText().trim();
  
  const response3 = ui.prompt(
    'Configurar Google Sheets',
    'Ingrese SPREADSHEET_ID (de la URL del Sheet):',
    ui.ButtonSet.OK_CANCEL
  );
  
  if (response3.getSelectedButton() !== ui.Button.OK) return;
  const sheetId = response3.getResponseText().trim();
  
  const props = PropertiesService.getScriptProperties();
  props.setProperties({
    SUPABASE_URL: url,
    SUPABASE_ANON_KEY: key,
    SPREADSHEET_ID: sheetId,
    SHEET_NAME: 'Nómina'
  });
  
  ui.alert('Configuración guardada. Ejecute testConnection() para verificar.');
}

function createTrigger() {
  // Trigger diario a las 6:00 AM (zona horaria del script)
  ScriptApp.newTrigger('main')
    .timeBased()
    .atHour(6)
    .everyDays(1)
    .create();
  console.log('Trigger diario creado a las 6:00 AM');
}

function deleteTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(t => ScriptApp.deleteTrigger(t));
  console.log('Todos los triggers eliminados');
}