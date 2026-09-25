import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const defaultPassword = process.env.EMPOWERLINK_DEFAULT_PASSWORD;
// El dispatch desde Supabase fija EMPOWERLINK_BATCH_SIZE=1 para atender la
// fila que acaba de entrar en segundos; el cron usa el lote completo.
const BATCH_SIZE = Number(process.env.EMPOWERLINK_BATCH_SIZE) > 0
  ? Number(process.env.EMPOWERLINK_BATCH_SIZE)
  : 5;

if (!supabaseUrl || !serviceRoleKey || !defaultPassword) {
  throw new Error('Faltan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o EMPOWERLINK_DEFAULT_PASSWORD.');
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const log = (message) => console.log(`[empowerlink-registration] ${message}`);
const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const digits = (value) => String(value ?? '').replace(/\D/g, '');
const VERDICT_IDS = ['verdictOk', 'verdictAmbar', 'verdictNo', 'verdictBloqueo'];

function phoneForEmpower(value) {
  let result = digits(value);
  if (result.startsWith('58')) result = result.slice(2);
  if (result.startsWith('0')) result = result.slice(1);
  return result.slice(-10);
}
function documentForEmpower(value) { return digits(value).slice(-9); }
function splitName(fullName) {
  const parts = clean(fullName).split(' ').filter(Boolean);
  return { pnom: parts[0] || '', pape: parts[1] || '', sape: parts.slice(2).join(' ') || '' };
}
function parseBirthDate(value) {
  const match = clean(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) throw new Error('La fecha de nacimiento no tiene el formato esperado.');
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    throw new Error('La fecha de nacimiento no existe en el calendario.');
  }
  return { day: String(Number(day)), month: String(Number(month)), year: String(Number(year)) };
}
function isAdultBirthDate(birth) {
  const today = new Date();
  let age = today.getUTCFullYear() - Number(birth.year);
  const monthDelta = today.getUTCMonth() + 1 - Number(birth.month);
  if (monthDelta < 0 || (monthDelta === 0 && today.getUTCDate() < Number(birth.day))) age -= 1;
  return age >= 18;
}
function workerUserAgent(row) {
  const ua = clean(row.user_agent);
  const model = clean(row.detected_device_model);
  if (model && /Android/i.test(ua) && /;\s*K\)/i.test(ua)) {
    return ua.replace(/;\s*K\)/i, `; ${model})`);
  }
  return ua || undefined;
}
async function selectByLabel(page, selector, label) {
  const wanted = clean(label).toLocaleLowerCase('es-VE');
  const options = await page.locator(`${selector} option`).evaluateAll((nodes) =>
    nodes.map((node) => ({ value: node.value, text: (node.textContent || '').trim() }))
  );
  const found = options.find((option) => option.text.toLocaleLowerCase('es-VE') === wanted);
  if (!found) throw new Error(`No existe la opción "${label}" en ${selector}.`);
  await page.locator(selector).selectOption(found.value);
}
async function acceptCookies(page) {
  const banner = page.locator('#el-ck-banner');
  if (await banner.isVisible().catch(() => false)) {
    await page.locator('#ck1-ok, #ck1-ok button, button#ck1-ok').first().click({ timeout: 5000 }).catch(() => {});
  }
  const gate = page.locator('#gateCk');
  if (await gate.isVisible().catch(() => false)) {
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'load', timeout: 20000 }),
      page.locator('#gateAceptar').click({ timeout: 5000 }),
    ]);
    await page.waitForFunction(() => {
      const node = document.getElementById('gateCk');
      return !node || getComputedStyle(node).display === 'none' || node.hidden;
    }, { timeout: 10000 }).catch(() => {});
  }
}
async function waitForPortalVerdict(page) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    for (const id of VERDICT_IDS) {
      const locator = page.locator(`#${id}`);
      if (await locator.count() && await locator.isVisible().catch(() => false)) return id;
    }
    await page.waitForTimeout(250);
  }
  throw new Error('EmpowerLink no mostró un resultado de verificación de equipo.');
}
async function mark(id, patch) {
  const { error } = await supabase.from('recruits').update(patch).eq('id', id);
  if (error) throw new Error(`No se pudo actualizar la solicitud ${id}: ${error.message}`);
}
async function claimPending() {
  // Recupera jobs que quedaron en processing si el runner terminó abruptamente.
  await supabase
    .from('recruits')
    .update({ empowerlink_registration_status: 'pending', empowerlink_registration_error: null })
    .eq('empowerlink_registration_status', 'processing')
    .lt('empowerlink_registration_started_at', new Date(Date.now() - 20 * 60 * 1000).toISOString());

  const { data: candidates, error } = await supabase
    .from('recruits')
    .select('*')
    .eq('empowerlink_registration_status', 'pending')
    .is('empowerlink_account_created_at', null)
    .order('created_at', { ascending: true })
    .limit(BATCH_SIZE);
  if (error) throw new Error(`No se pudieron leer las solicitudes pendientes: ${error.message}`);
  const claimed = [];
  for (const candidate of candidates || []) {
    const { data: row, error: claimError } = await supabase
      .from('recruits')
      .update({
        empowerlink_registration_status: 'processing',
        empowerlink_registration_started_at: new Date().toISOString(),
        empowerlink_registration_attempts: (candidate.empowerlink_registration_attempts || 0) + 1,
        empowerlink_registration_error: null,
      })
      .eq('id', candidate.id)
      .eq('empowerlink_registration_status', 'pending')
      .select('*')
      .maybeSingle();
    if (claimError) {
      log(`No se pudo reservar ${candidate.id}: ${claimError.message}`);
    } else if (row) {
      claimed.push(row);
    }
  }
  return claimed;
}


function sanitizedError(error) {
  const text = String(error?.message || error || 'Error desconocido')
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[correo]')
    .replace(/(password|contraseña|token|secret)[^\n]*/gi, '$1: [redactado]')
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 240);
  return text || 'Error desconocido';
}
// Centraliza el cierre de una solicitud. Los caminos que no terminaban en
// 'created' no logueaban nada, asi que una solicitud procesada sin salida en
// el log era indistinguible de un worker que murio a mitad de camino.
async function finish(row, status, error) {
  await mark(row.id, { empowerlink_registration_status: status, empowerlink_registration_error: error });
  log(`${row.id} -> ${status}${error ? `: ${error}` : ''}`);
  return status;
}
async function createAccount(row) {
  const org = clean(row.empowerlink_registration_org).toUpperCase();
  if (!/^[A-Z0-9_-]{2,64}$/.test(org)) throw new Error('El valor org de la solicitud no es válido.');
  if (!['iphone', 'samsung', 'pixel'].includes(row.device_brand) || !['iphone', 'android'].includes(row.device_platform)) {
    return finish(row, 'needs-review', 'La verificación del dispositivo no es válida.');
  }
  if (!row.email || !row.adult_confirmed || !row.empowerlink_commitment_accepted || !row.empowerlink_consent_at) {
    return finish(row, 'needs-review', 'Faltan datos o consentimientos obligatorios.');
  }
  const { pnom, pape, sape } = splitName(row.full_name);
  const birth = parseBirthDate(row.birth_date);
  if (!isAdultBirthDate(birth)) {
    return finish(row, 'needs-review', 'La fecha de nacimiento indica que la persona es menor de 18 años.');
  }
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: workerUserAgent(row),
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    locale: 'es-VE', timezoneId: 'America/Caracas',
  });
  const page = await context.newPage();
  try {
    await page.goto(`https://app.empowerlinkbpo.com/validacion.html?org=${encodeURIComponent(org)}`, { waitUntil: 'load', timeout: 60000 });
    await acceptCookies(page);
    const option = row.device_brand === 'iphone' ? '#optIphone' : row.device_brand === 'pixel' ? '#optPixel' : '#optGalaxy';
    await page.locator(option).click();
    await page.locator('#btnSi').click();
    const verdict = await waitForPortalVerdict(page);
    if (verdict === 'verdictAmbar') {
      return finish(row, 'needs-review', 'El portal detectó un equipo compatible distinto al seleccionado.');
    }
    if (verdict !== 'verdictOk') {
      const detail = clean(await page.locator(`#${verdict}`).innerText()).slice(0, 180);
      return finish(row, 'needs-review', `EmpowerLink no habilitó el registro: ${detail}`);
    }
    await page.locator('#continuar').click();
    await page.waitForURL(/registro\.html/i, { timeout: 30000 });
    await page.waitForLoadState('load');
    await acceptCookies(page);
    await page.locator('[data-paso="1"]:not([hidden])').waitFor({ state: 'visible', timeout: 20000 });
    await page.locator('#pnom').waitFor({ state: 'visible', timeout: 20000 });
    const email = page.locator('#email');
    if (await email.getAttribute('readonly') !== null) await email.evaluate((node) => node.removeAttribute('readonly'));
    await page.locator('#pnom').fill(pnom);
    await page.locator('#pape').fill(pape);
    if (sape) await page.locator('#sape').fill(sape);
    await email.fill(clean(row.email));
    await page.locator('#password').fill(defaultPassword);
    await page.locator('#nacDia').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#nacMes').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#nacAnio').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#nacDia option').nth(1).waitFor({ state: 'attached', timeout: 10000 });
    await page.locator('#nacMes option').nth(1).waitFor({ state: 'attached', timeout: 10000 });
    await page.locator('#nacAnio option').nth(1).waitFor({ state: 'attached', timeout: 10000 });
    await page.locator('#nacDia').selectOption(birth.day);
    await page.locator('#nacMes').selectOption(birth.month);
    await page.locator('#nacAnio').selectOption(birth.year);
    await page.locator('#next1').click();
    await page.locator('[data-paso="2"]:not([hidden])').waitFor({ state: 'visible', timeout: 15000 });
    await page.locator('#pais').selectOption('VE');
    await page.locator('#pais').dispatchEvent('change');
    await page.locator('#telefono').fill(phoneForEmpower(row.whatsapp));
    await page.locator('#cedula').fill(documentForEmpower(row.id_number));
    await selectByLabel(page, '#departamento', row.estado);
    await page.waitForTimeout(350);
    if (await page.locator('#ciudadSel').isVisible().catch(() => false)) await selectByLabel(page, '#ciudadSel', row.municipio);
    else await page.locator('#ciudad').fill(clean(row.municipio));
    await page.locator('#parroquia').fill(clean(row.parroquia));
    await page.locator('#direccion').fill(clean(row.address));

    // En contextos BPO tipo partner, el portal oculta el selector de entorno y
    // deja fijo el valor residencial. No se debe interactuar con un select oculto.
    const environment = page.locator('#entorno');
    const environmentField = page.locator('#campoEntorno');
    if (await environmentField.isVisible().catch(() => false)) {
      await environment.selectOption('residencial');
    } else {
      const environmentValue = await environment.inputValue().catch(() => '');
      if (environmentValue !== 'residencial') {
        throw new Error('EmpowerLink ocultó el entorno de grabación y no dejó el valor residencial.');
      }
    }

    // El compromiso de 50 horas solo aplica a ciertos contextos BPO. Si el
    // portal lo oculta, no es un campo que el worker deba forzar.
    if (await page.locator('#compCheck').isVisible().catch(() => false)) {
      await page.locator('#compromiso50').check();
    }
    await page.locator('#aceptaPolitica').check();
    await page.locator('#btn').click();
    await page.locator('#msg.show').waitFor({ state: 'visible', timeout: 120000 });
    const className = (await page.locator('#msg').getAttribute('class')) || '';
    const message = clean(await page.locator('#msg').textContent());
    if (className.includes('err')) {
      if (/ya tiene una cuenta/i.test(message)) {
        return finish(row, 'already-existing', 'El correo ya tiene una cuenta en EmpowerLink.');
      }
      throw new Error(`EmpowerLink rechazó la cuenta: ${message.slice(0, 180)}`);
    }
    if (!className.includes('ok')) throw new Error('EmpowerLink no devolvió un resultado reconocible.');
    await mark(row.id, {
      empowerlink_registration_status: 'created',
      empowerlink_account_created_at: new Date().toISOString(),
      empowerlink_email_sent_at: /correo/i.test(message) ? new Date().toISOString() : null,
      empowerlink_registration_error: null,
    });
    log(`Cuenta creada correctamente para la solicitud ${row.id}.`);
    return 'created';
  } finally {
    await context.close();
    await browser.close();
  }
}
async function main() {
  const pending = await claimPending();
  if (!pending.length) return log('No hay solicitudes pendientes.');
  log(`Procesando ${pending.length} solicitud(es).`);
  const summary = {};
  for (const row of pending) {
    try {
      const outcome = await createAccount(row);
      summary[outcome] = (summary[outcome] || 0) + 1;
    } catch (error) {
      const message = sanitizedError(error);
      const attempts = Number(row.empowerlink_registration_attempts || 0);
      const retry = attempts < 3;
      log(`Falló ${row.id}: ${message}${retry ? ' (se reintentará)' : ''}`);
      await mark(row.id, {
        empowerlink_registration_status: retry ? 'pending' : 'failed',
        empowerlink_registration_error: message,
      });
      summary[retry ? 'retry' : 'failed'] = (summary[retry ? 'retry' : 'failed'] || 0) + 1;
    }
  }
  const detail = Object.entries(summary).map(([key, value]) => `${key}=${value}`).join(', ');
  log(`Resumen (${pending.length} procesada(s)): ${detail || 'sin cambios'}.`);
  // needs-review no es un fallo del worker: son filas que requieren atención
  // humana, asi que solo 'failed' (reintentos agotados) marca el job en rojo.
  if (summary.failed) process.exitCode = 1;
}
main().catch((error) => {
  console.error('[empowerlink-registration] Error fatal:', error.message);
  process.exitCode = 1;
});
