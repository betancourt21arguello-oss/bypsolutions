"use client";

import { useState } from "react";

const navy = "#0A2A5C";
const navyDeep = "#081F44";
const gold = "#C49A4B";
const cream = "#FAF6EC";

export default function BypManual() {
  const [agents, setAgents] = useState(20);
  const [hours, setHours] = useState(2000);

  const base = 200;
  const bonus = agents * 15;
  const extra = Math.max(0, hours - 2000) * 0.3;
  const total = base + bonus + extra;
  const ok = agents >= 20 && hours >= 2000;

  const weeks = [
    { w: "Semana 1", meta: "5 agentes nuevos", acumulado: "5 activos" },
    { w: "Semana 2", meta: "5 agentes nuevos", acumulado: "10 activos" },
    { w: "Semana 3", meta: "5 agentes nuevos", acumulado: "15 activos" },
    { w: "Semana 4", meta: "5 agentes nuevos", acumulado: "20 activos → deben cerrar el mes con 100h c/u" },
  ];

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#0F172A]">
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');body{font-family:'Inter',sans-serif}`}</style>

      {/* HEADER */}
      <header className="border-b bg-white">
        <div className="mx-auto max-w-[900px] px-6 py-5 flex items-center justify-between">
          <img src="/images/byp-logo.png" alt="Bypsolutions" className="h-10 w-auto object-contain" />
          <span className="text-[11px] font-bold tracking-wide" style={{ color: navy }}>MANUAL DEL RECLUTADOR</span>
        </div>
      </header>

      <main className="mx-auto max-w-[900px] px-6 py-10 space-y-8">

        {/* OBJETIVO ÚNICO */}
        <section className="rounded-2xl p-8 text-white text-center" style={{ background: `linear-gradient(135deg, ${navyDeep}, ${navy})` }}>
          <p className="text-[12px] tracking-[0.2em] opacity-70">TU ÚNICO OBJETIVO</p>
          <h1 className="mt-3 text-[28px] md:text-[34px] font-extrabold leading-tight">
            Garantizar 20 agentes de tu equipo<br />haciendo 100 horas cada mes.
          </h1>
          <p className="mt-3 text-[14px] opacity-80">Todo lo demás es secundario. Si alguien se va, reemplázalo de inmediato.</p>
        </section>

        {/* LAS 4 SEMANAS */}
        <section className="rounded-2xl border bg-white p-6">
          <h2 className="text-[17px] font-extrabold" style={{ color: navy }}>Mes 1: las 4 semanas críticas</h2>
          <p className="mt-1 text-[13px] text-slate-500">5 agentes nuevos cada semana hasta llegar a 20.</p>

          <div className="mt-5 grid grid-cols-4 gap-2">
            {weeks.map((w, i) => (
              <div key={w.w} className="rounded-xl border p-3 text-center" style={{ borderColor: i === 3 ? gold : "#E2E8F0", background: i === 3 ? cream : "white" }}>
                <p className="text-[10px] font-bold text-slate-400">{w.w.toUpperCase()}</p>
                <p className="mt-2 text-[20px] font-extrabold" style={{ color: navy }}>+5</p>
                <p className="mt-1 text-[11px] text-slate-500">{w.acumulado}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-xl bg-slate-50 p-4 text-[13px] leading-relaxed text-slate-600">
            Desde el mes 2 en adelante: no reclutas 20 de nuevo. Solo mantienes los 20. <b style={{ color: navy }}>Si uno sale, entra otro de inmediato.</b>
          </div>
        </section>

        {/* HEADMOUNTS */}
        <section className="rounded-2xl border bg-white p-6">
          <h2 className="text-[17px] font-extrabold" style={{ color: navy }}>Headmounts: recíclalos</h2>
          <div className="mt-4 flex items-center gap-2 text-[13px]">
            <span className="rounded-full px-3 py-1.5 font-bold text-white" style={{ background: navy }}>Recibes</span>
            <span className="text-slate-400">→</span>
            <span className="rounded-full px-3 py-1.5 font-bold text-white" style={{ background: navy }}>Entregas al agente</span>
            <span className="text-slate-400">→</span>
            <span className="rounded-full px-3 py-1.5 font-bold text-white" style={{ background: "#DC2626" }}>Agente se va</span>
            <span className="text-slate-400">→</span>
            <span className="rounded-full px-3 py-1.5 font-bold text-white" style={{ background: gold, color: navyDeep }}>Recuperas headmount</span>
            <span className="text-slate-400">→</span>
            <span className="rounded-full px-3 py-1.5 font-bold text-white" style={{ background: navy }}>Se lo das al reemplazo</span>
          </div>
          <p className="mt-4 text-[13px] text-slate-500">Antes de que alguien se retire, pide el headmount de vuelta. Sin headmount, no reemplazas.</p>
        </section>

        {/* FILTRO */}
        <section className="rounded-2xl border bg-white p-6">
          <h2 className="text-[17px] font-extrabold" style={{ color: navy }}>Filtro de entrada</h2>
          <p className="mt-1 text-[13px] text-slate-500">3 filtros en orden. Si falla alguno, no pasa.</p>

          <div className="mt-5 space-y-3">
            {[
              {
                n: 1,
                title: "Hardware e Internet",
                ok: "iPhone 13+ / S22+ / Pixel 6+ y fibra óptica de subida alta.",
                fail: "Cualquier otro celular o internet ADSL / 4G / satelital.",
              },
              {
                n: 2,
                title: "Test básico, psicométrico y de aptitudes",
                ok: "Aprueba el test.",
                fail: "No aprueba el test.",
              },
              {
                n: 3,
                title: "Firma de documentos",
                ok: "Firma los documentos.",
                fail: "No firma los documentos.",
              },
            ].map((f) => (
              <div key={f.n} className="rounded-xl border p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full text-white text-[12px] font-bold" style={{ background: navy }}>{f.n}</span>
                  <p className="text-[14px] font-bold" style={{ color: navy }}>{f.title}</p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-[13px]">
                  <div className="rounded-lg bg-green-50 border border-green-200 p-3">
                    <p className="font-bold text-green-800">✔ Aprobado</p>
                    <p className="mt-1 text-green-900">{f.ok}</p>
                  </div>
                  <div className="rounded-lg bg-red-50 border border-red-200 p-3">
                    <p className="font-bold text-red-800">✘ Rechazo automático</p>
                    <p className="mt-1 text-red-900">{f.fail}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* PAGO + CALCULADORA */}
        <section className="rounded-2xl border-2 overflow-hidden" style={{ borderColor: gold }}>
          <div className="grid md:grid-cols-2">
            <div className="p-6 bg-white">
              <h2 className="text-[17px] font-extrabold" style={{ color: navy }}>Tu pago (mes vencido)</h2>
              <ul className="mt-4 space-y-2 text-[13px]">
                <li className="flex justify-between border-b pb-2"><span className="text-slate-500">Base</span><span className="font-bold">$200</span></li>
                <li className="flex justify-between border-b pb-2"><span className="text-slate-500">$15 x agente con 100h</span><span className="font-bold">hasta $300</span></li>
                <li className="flex justify-between"><span className="text-slate-500">$0.30 x hora sobre 2,000h</span><span className="font-bold">sin límite</span></li>
              </ul>
              <p className="mt-4 text-[12px] text-slate-400">Meta mínima esperada: 20 agentes + 2,000 horas en tu equipo.</p>
            </div>

            <div className="p-6 text-white" style={{ background: navyDeep }}>
              <p className="text-[13px] font-bold">🧮 Calculadora</p>

              <label className="mt-4 flex justify-between text-[12px] opacity-80"><span>Agentes con 100h</span><span className="font-bold" style={{ color: gold }}>{agents}</span></label>
              <input type="range" min={0} max={30} value={agents} onChange={(e) => { const a = +e.target.value; setAgents(a); if (hours > a * 160) setHours(a * 160); }} className="w-full accent-[#C49A4B]" />

              <label className="mt-4 flex justify-between text-[12px] opacity-80"><span>Horas totales del equipo</span><span className="font-bold" style={{ color: gold }}>{hours}</span></label>
              <input type="range" min={0} max={4800} step={50} value={hours} onChange={(e) => setHours(Math.min(+e.target.value, agents * 160))} className="w-full accent-[#C49A4B]" />
              <p className="mt-1 text-[10px] opacity-60">Máx {agents * 160}h ({agents} agentes × 160h)</p>

              <div className="mt-5 rounded-xl bg-white/10 p-4">
                <div className="flex justify-between text-[22px] font-extrabold">
                  <span>Total</span>
                  <span style={{ color: gold }}>${total.toFixed(2)}</span>
                </div>
                <p className={`mt-2 text-center text-[11px] font-bold rounded-full py-1 ${ok ? "bg-green-500" : "bg-red-500/30 border border-red-400"}`}>
                  {ok ? "✅ Meta mínima cumplida" : "⚠️ Falta llegar a 20 agentes / 2,000h"}
                </p>
              </div>
            </div>
          </div>
        </section>

        <p className="text-center text-[11px] text-slate-400 pb-6">Bypsolutions BPO • Confidencial • Proyecto Empowerlink BPO</p>
      </main>
    </div>
  );
}
