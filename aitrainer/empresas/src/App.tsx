import { useEffect, useMemo, useState } from "react";
import { fetchAsesor, fetchAsesores } from "./supabase";
import { cifras, monto, periodos } from "./lib/periodo";
import { VALOR_HORA, type AsesorRow } from "./types";
import ComerciosPanel from "./components/ComerciosPanel";

/** Lee ?asesor de la URL. Es lo que hace que el panel cambie de asesor. */
const asesorDeUrl = (): string =>
  new URLSearchParams(window.location.search).get("asesor")?.trim() || "";

const nf = new Intl.NumberFormat("es-VE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const h = (v: number) => nf.format(v);
const dinero = (v: number) => "$" + nf.format(v);

const MES_CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fechaCorta = (f: string) => {
  const [, m, d] = f.split("-");
  return `${Number(d)} ${MES_CORTO[Number(m) - 1] || ""}`;
};

function Kpi({
  titulo,
  valor,
  pie,
  tono,
}: {
  titulo: string;
  valor: string;
  pie?: string;
  tono?: "verde" | "ambar" | "rojo";
}) {
  return (
    <div className={`kpi ${tono ? "kpi-" + tono : ""}`}>
      <div className="kpi-t">{titulo}</div>
      <div className="kpi-v">{valor}</div>
      {pie ? <div className="kpi-p">{pie}</div> : null}
    </div>
  );
}

export default function App() {
  const [asesor, setAsesor] = useState(asesorDeUrl);
  const [disponibles, setDisponibles] = useState<string[]>([]);
  const [rows, setRows] = useState<AsesorRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState("mes");

  // Sin ?asesor en la URL se ofrece el primero con datos.
  useEffect(() => {
    if (asesor) return;
    fetchAsesores().then((lista) => {
      setDisponibles(lista);
      if (lista[0]) setAsesor(lista[0]);
    });
  }, [asesor]);

  useEffect(() => {
    if (!asesor) return;
    let vivo = true;
    setRows(null);
    setError(null);
    fetchAsesor(asesor)
      .then((r) => {
        if (!vivo) return;
        setRows(r);
        if (!r.length) setError(`Todavia no hay datos scrapeados para "${asesor}".`);
      })
      .catch((e) => {
        if (!vivo) return;
        setError(e.message || String(e));
        setRows([]);
      });
    return () => {
      vivo = false;
    };
  }, [asesor]);

  const ops = useMemo(() => periodos(rows || []), [rows]);
  const c = useMemo(() => cifras(rows || [], periodo), [rows, periodo]);

  // Si el periodo elegido ya no existe (p.ej. cambio de mes), se vuelve a "mes".
  useEffect(() => {
    if (!ops.length) return;
    if (!ops.some((o) => o.v === periodo)) setPeriodo("mes");
  }, [ops, periodo]);

  const cambiarAsesor = (v: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("asesor", v);
    window.history.replaceState({}, "", url.toString());
    setAsesor(v);
  };

  const ultimoScrape = useMemo(() => {
    const t = (rows || []).map((r) => r.scraped_at).filter(Boolean) as string[];
    return t.sort().reverse()[0] || null;
  }, [rows]);

  return (
    <div className="app">
      <header className="cab">
        <div>
          <h1>Empresas · Comercios y asesores</h1>
          <p className="sub">
            Totales por empresa (todos sus asesores suman) y detalle individual. Se paga $
            {VALOR_HORA} la hora.
          </p>
        </div>
        <div className="controles no-imprimir">
          <label className="campo">
            <span>Asesor</span>
            <select value={asesor} onChange={(e) => cambiarAsesor(e.target.value)}>
              {!disponibles.includes(asesor) && asesor ? (
                <option value={asesor}>{asesor}</option>
              ) : null}
              {disponibles.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Periodo</span>
            <select value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
              {ops.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.t}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <ComerciosPanel />

      <div className="cab" style={{ marginTop: 6 }}>
        <div>
          <h2 className="text-[17px] font-bold text-slate-900" style={{ margin: 0 }}>
            Detalle del asesor
          </h2>
          <p className="sub">Horas, QC y monto del periodo elegido para el asesor seleccionado.</p>
        </div>
      </div>

      {error ? (
        <div className="vacio">
          <b>No se pudo cargar la informacion</b>
          <span>{error}</span>
        </div>
      ) : !rows ? (
        <div className="vacio">
          <b>Cargando datos del asesor…</b>
        </div>
      ) : !c.dias ? (
        <div className="vacio">
          <b>Sin horas en este periodo</b>
          <span>Elija otro periodo arriba, o espere a que su gente empiece a grabar.</span>
        </div>
      ) : (
        <>
          <section className="kpis">
            <Kpi
              titulo="Promedio de horas diarias"
              valor={h(c.horas / c.dias)}
              pie={`${c.dias} ${c.dias === 1 ? "dia con produccion" : "dias con produccion"}`}
            />
            <Kpi titulo="Horas aprobadas" valor={h(c.horasAprobadas)} pie="ya pasaron el QC" tono="verde" />
            <Kpi titulo="Rechazadas" valor={h(c.horasRechazadas)} pie="no fueron aprobadas" tono="rojo" />
            <Kpi titulo="En espera del QC" valor={h(c.horasEspera)} pie="aun sin revisar" tono="ambar" />
            <Kpi
              titulo="Producido en los ultimos 3 dias"
              valor={h(c.produccionUltimos3)}
              pie={
                c.ultimos3.length
                  ? c.ultimos3.map((d) => `${fechaCorta(d.fecha)}: ${h(d.horas)}`).join("  ·  ")
                  : undefined
              }
            />
          </section>

          <section className="monto">
            <div>
              <div className="monto-t">Monto logrado hasta ahora</div>
              <div className="monto-sub">
                {h(c.horasAprobadas)} horas aprobadas x ${VALOR_HORA}
              </div>
              <div className="monto-nota">
                {h(c.horas - c.horasAprobadas)} horas sin aprobar no se contabilizan
              </div>
            </div>
            <div className="monto-v">{dinero(monto(c.horasAprobadas))}</div>
          </section>

          {c.equipo.length ? (
            <section className="panel">
              <h3>Equipo</h3>
              <p className="ps">Como lo reporta el panel de EmpowerLink para {asesor}.</p>
              <div className="tabla-wrap">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Asesor</th>
                      <th className="r">Horas</th>
                      <th className="r">Rechazadas</th>
                      <th className="r">En espera</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.equipo.map((p) => (
                      <tr key={p.nombre}>
                        <td>{p.nombre}</td>
                        <td className="r">{h(p.horasTotales)}</td>
                        <td className="r">{h(p.horasRechazadas)}</td>
                        <td className="r">{h(p.horasEspera)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          <footer className="pie">
            {ultimoScrape
              ? `Ultima actualizacion: ${new Date(ultimoScrape).toLocaleString("es-VE")}`
              : "Sin fecha de actualizacion"}
          </footer>
        </>
      )}
    </div>
  );
}
