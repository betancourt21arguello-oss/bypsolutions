import {
  calcPagoCompartido,
  getTarifaTier2,
} from "./pagoCompartido.js";
import { esTier2Forzado, getEmailsAdicionales } from "./rosterAliases.js";

const normalizarNombre = (value) => String(value || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/\s+/g, " ")
  .trim()
  .toLowerCase();
const normalizarEmail = (value) => String(value || "").trim().toLowerCase();
const normalizarEmailAlias = (value) => {
  const email = normalizarEmail(value);
  const at = email.lastIndexOf("@");
  if (at <= 0) return email;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  return domain === "gmail.com" || domain === "googlemail.com"
    ? `${local.split("+")[0]}@gmail.com`
    : email;
};
const numeric = (value) => {
  const parsed = typeof value === "number"
    ? value
    : Number.parseFloat(String(value ?? "0").trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
};
const round2 = (value) => Math.round((numeric(value) + Number.EPSILON) * 100) / 100;
const memberTier = (value) => value === 0 ? 0 : value === 2 ? 2 : 1;

function buildIndexes(members) {
  const byName = new Map();
  const byEmail = new Map();
  const byAlias = new Map();
  const ownEmailOwner = new Map();
  const claimedExtraEmails = new Set();
  for (const member of members) {
    const canonical = String(member.nombre || "").trim();
    if (!canonical) continue;
    for (const email of [member.email, ...(Array.isArray(member.emails) ? member.emails : [])]
      .map(normalizarEmail).filter(Boolean)) {
      if (!ownEmailOwner.has(email)) ownEmailOwner.set(email, canonical);
    }
  }
  const emailsByMember = new Map();
  for (const member of members) {
    const canonical = String(member.nombre || "").trim();
    if (!canonical) continue;
    const emails = new Set([member.email, ...(Array.isArray(member.emails) ? member.emails : [])]
      .map(normalizarEmail).filter(Boolean));
    for (const raw of getEmailsAdicionales(canonical)) {
      const email = normalizarEmail(raw);
      if (!email || emails.has(email)) continue;
      const existingOwner = ownEmailOwner.get(email);
      if (existingOwner && existingOwner !== canonical) continue;
      if (claimedExtraEmails.has(email)) continue;
      emails.add(email);
      claimedExtraEmails.add(email);
    }
    emailsByMember.set(canonical, emails);
    const name = normalizarNombre(canonical);
    if (name && !byName.has(name)) byName.set(name, canonical);
    for (const email of emails) {
      if (!byEmail.has(email)) byEmail.set(email, canonical);
      const alias = normalizarEmailAlias(email);
      if (!byAlias.has(alias)) byAlias.set(alias, canonical);
      else if (byAlias.get(alias) !== canonical) byAlias.set(alias, null);
    }
  }
  return { byName, byEmail, byAlias, emailsByMember };
}

function canonicalForRow(row, indexes) {
  const name = normalizarNombre(row?.nombre);
  const email = normalizarEmail(row?.email);
  const alias = email ? indexes.byAlias.get(normalizarEmailAlias(email)) : null;
  return (name && indexes.byName.get(name)) ||
    (email && indexes.byEmail.get(email)) ||
    (typeof alias === "string" ? alias : null);
}

function canonicalForTier2Row(row, indexes) {
  return indexes.byEmail.get(normalizarEmail(row?.email)) || null;
}

/** Ficha Tier 2 suelta; las fichas base (EmpowerLink) llegan con clave "t1:". */
const isTier2Record = (member) => {
  const key = String(member?.miembro_key || "");
  if (key.startsWith("t2:")) return true;
  if (key.startsWith("t1:")) return false;
  return memberTier(member?.tier) === 2;
};

/**
 * Una persona puede tener una ficha base y otra Tier 2 en el roster. Podio las
 * muestra como una sola (mergeTierMembers); aqui se hace lo mismo para el
 * agente consultado. `matches` ya viene filtrado por nombre exacto o correo
 * vinculado explicito. Devuelve null si no hay una unica ficha base.
 */
function mergeTargetRecords(roster, matches) {
  const bases = matches.filter((m) => !isTier2Record(m));
  if (bases.length !== 1) return null;
  const [base] = bases;
  const tier2 = matches.filter((m) => m !== base);
  const emails = matches.flatMap((m) => [m.email, ...(Array.isArray(m.emails) ? m.emails : [])]);
  const target = {
    ...base,
    tier: 2,
    email: tier2.find((m) => m.email)?.email ?? base.email ?? null,
    emails: Array.from(new Set(emails.map(normalizarEmail).filter(Boolean))),
  };
  return {
    target,
    roster: roster.filter((m) => !tier2.includes(m)).map((m) => (m === base ? target : m)),
  };
}

function isInPeriod(row, period) {
  const date = String(row?.fecha || row?.recorded_date || row?.date || "").slice(0, 10);
  return date.startsWith(`${period}-`);
}

function monthValueByName(rows, period) {
  const result = new Map();
  for (const row of rows || []) {
    const name = String(row?.nombre || "").trim();
    if (!name) continue;
    result.set(normalizarNombre(name), {
      exists: true,
      approved: Math.max(0, numeric(row.horas_aprobadas_mes)),
    });
  }
  return result;
}

function latestAdjustments(rows) {
  const result = new Map();
  for (const row of rows || []) {
    if (!row?.nombre) continue;
    const key = normalizarNombre(row.nombre);
    const prev = result.get(key);
    if (!prev || String(row.ajuste_manual_fecha || "") >= String(prev.ajuste_manual_fecha || "")) {
      result.set(key, row);
    }
  }
  return result;
}

function calculateMember(member, inputs) {
  const key = normalizarNombre(member.nombre);
  const rosterTier = memberTier(member.tier);
  const forcedTier2 = esTier2Forzado(member.nombre);
  const tierBase = forcedTier2 && rosterTier === 1 ? 2 : rosterTier;
  const rawTier = memberTier(inputs.tierByName.get(key)?.tier ?? member.tier);
  const tier = forcedTier2 && rawTier === 1 ? 2 : rawTier;
  const month = inputs.monthByName.get(key);
  const baseApproved = month?.exists
    ? month.approved
    : tierBase === 1
      ? Math.max(0, numeric(member.horas_aprobadas) - Math.max(0, numeric(member.prev_month)))
      : 0;
  const adjustment = inputs.adjustments.get(key) || null;
  const adjustmentHours = numeric(adjustment?.ajuste_manual_monto);
  const adjustmentUsd = numeric(adjustment?.ajuste_manual_dolares);
  const t2Hours = inputs.tier2Hours.get(key) || 0;
  const ttaiHours = inputs.ttaiHours.get(key) || 0;
  const fieldmotionHours = inputs.fieldmotionHours.get(key) || 0;
  const rawHours = baseApproved + t2Hours + ttaiHours + fieldmotionHours;
  const hoursFromSources = tierBase === 2
    ? rawHours + (adjustmentUsd > 0 ? 0 : adjustmentHours)
    : rawHours;
  const payableHours = tierBase === 2 ? hoursFromSources : hoursFromSources + adjustmentHours;
  const pago = calcPagoCompartido(payableHours, false, tier, inputs.period);
  let pagoTotal = pago.pagoTotal + (adjustmentUsd > 0 ? adjustmentUsd : 0);
  let tarifa = pago.tarifaBase;
  const override = inputs.overrides.get(key);
  if (tier === 2 && override && numeric(override.tramo1_horas) > 0 &&
      numeric(override.tramo1_tarifa) > 0 && numeric(override.tramo2_tarifa) > 0) {
    const cap = getTarifaTier2(payableHours, inputs.period);
    const rate1 = Math.min(numeric(override.tramo1_tarifa), cap);
    const rate2 = Math.min(numeric(override.tramo2_tarifa), cap);
    const baseHours = Math.min(payableHours, numeric(override.tramo1_horas));
    const extraHours = Math.max(0, payableHours - baseHours);
    const basePay = baseHours * rate1;
    const extraPay = extraHours * rate2;
    pagoTotal = basePay + extraPay + adjustmentUsd;
    tarifa = rate1;
  }
  return {
    nombre: member.nombre,
    tier,
    tierBase,
    horas: payableHours,
    horasMesFuente: hoursFromSources,
    pagoHoras: pagoTotal,
    tarifa,
  };
}

/**
 * Calculate the Podio monthly amount for a residential agent. Source rows must
 * be the same SECURITY DEFINER RPC results consumed by the Podio UI. Matching
 * is restricted to exact canonical names/emails and explicit linked names; no
 * fuzzy identity merge is performed.
 */
export function calcularPagoPodio({
  period,
  targetEmail,
  targetEmails = [],
  targetName,
  members = [],
  monthRows = [],
  tierRows = [],
  tier2Rows = [],
  ttaiRows = [],
  fieldmotionRows = [],
  adjustments = [],
  overrides = [],
  recruits = [],
}) {
  const targetEmailSet = new Set([targetEmail, ...targetEmails].map(normalizarEmail).filter(Boolean));
  const targetNameNorm = normalizarNombre(targetName);
  let roster = (members || []).filter((m) => m?.nombre && !/^(as[ií]esor comercial)\s+\d+$/i.test(String(m.nombre).trim()));
  let indexes = buildIndexes(roster);
  const targetMatches = roster.filter((m) => {
    const addresses = indexes.emailsByMember.get(String(m.nombre || "").trim()) || new Set();
    return [...addresses].some((address) => targetEmailSet.has(address)) ||
      (targetNameNorm && normalizarNombre(m.nombre) === targetNameNorm);
  });
  if (!targetMatches.length) return { status: "not_in_podio" };
  let target = targetMatches[0];
  if (targetMatches.length > 1) {
    const merged = mergeTargetRecords(roster, targetMatches);
    if (!merged) return { status: "ambiguous" };
    ({ target, roster } = merged);
    indexes = buildIndexes(roster);
  }
  const targetKey = normalizarNombre(target.nombre);
  const tierByName = new Map();
  for (const row of tierRows || []) {
    if (!row?.nombre || String(row.mes || "").slice(0, 7) !== period) continue;
    tierByName.set(normalizarNombre(row.nombre), row);
  }
  if (!tierByName.has(targetKey)) return { status: "tier_unavailable" };

  const monthByName = monthValueByName(monthRows, period);
  const tier2Hours = new Map();
  const tier2Seen = new Set();
  for (const row of tier2Rows || []) {
    if (!isInPeriod(row, period)) continue;
    const emailKey = normalizarEmail(row?.email);
    const dateKey = String(row?.fecha || row?.recorded_date || row?.date || "").slice(0, 10);
    const rowName = normalizarNombre(row?.nombre);
    const dedupeKey = `${emailKey || rowName}|${dateKey}`;
    if (tier2Seen.has(dedupeKey)) continue;
    tier2Seen.add(dedupeKey);
    const canonical = canonicalForTier2Row(row, indexes);
    if (!canonical) continue;
    const key = normalizarNombre(canonical);
    tier2Hours.set(key, (tier2Hours.get(key) || 0) + numeric(row.approved_hours));
  }
  const sumMappedApprovedHours = (rows) => {
    const hours = new Map();
    const seen = new Set();
    for (const row of rows || []) {
      if (!isInPeriod(row, period)) continue;
      const emailKey = normalizarEmail(row?.email);
      const dateKey = String(row?.fecha || row?.recorded_date || row?.date || "").slice(0, 10);
      const rowName = normalizarNombre(row?.nombre);
      const dedupeKey = `${emailKey || rowName}|${dateKey}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      const canonical = canonicalForRow(row, indexes);
      if (!canonical) continue;
      const key = normalizarNombre(canonical);
      hours.set(key, (hours.get(key) || 0) + Math.max(0, numeric(row.approved_hours)));
    }
    return hours;
  };
  const overridesByName = new Map((overrides || []).filter((row) => row?.nombre)
    .map((row) => [normalizarNombre(row.nombre), row]));
  const inputs = {
    period,
    monthByName,
    tierByName,
    tier2Hours,
    ttaiHours: sumMappedApprovedHours(ttaiRows),
    fieldmotionHours: sumMappedApprovedHours(fieldmotionRows),
    adjustments: latestAdjustments(adjustments),
    overrides: overridesByName,
  };
  const targetPay = calculateMember(target, inputs);

  // Podio displays a qualified-referral bonus in its main hero total. For a
  // safe match, use the recruit's exact normalized name or an explicit linked
  // roster name; ambiguous/fuzzy names do not create an identity link.
  const membersByExactName = new Map(roster.map((m) => [normalizarNombre(m.nombre), m]));
  const recruitsById = new Map((recruits || []).filter((r) => r?.id).map((r) => [String(r.id), r]));
  const namedTargetRecruits = (recruits || []).filter((r) => normalizarNombre(r.full_name) === targetKey);
  const targetRecruit = recruitsById.get(String(target.id || "")) ||
    (namedTargetRecruits.length === 1 ? namedTargetRecruits[0] : null);
  let referralHours = 0;
  let qualifiedReferrals = 0;
  if (targetRecruit?.id) {
    for (const recruit of recruits || []) {
      if (String(recruit?.refer_id || "") !== String(targetRecruit.id)) continue;
      const referred = membersByExactName.get(normalizarNombre(recruit.full_name)) ||
        membersByExactName.get(normalizarNombre(recruit.linked_equipo_nombre || recruit.linked_roster_name || ""));
      if (!referred) continue;
      const referredPay = calculateMember(referred, inputs);
      if (referredPay.horasMesFuente >= 51) {
        qualifiedReferrals++;
        referralHours += referredPay.horasMesFuente;
      }
    }
  }
  const referralBonus = round2(referralHours * 0.2);
  return {
    status: "matched",
    month: period,
    nombre: target.nombre,
    tier: targetPay.tier,
    horas: targetPay.horas,
    tarifa_usd: targetPay.tarifa,
    pago_horas_usd: round2(targetPay.pagoHoras),
    bono_referidos_usd: referralBonus,
    referidos_calificados: qualifiedReferrals,
    total_usd: round2(targetPay.pagoHoras + referralBonus),
  };
}
