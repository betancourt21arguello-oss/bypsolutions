"use client";

import { useEffect, useState } from "react";
import { EXAMEN } from "@/lib/contenido";
import { Card } from "@/components/ui";

type Intento = {
  id: number;
  vendedor: string;
  aciertos: number;
  total: number;
  aprobado: boolean;
  createdAt: string;
};

export default function Quiz() {
  const [nombre, setNombre] = useState("");
  const [respuestas, setRespuestas] = useState<Record<string, number>>({});
  const [resultado, setResultado] = useState<{
    aciertos: number;
    total: number;
    aprobado: boolean;
  } | null>(null);
  const [intentos, setIntentos] = useState<Intento[]>([]);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    fetch("/api/certificacion")
      .then((r) => r.json())
      .then((d) => setIntentos(d.intentos ?? []))
      .catch(() => setIntentos([]));
  }, []);

  const respondidas = Object.keys(respuestas).length;

  async function enviar() {
    setEnviando(true);
    const payload: Record<string, string> = {};
    Object.entries(respuestas).forEach(([k, v]) => (payload[k] = String(v)));
    const res = await fetch("/api/certificacion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vendedor: nombre, respuestas: payload }),
    });
    const data = await res.json();
    if (data.intento) {
      setResultado({
        aciertos: data.intento.aciertos,
        total: data.intento.total,
        aprobado: data.intento.aprobado,
      });
    }
    const refreshed = await fetch("/api/certificacion").then((r) => r.json());
    setIntentos(refreshed.intentos ?? []);
    setEnviando(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="space-y-5">
      {resultado && (
        <div
          className={`panel scan relative overflow-hidden rounded-2xl border p-6 ${
            resultado.aprobado ? "border-lime-400/50" : "border-rose-500/50"
          }`}
        >
          <p className="text-[10px] tape text-slate-500">Resultado de la certificación</p>
          <p className="mt-2 text-4xl font-black tabular-nums">
            {resultado.aciertos}
            <span className="text-xl text-slate-500">/{resultado.total}</span>
          </p>
          <p
            className={`mt-2 text-sm font-semibold ${
              resultado.aprobado ? "text-lime-300" : "text-rose-300"
            }`}
          >
            {resultado.aprobado
              ? `✅ Certificado: ${nombre || "Vendedor"} está habilitado(a) para vender B2C y B2B.`
              : "❌ No aprobado. Relee B2C y B2B y vuelve a intentarlo. En la calle este error cuesta dinero."}
          </p>
          {!resultado.aprobado && (
            <button
              onClick={() => {
                setResultado(null);
                setRespuestas({});
              }}
              className="mt-4 rounded bg-acid px-4 py-2 text-[11px] font-bold tape text-black"
            >
              Reintentar examen
            </button>
          )}
        </div>
      )}

      <Card>
        <label className="block">
          <span className="text-[10px] tape text-slate-500">Tu nombre (queda registrado)</span>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej: Carlos Méndez"
            className="mt-2 w-full rounded-lg border border-[#1b2531] bg-black/40 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-600 focus:border-lime-400/60"
          />
        </label>

        <div className="mt-6 space-y-6">
          {EXAMEN.map((q, i) => {
            const elegida = respuestas[q.id];
            const mostrar = resultado !== null;
            return (
              <div key={q.id}>
                <p className="text-sm font-semibold text-white">
                  <span className="mr-2 tape text-[11px] text-slate-500">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {q.pregunta}
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {q.opciones.map((op, idx) => {
                    const activo = elegida === idx;
                    const correcta = idx === q.correcta;
                    let cls =
                      "border-[#1b2531] bg-black/30 text-slate-300 hover:border-slate-600";
                    if (mostrar && correcta) cls = "border-lime-400/60 bg-lime-400/10 text-lime-200";
                    else if (mostrar && activo && !correcta)
                      cls = "border-rose-500/60 bg-rose-500/10 text-rose-200";
                    else if (activo) cls = "border-lime-400 bg-lime-400/10 text-lime-200";
                    return (
                      <button
                        key={op}
                        type="button"
                        disabled={mostrar}
                        onClick={() => setRespuestas({ ...respuestas, [q.id]: idx })}
                        className={`rounded-lg border px-3 py-2 text-left text-xs transition ${cls}`}
                      >
                        {op}
                      </button>
                    );
                  })}
                </div>
                {mostrar && (
                  <p className="mt-2 text-[11px] text-slate-400">
                    <span className="tape text-slate-500">POR QUÉ:</span> {q.porQue}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            onClick={enviar}
            disabled={respondidas < EXAMEN.length || enviando}
            className="rounded bg-acid px-5 py-2.5 text-[11px] font-bold tape text-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            {enviando ? "Calificando…" : "Enviar examen"}
          </button>
          <span className="text-xs text-slate-500">
            {respondidas}/{EXAMEN.length} respondidas · apruebas con 10 correctas
          </span>
        </div>
      </Card>

      {intentos.length > 0 && (
        <Card>
          <p className="text-[10px] tape text-slate-500">Últimos intentos registrados</p>
          <ul className="mt-3 space-y-1.5 text-xs tabular-nums">
            {intentos.map((it) => (
              <li key={it.id} className="flex justify-between border-b border-[#131b24] pb-1.5">
                <span className="text-slate-300">{it.vendedor}</span>
                <span className={it.aprobado ? "text-lime-300" : "text-rose-300"}>
                  {it.aciertos}/{it.total} {it.aprobado ? "· Aprobado" : "· Reprobado"}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
