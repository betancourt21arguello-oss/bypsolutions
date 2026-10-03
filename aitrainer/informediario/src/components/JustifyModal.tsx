import { useEffect, useState } from "react";
import { fechaBonita } from "../lib/fechas";
import { cn } from "../lib/cn";
import { nombreVisible } from "../lib/nombre";
import type { FilaAgente } from "../types";

/**
 * Atajos de un clic para las justificaciones mas frecuentes.
 *
 * No sustituyen el texto: lo pre-escriben y el supervisor completa lo que
 * falte. Un formulario con un desplegable de motivositextos suele terminar con
 * gente escribiendo "pendiente" en todos; con la sugerencia puesta de salida
 * la mayoria escribe una frase real de tres palabras.
 */
const MOTIVOS = [
  "Sin internet en la zona",
  "Enfermedad",
  "Permiso o vacaciones",
  "Trabajó fuera de la plataforma",
  "Problema con el equipo",
  "Problema con la plataforma",
  "Carga familiar",
  "Sin buzón de correo",
];

export default function JustifyModal({
  fila,
  fechaInforme,
  guardando,
  onCerrar,
  onGuardar,
}: {
  fila: FilaAgente | null;
  fechaInforme: string;
  guardando: boolean;
  onCerrar: () => void;
  onGuardar: (agente: string, texto: string) => void;
}) {
  const [texto, setTexto] = useState("");

  // Se resetea al cambiar de agente: si no, la justificacion que se acaba de
  // escribir se leeria dos veces en la siguiente tarjeta abierta.
  useEffect(() => {
    setTexto(fila?.justificacion ?? "");
  }, [fila]);

  if (!fila) return null;

  const yaTenia = Boolean((fila.justificacion ?? "").trim());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-justificar"
    >
      <div className="animate-fade-in w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
        <header className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="titulo-justificar" className="text-lg font-bold text-slate-800">
              {yaTenia ? "Editar justificación" : "Justificar ausencia"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {nombreVisible(fila.nombre)} · {fila.supervisor} · {fechaBonita(fechaInforme)}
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

        <label className="block text-xs font-semibold text-slate-600" htmlFor="txt-justificacion">
          Motivo
        </label>
        <textarea
          id="txt-justificacion"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={4}
          maxLength={2000}
          autoFocus
          placeholder="Escribe por qué este agente no registró entrada hoy…"
          className="mt-1 w-full resize-y rounded-xl border border-slate-300 p-3 text-sm text-slate-700 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100"
        />

        <div className="mt-2 flex flex-wrap gap-1.5">
          {MOTIVOS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setTexto((t) => (t ? `${t} — ${m}` : m))}
              className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600 transition-colors hover:bg-slate-200"
            >
              + {m}
            </button>
          ))}
        </div>

        <p className="mt-2 text-[10px] text-slate-400">
          {texto.length}/2000. Se guarda en el informe de este día y aparece en el reporte.
        </p>

        <footer className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          {yaTenia ? (
            <button
              type="button"
              disabled={guardando}
              onClick={() => onGuardar(fila.nombre, "")}
              className={cn(
                "rounded-lg px-3 py-2 text-sm font-medium text-rose-600",
                "hover:bg-rose-50 disabled:opacity-40"
              )}
            >
              Borrar justificación
            </button>
          ) : (
            <span />
          )}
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
              disabled={!texto.trim() || guardando}
              onClick={() => onGuardar(fila.nombre, texto)}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {guardando ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
