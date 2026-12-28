/**
 * Regla UNITARIA de vinculación entre un registro de `recruits` (referido)
 * y una ficha de roster (equipo_empowerlink / equipo_tier2), para leer sus
 * horas del mes y calcular el bono de referidos.
 *
 * Usado por BOTH:
 *   - el panel (utils/referrals.ts -> computeReferralStats),
 *   - la nómina (utils/podioPayout.js -> calcularPagoPodio).
 * Si ambos importan esta función, no pueden divergir.
 *
 * Orden de precisión, siempre con UNIVOCIDAD (dos candidatos = NO vincula,
 * para no confundir identidades):
 *   1. recruit_id: FK de la ficha al registro de recruits. El cruce más fijo.
 *   2. Nombre canónico exacto (minúsculas, sin acentos, espacios normalizados).
 *   3. Email del registro (email / minute_email) contra los emails de la
 *      ficha (email, correo_institucional, emails[]).
 *   4. Conjunto de tokens (containment): el tokenset del registro contenido
 *      en el de la ficha, o viceversa, con el primer token coincidente.
 *      Resuelve el caso recurrente de registro capturado con nombre abreviado
 *      ("AMARILIS CAROLINA VALERA PEREZ") y ficha con nombre completo
 *      ("Amarilis Carolina Valera Valera Perez"). Nunca une "Ana" con todas
 *      las Anas: si hay más de un candidato, no vincula.
 *
 * @param {object} recruit  Registro de recruits (id, full_name, refer_id,
 *                          email, minute_email, ...).
 * @param {object[]} members  Fichas de roster del podio (EquipoMember).
 * @returns {object|null} La ficha vinculada o null (sin match / ambiguo).
 */

const normalizarNombre = (nombre) => String(nombre || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/\s+/g, " ")
  .trim()
  .toLowerCase();

function tokensDeNombre(nombre) {
  const norm = normalizarNombre(nombre);
  return norm ? norm.split(" ").filter(Boolean) : [];
}

function conjuntoTokens(tokens) {
  return [...new Set(tokens)].sort().join(" ");
}

export function vincularReferido(recruit, members) {
  if (!recruit || !Array.isArray(members)) return null;
  const normRecruit = normalizarNombre(recruit.full_name);
  if (!normRecruit) return null;

  // 1. FK recruit_id (la ficha trae el uuid del registro de recruits).
  if (recruit.recruit_id || recruit.id) {
    const porFk = members.filter((m) =>
      Boolean(m && m.recruit_id) &&
      String(m.recruit_id) === String(recruit.recruit_id || recruit.id)
    );
    if (porFk.length === 1) return porFk[0];
    if (porFk.length > 1) return null; // fichas duplicadas: no asumir.
  }

  // 2. Nombre canónico exacto.
  const porNombre = members.filter(
    (m) => m && normalizarNombre(m.nombre) === normRecruit
  );
  if (porNombre.length === 1) return porNombre[0];
  if (porNombre.length > 1) return null; // dos fichas con el mismo nombre.

  // 3. Correo.
  const correos = [recruit.email, recruit.minute_email]
    .map((c) => String(c || "").trim().toLowerCase())
    .filter(Boolean);
  if (correos.length) {
    const porCorreo = members.filter((m) => {
      const deLaFicha = [m.email, m.correo_institucional, ...(m.emails || [])]
        .map((c) => String(c || "").trim().toLowerCase())
        .filter(Boolean);
      return deLaFicha.some((c) => correos.includes(c));
    });
    if (porCorreo.length === 1) return porCorreo[0];
    if (porCorreo.length > 1) return null;
  }

  // 4. Conjunto de tokens (containment).
  const toksRecruit = tokensDeNombre(recruit.full_name);
  const setRecruit = conjuntoTokens(toksRecruit);
  const primerRecruit = toksRecruit[0];
  const candidatos = members.filter((m) => {
    const toksFicha = tokensDeNombre(m.nombre);
    if (!toksFicha.length) return false;
    if (toksFicha[0] !== primerRecruit) return false;
    const setFicha = conjuntoTokens(toksFicha);
    if (normalizarNombre(m.nombre) === normRecruit) return false; // ya cubierto por nombre exacto
    const recContieneFicha = [...new Set(toksFicha)].every((t) =>
      setRecruit.includes(t)
    );
    const fichaContieneRec = [...new Set(toksRecruit)].every((t) =>
      setFicha.includes(t)
    );
    return recContieneFicha || fichaContieneRec;
  });
  if (candidatos.length === 1) return candidatos[0];
  return null;
}
