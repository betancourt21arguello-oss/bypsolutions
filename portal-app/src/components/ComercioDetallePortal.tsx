/**
 * Portal de detalles de un comercio.
 *
 * Se abre al hacer clic en el nombre del comercio en "Asesores Comerciales
 * activos". Es un modal (no una ruta) porque el portal se sirve como bundle
 * estatico en Cloudflare Pages: una ruta /comercio/:id daria 404 sin fallback
 * de SPA.
 *
 * Metricas: business_name, owner_name, mejor_dia_horas, mejor_dia_fecha,
 * total_horas (ventana de 14 dias del panel), promedio_14d, dias_con_produccion
 * + horas del mes y total de la empresa (varios asesores suman).
 */
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Building2, CalendarDays, Clock, TrendingUp, Trophy, User, X, Users } from "lucide-react";

export interface ComercioDetalle {
  nombre: string;
  empresa: string | null;
  businessName: string | null;
  ownerName: string | null;
  horasMes: number;
  totalHoras: number;
  promedio14d: number;
  mejorDiaHoras: number;
  mejorDiaFecha: string | null;
  diasConProduccion: number;
  empresaTotalHoras: number;
  empresaAgentes: number;
  ajusteManualMinutos: number;
  supervisorNombre: string | null;
  referrer: string | null;
  umbralHoras: number;
  bonoCalifica: boolean;
  bonoUsd: number;
  detalleEmpresa: { nombre: string; horas_mes: number }[];
}

const nf = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const h = (v: number) => nf.format(v);
const usd = (v: number) => "$" + nf.format(v);

const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function fechaCorta(f: string | null): string {
  if (!f) return "—";
  const [, m, d] = f.split("-");
  return `${Number(d)} ${MES[Number(m) - 1] ?? ""}`;
}

function Metrica({
  icon: Icon,
  etiqueta,
  valor,
  pie,
  tono,
}: {
  icon: typeof Clock;
  etiqueta: string;
  valor: string;
  pie?: string;
  tono?: "verde" | "ambar";
}) {
  return (
    <div
      className={`rounded-2xl border bg-white/80 p-3.5 backdrop-blur-sm ${
        tono === "verde" ? "border-emerald-200" : tono === "ambar" ? "border-amber-200" : "border-slate-100"
      }`}
    >
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
        <Icon className="h-3.5 w-3.5" />
        {etiqueta}
      </div>
      <div className="mt-1 text-xl font-black tabular-nums text-slate-900">{valor}</div>
      {pie ? <div className="text-[11px] font-medium text-slate-400">{pie}</div> : null}
    </div>
  );
}

export default function ComercioDetallePortal({
  data,
  onClose,
}: {
  data: ComercioDetalle | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!data) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [data, onClose]);

  if (!data) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-900/45 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detalles de ${data.nombre}`}
        onClick={(e) => e.stopPropagation()}
        className="comercio-modal max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:max-w-2xl sm:rounded-3xl"
      >
        <header className="sticky top-0 z-10 bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="absolute right-3 top-3 rounded-full bg-white/15 p-1.5 text-white transition-colors hover:bg-white/30"
          >
            <X className="h-4 w-4" />
          </button>
          <h2 className="pr-8 text-lg font-black text-white">{data.nombre}</h2>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-blue-100">
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5" />
              {data.businessName ?? data.empresa ?? "Sin empresa vinculada"}
            </span>
            <span className="inline-flex items-center gap-1">
              <User className="h-3.5 w-3.5" />
              {data.ownerName ?? "—"}
            </span>
          </div>
        </header>

        <div className="space-y-4 p-5">
          {/* Total de la empresa: es lo que manda para el pago y el bono. */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Total de la empresa
              </div>
              <div className="text-[13px] font-semibold text-slate-800">
                {h(data.empresaTotalHoras)} h · {data.empresaAgentes}{" "}
                {data.empresaAgentes === 1 ? "asesor" : "asesores"} ·{" "}
                {usd(data.empresaTotalHoras * 3)}
              </div>
            </div>
            <div
              className={`rounded-full px-3 py-1 text-[11.5px] font-bold ${
                data.bonoCalifica
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-white text-slate-500 ring-1 ring-slate-200"
              }`}
            >
              {data.bonoCalifica
                ? `Bono referido ${usd(data.bonoUsd)}`
                : `Faltan ${h(Math.max(0, data.umbralHoras - data.empresaTotalHoras))} h para el bono`}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <Metrica
              icon={Clock}
              etiqueta="Horas del mes"
              tono="verde"
              valor={`${h(data.horasMes)} h`}
              pie={
                data.ajusteManualMinutos
                  ? `+${data.ajusteManualMinutos} min ajustados`
                  : "base del pago y del bono"
              }
            />
            <Metrica
              icon={TrendingUp}
              etiqueta="Total panel"
              valor={`${h(data.totalHoras)} h`}
              pie="últimos 14 días"
            />
            <Metrica icon={TrendingUp} etiqueta="Promedio 14d" valor={`${h(data.promedio14d)} h/d`} />
            <Metrica icon={CalendarDays} etiqueta="Días con producción" valor={String(data.diasConProduccion)} />
            <Metrica
              icon={Trophy}
              etiqueta="Mejor día"
              tono="ambar"
              valor={`${h(data.mejorDiaHoras)} h`}
              pie={fechaCorta(data.mejorDiaFecha)}
            />
          </div>

          {data.detalleEmpresa.length > 1 && (
            <div className="rounded-2xl border border-slate-100 bg-white p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                <Users className="h-3.5 w-3.5" /> Aporte por asesor
              </div>
              <table className="w-full border-collapse">
                <tbody>
                  {data.detalleEmpresa.map((d) => (
                    <tr key={d.nombre} className="border-t border-slate-50 first:border-t-0">
                      <td className="py-1.5 text-[12.5px] text-slate-700">{d.nombre}</td>
                      <td className="py-1.5 text-right text-[12.5px] font-semibold tabular-nums text-slate-900">
                        {h(d.horas_mes)} h
                      </td>
                      <td className="w-16 py-1.5 text-right text-[11.5px] tabular-nums text-slate-400">
                        {data.empresaTotalHoras > 0
                          ? `${Math.round((d.horas_mes / data.empresaTotalHoras) * 100)}%`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
            <span>
              Supervisor: <b className="font-semibold text-slate-600">{data.supervisorNombre ?? "—"}</b>
            </span>
            <span>
              Referrer: <b className="font-semibold text-slate-600">{data.referrer ?? "sin referrer"}</b>
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
