export const usd = (n: number, digits = 2) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

export const usd0 = (n: number) => usd(n, 0);

/** 15 → "15%", 19.5 → "19.5%" */
export const pct = (n: number) => {
  const r = Math.round(n * 10) / 10;
  return `${Number.isInteger(r) ? r : r.toFixed(1)}%`;
};

export const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const equipos = (n: number) => `${n} ${plural(n, 'equipo', 'equipos')}`;

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export const pad2 = (n: number) => String(n).padStart(2, '0');

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
