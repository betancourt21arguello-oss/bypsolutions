export interface PagoResult {
  total: number;
  baseRate: number;
  extraRate: number;
  effectiveRate: number;
  hoursAtBase: number;
  hoursAtExtra: number;
}

const BASE_RATE = 2.00;
const RACHA_RATE = 2.50;
const EXTRA_RATE = 3.3344;
const META_HOURS = 100;

export function calcPago(totalHours: number, _enRacha: boolean): PagoResult {
  const metaAlcanzada = totalHours >= META_HOURS;
  const tarifaBase = metaAlcanzada ? RACHA_RATE : BASE_RATE;
  
  if (totalHours <= META_HOURS) {
    const total = totalHours * tarifaBase;
    return {
      total,
      baseRate: tarifaBase,
      extraRate: EXTRA_RATE,
      effectiveRate: tarifaBase,
      hoursAtBase: totalHours,
      hoursAtExtra: 0,
    };
  }

  const basePay = META_HOURS * tarifaBase;
  const extraHours = totalHours - META_HOURS;
  const extraPay = extraHours * EXTRA_RATE;
  const total = basePay + extraPay;
  const effectiveRate = total / totalHours;

  return {
    total,
    baseRate: tarifaBase,
    extraRate: EXTRA_RATE,
    effectiveRate,
    hoursAtBase: META_HOURS,
    hoursAtExtra: extraHours,
  };
}

export function getProjectedRate(enRacha: boolean): number {
  return BASE_RATE;
}

export function getCurrentRate(hours: number, enRacha: boolean): number {
  if (hours >= META_HOURS) return RACHA_RATE;
  return BASE_RATE;
}