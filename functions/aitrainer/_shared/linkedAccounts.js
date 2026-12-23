// ============================================================
// Cuentas vinculadas: varios correos de Minute, una sola persona.
// ------------------------------------------------------------
// public.eod_agent_aliases mapea minute_email -> podio_agent. Los correos con
// el mismo podio_agent son la misma persona: entrar con cualquiera debe dar el
// mismo panel en /aitrainer/eod y /aitrainer/app.
//
// Las sesiones de Minute solo se leen con el token de cada cuenta, asi que las
// cuentas hermanas se abren con su clave guardada en minute_credenciales. Las
// claves y los tokens nunca salen del Worker ni se escriben en logs.
// ============================================================

/**
 * Nota de los alias que /aitrainer/app crea solo, a partir del nombre visible
 * de Minute. Ese nombre lo edita el propio usuario: si contara como vinculo,
 * bastaria con ponerse el nombre de otra persona para ver su produccion.
 */
const AUTO_ALIAS_NOTE = "aitrainer app";

const ALIAS_SELECT = "minute_email,podio_agent,note,empresa,telefono";
const MAX_LINKED_EMAILS = 25;
/** Cuentas hermanas que se leen en vivo por consulta (limite de subrequests). */
const MAX_LIVE_SIBLINGS = 4;

const normEmail = (v) => String(v || "").trim().toLowerCase();

export function isTrustedAlias(row) {
  return Boolean(
    row && row.podio_agent && String(row.note || "").trim().toLowerCase() !== AUTO_ALIAS_NOTE,
  );
}

/** Lista `in.("a","b")` ya codificada para la URL de PostgREST. */
export function emailInFilter(emails) {
  const list = emails.map((e) => `"${String(e).replace(/(["\\])/g, "\\$1")}"`).join(",");
  return `in.(${encodeURIComponent(list)})`;
}

/**
 * Resuelve a la persona detras de un correo.
 *
 * - alias:     fila propia del correo (aunque sea automatica), o null.
 * - canonical: nombre en Podio cuando hay un vinculo confiable, o null.
 * - emails:    todos los correos de la persona, en orden estable, para que el
 *              resultado no dependa de con cual se entro.
 * - aliases:   filas confiables de la persona, en el mismo orden.
 *
 * `fallbackName` permite resolver un correo sin alias por otra fuente
 * administrada por ByP (ttai_collector_alias). Recibe el correo y solo se
 * llama cuando hace falta.
 */
export async function resolveLinkedAccounts(query, rawEmail, { fallbackName } = {}) {
  const email = normEmail(rawEmail);
  const own = await query("eod_agent_aliases", {
    query: `?select=${ALIAS_SELECT}&minute_email=eq.${encodeURIComponent(email)}&limit=1`,
  });
  const alias = (Array.isArray(own.data) && own.data[0]) || null;

  let canonical = null;
  if (alias) canonical = isTrustedAlias(alias) ? String(alias.podio_agent).trim() : null;
  else if (fallbackName) canonical = String((await fallbackName(email)) || "").trim() || null;

  const result = { email, alias, canonical, emails: [email], aliases: [], multiple: false };
  if (isTrustedAlias(alias)) result.aliases = [alias];
  // Un nombre de una sola palabra no identifica a una persona.
  if (!canonical || canonical.split(/\s+/).length < 2) return result;

  const siblings = await query("eod_agent_aliases", {
    query:
      `?select=${ALIAS_SELECT}&podio_agent=eq.${encodeURIComponent(canonical)}` +
      `&order=minute_email.asc&limit=${MAX_LINKED_EMAILS}`,
  });
  const rows = (Array.isArray(siblings.data) ? siblings.data : []).filter(isTrustedAlias);
  if (rows.length) result.aliases = rows;
  result.emails = Array.from(
    new Set([email, ...rows.map((r) => normEmail(r.minute_email))].filter(Boolean)),
  ).sort();
  result.multiple = result.emails.length > 1;
  return result;
}

/** Fila del grupo que marca el modo empresa, sin importar el correo de entrada. */
export function findCompanyAlias(linked) {
  return (
    linked.aliases.find((a) =>
      String(a.note || "").trim().toLowerCase().startsWith("empresa-"),
    ) || null
  );
}

/**
 * Lee en vivo las cuentas hermanas del correo con el que se entro.
 *
 * `signIn(email, password)` y `readAccount(token)` los aporta cada backend.
 * readAccount devuelve { ok, orgs, sessions, error }.
 *
 * Devuelve { accounts, unavailable }. Una cuenta que no se pudo leer completa
 * va en `unavailable` y nunca se cuenta como "0 horas". Una hermana sin clave
 * guardada no es un fallo: muchos correos vinculados son buzones, no cuentas
 * de Minute.
 */
export async function readSiblingAccounts(query, linked, { signIn, readAccount }) {
  const others = linked.emails.filter((e) => e !== linked.email);
  if (!others.length) return { accounts: [], unavailable: [] };

  const creds = await query("minute_credenciales", {
    query:
      `?select=email_minute,clave_minute&email_minute=${emailInFilter(others)}` +
      `&order=ultimo_login_ok.desc.nullslast,email_minute.asc`,
  });
  if (creds.error) return { accounts: [], unavailable: others };
  const rows = (Array.isArray(creds.data) ? creds.data : []).filter(
    (r) => r && r.clave_minute && others.includes(normEmail(r.email_minute)),
  );

  const accounts = [];
  const unavailable = rows.slice(MAX_LIVE_SIBLINGS).map((r) => normEmail(r.email_minute));
  await Promise.all(
    rows.slice(0, MAX_LIVE_SIBLINGS).map(async (row) => {
      const email = normEmail(row.email_minute);
      try {
        const auth = await signIn(email, String(row.clave_minute));
        const read = auth && auth.ok ? await readAccount(auth.idToken) : null;
        if (read && read.ok) {
          accounts.push({ email, token: auth.idToken, orgs: read.orgs, sessions: read.sessions });
          return;
        }
      } catch (e) {
        console.warn("[linked] cuenta hermana no disponible:", (e && e.message) || e);
      }
      unavailable.push(email);
    }),
  );
  accounts.sort((a, b) => a.email.localeCompare(b.email));
  unavailable.sort();
  return { accounts, unavailable };
}

/** Aviso para el usuario cuando el total no incluye alguna cuenta vinculada. */
export function linkedWarning(unavailable) {
  if (!unavailable || !unavailable.length) return null;
  const list = [...unavailable].sort().join(", ");
  return unavailable.length === 1
    ? `No se pudo leer tu cuenta ${list}; sus horas no están incluidas. Si Minute la deshabilitó, avisa a tu supervisor; si no, entra una vez con ese correo.`
    : `No se pudieron leer tus cuentas ${list}; sus horas no están incluidas. Si Minute las deshabilitó, avisa a tu supervisor; si no, entra una vez con cada correo.`;
}
