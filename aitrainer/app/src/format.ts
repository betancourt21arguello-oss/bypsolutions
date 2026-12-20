const MONTHS_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const MONTHS_SHORT_ES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

const DAYS_SHORT_ES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export function formatUsd(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

export function formatHours(hours: number, decimals = 2): string {
  const n = Number.isFinite(hours) ? hours : 0;
  return `${n.toFixed(decimals)} h`;
}

export function formatHoursShort(hours: number): string {
  const n = Number.isFinite(hours) ? hours : 0;
  if (n === 0) return "0 h";
  if (n < 0.1) return `${n.toFixed(2)} h`;
  return `${n.toFixed(2)} h`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = String(monthKey || "").split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  return `${MONTHS_ES[m - 1]} ${y}`;
}

export function formatYmd(ymd: string | null | undefined): string {
  if (!ymd) return "—";
  const [y, m, d] = String(ymd).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return `${d} ${MONTHS_SHORT_ES[m - 1]} ${y}`;
}

export function formatYmdWeekday(ymd: string): { day: string; num: string } {
  const [y, m, d] = String(ymd).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return { day: "—", num: "" };
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return { day: DAYS_SHORT_ES[dt.getUTCDay()], num: String(d) };
}

export function formatVeDateTime(iso: string | null | undefined): string {
  if (!iso) return "Sin sincronizar";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "—";
  try {
    return (
      new Intl.DateTimeFormat("es-VE", {
        timeZone: "America/Caracas",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(t)) + " VE"
    );
  } catch {
    return new Date(t).toLocaleString();
  }
}

export function initialsFrom(name: string): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "AT";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function orgLabel(org: string | null | undefined): string {
  const v = String(org || "").toLowerCase();
  if (v === "commercial") return "Comercial";
  if (v === "residential") return "Residencial";
  return "Actividad";
}
