"use client";

import { useState } from "react";

export default function CopyBlock({
  titulo,
  canal,
  objetivo,
  texto,
}: {
  titulo: string;
  canal: string;
  objetivo: string;
  texto: string;
}) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <div className="panel flex flex-col rounded-xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] tape text-slate-500">{canal}</p>
          <h3 className="mt-1 text-base font-semibold text-white">{titulo}</h3>
          <p className="mt-1 text-xs text-slate-400">{objetivo}</p>
        </div>
        <button
          onClick={copiar}
          className="shrink-0 rounded border border-lime-400/40 bg-lime-400/10 px-3 py-2 text-[10px] tape text-lime-300 transition hover:bg-lime-400/20"
        >
          {copiado ? "Copiado ✓" : "Copiar guion"}
        </button>
      </div>
      <pre className="mt-4 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-[#1b2531] bg-black/50 p-4 font-mono text-[12.5px] leading-relaxed text-slate-200">
        {texto}
      </pre>
    </div>
  );
}
