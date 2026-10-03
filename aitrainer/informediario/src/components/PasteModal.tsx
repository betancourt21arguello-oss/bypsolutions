import { useEffect, useMemo, useState } from "react";
import { parsearYResolver, type ResultadoParseo } from "../lib/checkin";
import { fechaBonita } from "../lib/fechas";
import { cn } from "../lib/cn";
import { nombreVisible } from "../lib/nombre";
import type { AgenteRoster } from "../types";
import { FUENTE_SALIDA, type CheckinParaGuardar } from "../lib/metricas";

/** Una fila editable del pegado, ya resuelta contra el equipo. */
interface Fila {
  recolector: string;
  estado: "resuelto" | "ambiguo" | "desconocido";
  /** Nombre canonico; el usuario lo puede cambiar con el selector. */
  agente: string | null;
  candidatos: string[];
  horaInicio: string | null;
  horasProyectadas: number | null;
  tareasProyectadas: number | null;
  faltantes: string[];
  fechaDeclarada: string | null;
  crudo: string;
  /**
   * El mensaje es un CHECK-OUT (salida), no una entrada.
   *
   * No es un detalle cosmetico: la salida no trae "tiempo proyectado", asi que
   * si se guardara como check-in dejaria las horas proyectadas de esa persona
   * en NULL y el % de cumplimiento del dia caeria por un dato que si existe.
   */
  esCheckOut: boolean;
}

/**
 * Pegar los mensajes de WhatsApp y cruzarlos con el equipo.
 *
 * El pegado se parsea mientras se escribe (71 nombres por bloque son gratis) y
 * se muestra el resultado antes de guardar: el supervisor ve "6 detectados, 5
 * vinculados, 1 ambiguo" y decide, en vez de que el programa le aplique una
 * suposicion silenciosa.
 *
 * Lo ambiguo NUNCA se resuelve solo. Con tres "Valentina" en el equipo, elegir
 * una al azar significaria atribuir horas y una justificacion a la persona
 * equivocada, que es peor que pedir un clic.
 */
export default function PasteModal({
  abierto,
  onCerrar,
  roster,
  fechaInforme,
  guardando,
  onGuardar,
}: {
  abierto: boolean;
  onCerrar: () => void;
  roster: AgenteRoster[];
  fechaInforme: string;
  guardando: boolean;
  onGuardar: (items: CheckinParaGuardar[]) => void;
}) {
  const [texto, setTexto] = useState("");
  const [filas, setFilas] = useState<Fila[]>([]);
  const [resumen, setResumen] = useState<ResultadoParseo | null>(null);

  /**
   * El pegado se guarda en localStorage POR DIA al escribir.
   *
   * Por dia, y no una sola clave global: si queda el pegado de ayer en la
   * pantalla de hoy, un clic en "Guardar" duplica el parte de ayer con la fecha
   * de hoy. La clave se borra recien cuando el guardado se CONFIRMA, para que
   * recargar a mitad de la pegada no haga perder 40 lineas tecleadas.
   */
  const clavePegado = `byp_informediario_pegado_${fechaInforme}`;

  useEffect(() => {
    if (!abierto) return;
    try {
      setTexto(localStorage.getItem(clavePegado) ?? "");
    } catch {
      /* modo privado / cuota llena: se sigue sin persistir */
    }
  }, [abierto, clavePegado]);

  const alEscribir = (valor: string) => {
    setTexto(valor);
    try {
      if (valor.trim()) localStorage.setItem(clavePegado, valor);
      else localStorage.removeItem(clavePegado);
    } catch {
      /* sin persistencia no se rompe la app */
    }
  };

  /** Se llama cuando la base confirma el guardado: ahora si se puede borrar. */
  useEffect(() => {
    if (abierto || guardando) return;
    try {
      localStorage.removeItem(clavePegado);
    } catch {
      /* nada que hacer */
    }
  }, [abierto, guardando, clavePegado]);

  useEffect(() => {
    if (!abierto) return;
    const r = parsearYResolver(texto, roster);
    setResumen(r);
    setFilas(
      r.checkins.map((c) => ({
        recolector: c.recolector,
        estado: c.estado,
        agente: c.agente,
        candidatos: c.candidatos,
        horaInicio: c.horaInicio,
        horasProyectadas: c.horasProyectadas,
        tareasProyectadas: c.tareasProyectadas,
        faltantes: c.faltantes,
        fechaDeclarada: c.fechaDeclarada,
        crudo: c.crudo,
        esCheckOut: c.esCheckOut,
      }))
    );
  }, [texto, roster, abierto]);

  // Mensajes que declaran una fecha distinta a la del informe. No se bloquea el
  // guardado (la fecha del mensaje suele ser un typo, p. ej. 29/10 por 29/09)
  // pero se avisa: el dato se esta leyendo de mas y hay que saberlo.
  const fechasDistintas = useMemo(
    () => filas.filter((f) => f.fechaDeclarada && f.fechaDeclarada !== fechaInforme),
    [filas, fechaInforme]
  );

  const paraGuardar: CheckinParaGuardar[] = filas
    .filter((f) => f.estado === "resuelto" && f.agente)
    .map((f) => ({
      agente: f.agente as string,
      recolector_raw: f.recolector,
      hora_inicio: f.horaInicio,
      horas_proyectadas: f.horasProyectadas,
      tareas_proyectadas: f.tareasProyectadas,
      // La salida se guarda con su propia fuente: queda registrada (la persona
      // reporto en el grupo) sin entrar en el grupo "proyecto N horas", que es
      // donde vive el % de cumplimiento.
      fuente: f.esCheckOut ? FUENTE_SALIDA : "whatsapp",
    }));

  if (!abierto) return null;

  const actualizar = (i: number, parche: Partial<Fila>) =>
    setFilas((prev) => prev.map((f, j) => (j === i ? { ...f, ...parche } : f)));

  const vinculadas = filas.filter((f) => f.estado === "resuelto" && f.agente).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-pegar"
    >
      <div className="animate-fade-in w-full max-w-3xl rounded-2xl bg-white p-5 shadow-2xl">
        <header className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="titulo-pegar" className="text-lg font-bold text-slate-800">
              Pegar check-ins de WhatsApp
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Copia el bloque de mensajes del grupo y pégalo aquí. Se reconoce solo.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg px-2 py-1 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Cerrar"
          >
            ✕
          </button>
        </header>

        <textarea
          value={texto}
          onChange={(e) => alEscribir(e.target.value)}
          placeholder={
            "[8:08 a. m., 29/9/2026] Daniela Páez: 🟢 CHECK-IN | LOTE POV\n" +
            "\n" +
            "👤 Recolector: Daymir Rojas\n" +
            "📅 Fecha: 29 de septiembre 2026\n" +
            "🕐 Hora de inicio: 11am\n" +
            "⏱️ Tiempo proyectado: 4 horas\n" +
            "🥇 Tareas proyectadas: 6 tareas"
          }
          rows={9}
          spellCheck={false}
          className="w-full resize-y rounded-xl border border-slate-300 p-3 font-mono text-[11px] leading-relaxed text-slate-700 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100"
          aria-label="Mensajes de WhatsApp"
        />

        {/* Resumen del parseo: lo primero que hay que ver, antes de la lista. */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-semibold text-slate-600">Detectado:</span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold text-slate-700">
            {filas.length}
          </span>
          <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-700">
            {vinculadas} vinculados
          </span>
          {resumen && resumen.sinVincular > 0 && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-800">
              {resumen.sinVincular} por definir
            </span>
          )}
          {resumen && resumen.incompletos > 0 && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-800">
              {resumen.incompletos} incompletos
            </span>
          )}
          {resumen && resumen.duplicados > 0 && (
            <span className="rounded bg-sky-100 px-1.5 py-0.5 font-bold text-sky-700">
              {resumen.duplicados} reenvíos (se conserva el último)
            </span>
          )}
          {resumen && resumen.checkOuts > 0 && (
            <span
              className="rounded bg-violet-100 px-1.5 py-0.5 font-bold text-violet-700"
              title="Mensajes de CHECK-OUT: la persona avisó que salió. Se guardan, pero no cuentan como horas proyectadas."
            >
              {resumen.checkOuts} check-out (salida)
            </span>
          )}
          {resumen && resumen.otros > 0 && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500">
              {resumen.otros} mensajes de charla (ignorados)
            </span>
          )}
        </div>

        {fechasDistintas.length > 0 && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-900 ring-1 ring-amber-200">
            ⚠️ {fechasDistintas.length} mensaje
            {fechasDistintas.length > 1 ? "s declaran" : " declara"} una fecha distinta a la del
            informe ({fechaBonita(fechaInforme)}). Se guardan igual bajo la fecha del informe.
          </p>
        )}


        {/* Lista editable */}
        {filas.length > 0 && (
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-2">
            {filas.map((f, i) => (
              <div
                key={i}
                className={cn(
                  "flex flex-wrap items-center gap-2 rounded-lg border bg-white px-2.5 py-2 text-xs",
                  f.estado === "resuelto" ? "border-emerald-200" : "border-amber-300"
                )}
              >
                <span
                  className={cn(
                    "flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold",
                    f.esCheckOut
                      ? "bg-violet-100 text-violet-700"
                      : "bg-emerald-100 text-emerald-700"
                  )}
                >
                  {f.esCheckOut ? "🔴 salida" : "🟢 entrada"}
                </span>
                <span
                  className="w-28 shrink-0 truncate font-medium text-slate-500"
                  title={f.recolector}
                >
                  {f.recolector}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  →
                </span>

                {f.estado === "resuelto" ? (
                  <span className="min-w-0 flex-1 truncate font-semibold text-slate-800">
                    {f.agente ? nombreVisible(f.agente) : ""}
                    {f.faltantes.length > 0 && (
                      <span className="ml-1 text-[10px] font-normal text-amber-700">
                        (falta {f.faltantes.join(", ")})
                      </span>
                    )}
                  </span>
                ) : f.estado === "ambiguo" ? (
                  <label className="flex min-w-0 flex-1 items-center gap-1">
                    <span className="shrink-0 text-[10px] text-amber-700">¿cuál?</span>
                    <select
                      value={f.agente ?? ""}
                      onChange={(e) => actualizar(i, { agente: e.target.value || null })}
                      className="min-w-0 flex-1 rounded border border-amber-300 px-1.5 py-1 text-xs"
                      aria-label={`Agente para ${f.recolector}`}
                    >
                      <option value="">— elige —</option>
                      {f.candidatos.map((c) => (
                        <option key={c} value={c}>
                          {nombreVisible(c)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <span className="min-w-0 flex-1 text-amber-800">
                    No existe en el equipo — no se puede guardar
                  </span>
                )}

                {f.estado === "resuelto" && (
                  <label className="flex items-center gap-1 text-[10px] text-slate-500">
                    h
                    <input
                      type="number"
                      min={0}
                      max={24}
                      step={0.5}
                      value={f.horasProyectadas ?? ""}
                      onChange={(e) =>
                        actualizar(i, {
                          horasProyectadas:
                            e.target.value === "" ? null : Number(e.target.value),
                        })
                      }
                      className="w-14 rounded border border-slate-300 px-1 py-0.5 text-xs"
                      aria-label={`Horas proyectadas de ${f.recolector}`}
                    />
                  </label>
                )}
              </div>
            ))}
          </div>
        )}

        <footer className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <p className="text-[11px] text-slate-400">
            Se guardarán {paraGuardar.length} check-in
            {paraGuardar.length === 1 ? "" : "s"} del {fechaBonita(fechaInforme)}.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCerrar}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={paraGuardar.length === 0 || guardando}
              onClick={() => onGuardar(paraGuardar)}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {guardando ? "Guardando…" : `Guardar ${paraGuardar.length} check-in`}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

