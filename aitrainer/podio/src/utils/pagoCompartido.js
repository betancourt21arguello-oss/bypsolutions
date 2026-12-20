const TARIFA_BASE = 2.0;
const TARIFA_RACHA = 2.5;
const TARIFA_EXCEDENTE = 3.33;
const TARIFA_EXCEDENTE_LEGACY = 3.3344;
const TARIFA_T2_1 = 2.0;
const TARIFA_T2_2 = 2.5;
const TARIFA_T2_3 = 3.0;
const TARIFA_T2_4 = 3.5;
const TARIFA_CAMBIO_MES = "2026-12";
const META_MENSUAL_HORAS = 100;
const META_T2_HORAS = 101;

function mesCaracas() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value || "1970";
  const month = parts.find((part) => part.type === "month")?.value || "01";
  return `${year}-${month}`;
}

function esTarifaNueva(periodo) {
  return String(periodo || mesCaracas()) >= TARIFA_CAMBIO_MES;
}

function getTarifaExcedente(periodo) {
  return esTarifaNueva(periodo) ? TARIFA_EXCEDENTE : TARIFA_EXCEDENTE_LEGACY;
}

function getTramosTier2(periodo) {
  return esTarifaNueva(periodo)
    ? [
        { hasta: 50, tarifa: TARIFA_T2_1 },
        { hasta: 80, tarifa: TARIFA_T2_2 },
        { hasta: 100, tarifa: TARIFA_T2_3 },
        { hasta: null, tarifa: TARIFA_T2_4 },
      ]
    : [
        { hasta: 50, tarifa: 2.5 },
        { hasta: 80, tarifa: 3.0 },
        { hasta: null, tarifa: 3.5 },
      ];
}

function getMetaT2Horas(periodo) {
  const tramos = getTramosTier2(periodo);
  for (let i = tramos.length - 1; i >= 0; i--) {
    if (tramos[i].hasta != null) return tramos[i].hasta + 1;
  }
  return META_T2_HORAS;
}

function getTarifaTier2(horas, periodo) {
  if (horas <= 0) return 0;
  const tramos = getTramosTier2(periodo);
  for (const tramo of tramos) {
    if (tramo.hasta == null || horas <= tramo.hasta) return tramo.tarifa;
  }
  return tramos[tramos.length - 1].tarifa;
}

function getT2Nivel(horas, periodo) {
  if (horas <= 0) return 0;
  const tramos = getTramosTier2(periodo);
  for (let i = 0; i < tramos.length; i++) {
    if (tramos[i].hasta == null || horas <= tramos[i].hasta) return i + 1;
  }
  return tramos.length;
}

function calcPagoCompartido(horasMes, enRacha = false, tier = 1, periodo = null) {
  const horas = Math.max(0, Number(horasMes) || 0);
  if (tier === 0) {
    const pagoTotal = horas * TARIFA_BASE;
    return {
      horas, enRacha, tier: 0, metaAlcanzada: false,
      tarifaBase: TARIFA_BASE, horasBase: horas, pagoBase: pagoTotal,
      horasExcedente: 0, tarifaExcedente: 0, pagoExcedente: 0,
      pagoTotal, tarifaEfectiva: TARIFA_BASE, horasTier1: 0, pagoTier1: 0,
    };
  }
  if (tier === 2) {
    const tarifaBase = getTarifaTier2(horas, periodo);
    const pagoTotal = horas * tarifaBase;
    return {
      horas, enRacha, tier: 2, metaAlcanzada: horas >= getMetaT2Horas(periodo),
      tarifaBase, horasBase: horas, pagoBase: pagoTotal,
      horasExcedente: 0, tarifaExcedente: 0, pagoExcedente: 0,
      pagoTotal, tarifaEfectiva: tarifaBase, horasTier1: 0, pagoTier1: 0,
    };
  }

  const metaAlcanzada = horas >= META_MENSUAL_HORAS;
  const horasBase = Math.min(horas, META_MENSUAL_HORAS);
  const horasExcedente = Math.max(0, horas - META_MENSUAL_HORAS);
  const tarifaExcedente = getTarifaExcedente(periodo);
  const tarifaBase = metaAlcanzada ? TARIFA_RACHA : TARIFA_BASE;
  const pagoBase = horasBase * tarifaBase;
  const pagoExcedente = horasExcedente * tarifaExcedente;
  const pagoTotal = pagoBase + pagoExcedente;
  return {
    horas, enRacha, tier: 1, metaAlcanzada,
    tarifaBase, horasBase, pagoBase, horasExcedente,
    tarifaExcedente, pagoExcedente, pagoTotal,
    tarifaEfectiva: horas > 0 ? pagoTotal / horas : 0,
    horasTier1: 0, pagoTier1: 0,
  };
}

export {
  TARIFA_BASE,
  TARIFA_RACHA,
  TARIFA_EXCEDENTE,
  TARIFA_CAMBIO_MES,
  META_MENSUAL_HORAS,
  META_T2_HORAS,
  getTarifaExcedente,
  getTarifaTier2,
  getMetaT2Horas,
  getT2Nivel,
  calcPagoCompartido,
};
