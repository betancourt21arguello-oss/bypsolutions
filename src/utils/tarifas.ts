export interface PagoResult {
  total: number;
  baseRate: number;
  extraRate: number;
  effectiveRate: number;
  hoursAtBase: number;
  hoursAtExtra: number;
}

const BASE_RATE = 2.50;
const EXTRA_RATE = 3.3344;
const META_HOURS = 100;

export function calcPago(totalHours: number, _enRacha: boolean): PagoResult {
  if (totalHours <= META_HOURS) {
    const total = totalHours * BASE_RATE;
    return {
      total,
      baseRate: BASE_RATE,
      extraRate: EXTRA_RATE,
      effectiveRate: BASE_RATE,
      hoursAtBase: totalHours,
      hoursAtExtra: 0,
    };
  }

  const basePay = META_HOURS * BASE_RATE;
  const extraHours = totalHours - META_HOURS;
  const extraPay = extraHours * EXTRA_RATE;
  const total = basePay + extraPay;
  const effectiveRate = total / totalHours;

  return {
    total,
    baseRate: BASE_RATE,
    extraRate: EXTRA_RATE,
    effectiveRate,
    hoursAtBase: META_HOURS,
    hoursAtExtra: extraHours,
  };
}

export function getProjectedRate(enRacha: boolean): number {
  return enRacha ? BASE_RATE : 2.00;
}

export function getCurrentRate(hours: number, enRacha: boolean): number {
  if (hours >= META_HOURS) return BASE_RATE;
  return enRacha ? BASE_RATE : 2.00;
}