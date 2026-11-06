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
  const minHours = agents * 100;
  const extra = Math.max(0, hours - minHours) * 0.15;
  const eliteBonus = agents > 0 && hours / agents >= 150 ? 50 : 0;
  const total = base + bonus + extra + eliteBonus;
  const ok = agents >= 20 && hours >= minHours;
  const elite = agents > 0 && hours / agents >= 150;

  const weeks = [
    { w: "Semana 1", meta: "5 agentes nuevos", acumulado: "5 activos" },
    { w: "Semana 2", meta: "5 agentes nuevos", acumulado: "10 activos" },
    { w: "Semana 3", meta: "5 agentes nuevos", acumulado: "15 activos" },
    { w: "Semana 4", meta: "5 agentes nuevos", acumulado: "20 activos → deben cerrar el mes con 100h c/u" },
  ];

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#0F172A]">
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');body{font-family:'Inter',sans-serif}@keyframes elitePulse{0%,100%{box-shadow:0 0 0 0 rgba(196,154,75,0.6)}50%{box-shadow:0 0 0 8px rgba(196,154,75,0)}}@keyframes eliteShine{0%{background-position:-200% center}100%{background-position:200% center}}.elite-active{animation:elitePulse 2s infinite}.elite-shine{background:linear-gradient(90deg,${navyDeep} 0%,${gold} 50%,${navyDeep} 100%);background-size:200% auto;animation:eliteShine 3s linear infinite}`}</style>

      {/* HEADER */}
      <header className="border-b bg-white">
        <div className="mx-auto max-w-[900px] px-4 py-4 sm:px-6 sm:py-5 flex items-center gap-3">
          <img src="https://bypsolutionsbpo.com/img/logo.png" alt="Bypsolutions" className="h-8 w-auto sm:h-10 object-contain" />
          <span className="text-[11px] sm:text-xs font-bold tracking-wide leading-tight" style={{ color: navy }}>
            MANUAL DEL<br className="sm:hidden" /> RECLUTADOR
          </span>
          <a href="/clientes-comerciales" className="ml-auto rounded-full border px-3 py-1.5 text-[11px] sm:text-xs font-bold hover:bg-slate-50" style={{ borderColor: gold, color: navy }}>
            Clientes Comerciales →
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[900px] px-4 py-6 sm:px-6 sm:py-10 space-y-6 sm:space-y-8">

        {/* OBJETIVO ÚNICO */}
        <section className="rounded-2xl p-6 sm:p-8 text-white text-center" style={{ background: `linear-gradient(135deg, ${navyDeep}, ${navy})` }}>
          <p className="text-[11px] sm:text-xs tracking-[0.2em] opacity-70 font-semibold">TU ÚNICO OBJETIVO</p>
          <h1 className="mt-3 text-[22px] sm:text-[28px] md:text-[34px] font-extrabold leading-tight">
            Garantizar 20 agentes de tu equipo<br />haciendo 100 horas cada mes.
          </h1>
          <p className="mt-3 text-[13px] sm:text-sm opacity-80">Todo lo demás es secundario. Si alguien se va, reemplázalo de inmediato.</p>
        </section>

        {/* INFORMACIÓN CLAVE */}
        <section className="rounded-2xl border bg-white p-5 sm:p-6 space-y-6 sm:space-y-8">
          <div>
            <h2 className="text-base sm:text-[17px] font-extrabold" style={{ color: navy }}>📱 1. ¿De qué trata el trabajo de los agentes?</h2>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed">Nuestros agentes grabarán videos en primera persona (POV) de sus tareas cotidianas en casa (limpiar, cocinar, organizar).</p>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed"><b>El equipo:</b> Usarán su propio teléfono (solo iPhone 13+, Samsung S22+ o Pixel 6+) y un soporte de cabeza (headmount) que la empresa les enviará gratis a su casa.</p>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed"><b>El propósito:</b> Estos videos se usan para entrenar Inteligencia Artificial y robótica. No se graban rostros.</p>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed"><b>La meta:</b> Cada agente debe grabar un mínimo de 100 horas al mes.</p>
          </div>
          <div>
            <h2 className="text-base sm:text-[17px] font-extrabold" style={{ color: navy }}>🎯 2. Tus responsabilidades como Reclutador (Account Manager)</h2>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed">Tu objetivo no es solo contratar, sino retener y liderar a tu equipo para que cumplan sus horas.</p>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed"><b>Filtrar:</b> Asegurar que cada candidato tenga el teléfono correcto y fibra óptica. (Filtro estricto).</p>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed"><b>Contratar:</b> Sumar un mínimo de 5 agentes calificados a la semana.</p>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed"><b>Retener:</b> Mantener una cartera activa de 20 agentes mínimos.</p>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed"><b>Seguimiento:</b> Monitorear diariamente a tus agentes y escribirles para asegurar que cumplan su cuota diaria (aprox. 3.3 horas/día) para llegar a las 100 horas mensuales. Si alguien se retira, debes reemplazarlo rápido.</p>
          </div>
          <div>
            <h2 className="text-base sm:text-[17px] font-extrabold" style={{ color: navy }}>💰 3. Tu Estructura de Pagos (Mes Vencido)</h2>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed">Ganarás un sueldo híbrido diseñado para premiar el éxito de tu equipo:</p>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed">💵 <b>Salario Base:</b> $200 USD mensuales fijos por cumplir tus funciones de gestión.</p>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed">🏆 <b>Bono por Agente:</b> $15 USD extra por cada agente de tu cartera que complete sus 100 horas en el mes. (Con tu meta de 20 agentes, sumas $300 USD aquí).</p>
             <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed">🚀 <b>Bono de Excelencia:</b> Tu meta grupal mínima es de 100 horas por agente. Por cada hora extra que tu equipo produzca por encima de esa meta, tú ganas $0.15 USD adicionales. ¡No hay límite!</p>
             <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed">👑 <b>Bono de Célula Élite:</b> Si el promedio de producción de toda tu cartera de agentes es de 150 horas o más al cierre del mes, desbloqueas un bono fijo de $50 USD. (No importa el tamaño de tu equipo; si tienes 25 agentes, tu equipo debe sumar 3,750 horas para que cobres este premio a tu liderazgo).</p>
             <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed"><b>Ingreso proyectado cumpliendo la meta base: $500 USD mensuales.</b></p>
          </div>
          <div>
            <h2 className="text-base sm:text-[17px] font-extrabold" style={{ color: navy }}>🤝 4. El Sistema de Referidos (Tu arma secreta)</h2>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed">Tenemos un sistema donde el agente gana $20 USD por cada amigo (con el teléfono adecuado) que refiera al proyecto y que logre completar sus primeras 100 HORAS</p>
            <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed">¿Cómo te beneficia a ti? Ese referido entra automáticamente a tu cartera de agentes. Esto significa que tus propios agentes te ayudarán a buscar personal calificado, llenando tu cuota más rápido para que cobres tus bonos de $15 USD y tus horas extra sin que tú tengas que salir a buscar la mitad de los candidatos.</p>
          </div>
        </section>

        {/* TU PRIMER MES */}
        <section className="rounded-2xl border bg-white p-5 sm:p-6">
          <h2 className="text-base sm:text-[17px] font-extrabold" style={{ color: navy }}>⏳ 5. Tu Primer Mes: Proyección de Arranque (Ramp-up)</h2>
          <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed">Durante tu primer mes, estarás construyendo tu equipo desde cero (ingresando 5 personas por semana). Por matemática de calendario, los agentes que ingreses en las semanas 3 y 4 no tendrán los días suficientes para alcanzar las 100 horas antes de que cierre el mes.</p>

          <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed">Por lo tanto, tu primer cheque será una etapa de "siembra". Así se verá tu proyección realista del Mes 1:</p>

          <div className="mt-4 rounded-xl bg-slate-50 p-4 text-[13px] sm:text-sm leading-relaxed space-y-2">
            <p><span className="font-bold">Salario Base:</span> $200.00 USD</p>
            <p><span className="font-bold">Agentes de la Semana 1 (5 agentes):</span> Tienen 4 semanas para trabajar. Logran sus 100 horas. <span className="text-slate-500">(5 x $15) = +$75.00 USD</span></p>
            <p><span className="font-bold">Agentes de las Semanas 2, 3 y 4 (15 agentes):</span> Tienen entre 1 y 3 semanas para trabajar. Harán entre 25 y 75 horas. No llegan a la meta de 100 horas este mes, por lo que acumulan para el mes siguiente = <span className="text-slate-500">$0.00 USD en bonos este mes.</span></p>
            <p><span className="font-bold">Horas extra grupo:</span> Al no tener el equipo completo operando el mes entero, no se superan las 2,000 horas grupales.</p>
            <p className="border-t pt-2 font-bold" style={{ color: navy }}>Ingreso proyectado (Mes 1): $275.00 USD</p>
          </div>

          <div className="mt-4 rounded-xl p-4 text-[13px] sm:text-sm leading-relaxed" style={{ background: cream }}>
            <p className="font-extrabold" style={{ color: navy }}>¡La Magia del Mes 2! 🚀</p>
            <p className="mt-2">Tu primer mes es de construcción. A partir del día 1 de tu Segundo Mes, esos 20 agentes que reclutaste ya estarán activos y produciendo desde el primer día. Todo tu esfuerzo sembrado en el Mes 1 se convierte en la cosecha de <b>USD $500+</b> a partir del Mes 2 y todos los meses siguientes. ¡Enfócate en llenar tu cartera!</p>
          </div>
        </section>

        {/* LAS 4 SEMANAS */}
        <section className="rounded-2xl border bg-white p-5 sm:p-6">
          <h2 className="text-base sm:text-[17px] font-extrabold" style={{ color: navy }}>Mes 1: las 4 semanas críticas</h2>
          <p className="mt-1 text-[13px] sm:text-sm text-slate-500">5 agentes nuevos cada semana hasta llegar a 20.</p>

          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
            {weeks.map((w, i) => (
              <div key={w.w} className="rounded-xl border p-3 sm:p-4 text-center" style={{ borderColor: i === 3 ? gold : "#E2E8F0", background: i === 3 ? cream : "white" }}>
                <p className="text-[10px] sm:text-xs font-bold text-slate-400">{w.w.toUpperCase()}</p>
                <p className="mt-2 text-[20px] sm:text-[24px] font-extrabold" style={{ color: navy }}>+5</p>
                <p className="mt-1 text-[11px] sm:text-xs text-slate-500 leading-tight">{w.acumulado}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-xl bg-slate-50 p-4 text-[13px] sm:text-sm leading-relaxed text-slate-600">
            Desde el mes 2 en adelante: no reclutas 20 de nuevo. Solo mantienes los 20. <b style={{ color: navy }}>Si uno sale, entra otro de inmediato.</b>
          </div>
        </section>

        {/* HEADMOUNTS */}
        <section className="rounded-2xl border bg-white p-5 sm:p-6">
          <h2 className="text-base sm:text-[17px] font-extrabold" style={{ color: navy }}>Headmounts: recíclalos</h2>
          <div className="mt-4 flex flex-col gap-3 text-[12px] sm:text-[13px] sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
            <span className="rounded-full px-3 py-1.5 font-bold text-white text-center" style={{ background: navy }}>Recibes</span>
            <span className="hidden sm:inline text-slate-400">→</span>
            <span className="sm:hidden text-center text-slate-400">↓</span>
            <span className="rounded-full px-3 py-1.5 font-bold text-white text-center" style={{ background: navy }}>Entregas al agente</span>
            <span className="hidden sm:inline text-slate-400">→</span>
            <span className="sm:hidden text-center text-slate-400">↓</span>
            <span className="rounded-full px-3 py-1.5 font-bold text-white text-center" style={{ background: "#DC2626" }}>Agente se va</span>
            <span className="hidden sm:block w-full"></span>
            <span className="hidden sm:inline text-slate-400">→</span>
            <span className="sm:hidden text-center text-slate-400">↓</span>
            <span className="rounded-full px-3 py-1.5 font-bold text-white text-center" style={{ background: gold, color: navyDeep }}>Recuperas headmount</span>
            <span className="hidden sm:inline text-slate-400">→</span>
            <span className="sm:hidden text-center text-slate-400">↓</span>
            <span className="rounded-full px-3 py-1.5 font-bold text-white text-center" style={{ background: navy }}>Se lo das al reemplazo</span>
          </div>

        </section>

        {/* FILTRO */}
        <section className="rounded-2xl border bg-white p-5 sm:p-6">
          <h2 className="text-base sm:text-[17px] font-extrabold" style={{ color: navy }}>Filtro de entrada</h2>
          <p className="mt-1 text-[13px] sm:text-sm text-slate-500">3 filtros en orden. Si falla alguno, no pasa.</p>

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
                  <span className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full text-white text-[12px] sm:text-sm font-bold" style={{ background: navy }}>{f.n}</span>
                  <p className="text-[14px] sm:text-base font-bold leading-snug" style={{ color: navy }}>{f.title}</p>
                </div>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 text-[13px] sm:text-sm">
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
          <div className="grid grid-cols-1 md:grid-cols-2">
            <div className="p-5 sm:p-6 bg-white">
              <h2 className="text-base sm:text-[17px] font-extrabold" style={{ color: navy }}>Tu pago (mes vencido)</h2>
              <ul className="mt-4 space-y-2 text-[13px] sm:text-sm">
                <li className="flex justify-between border-b pb-2"><span className="text-slate-500">Base</span><span className="font-bold">$200</span></li>
                <li className="flex justify-between border-b pb-2"><span className="text-slate-500">$15 x agente con 100h</span><span className="font-bold">hasta $300</span></li>
                <li className="flex justify-between"><span className="text-slate-500">$0.15 x hora extra sobre la meta</span><span className="font-bold">sin límite</span></li>
              </ul>
              <p className="mt-4 text-[12px] sm:text-xs text-slate-400">Meta mínima esperada: 20 agentes + 2,000 horas en tu equipo.</p>
            </div>

            <div className="p-5 sm:p-6 text-white" style={{ background: navyDeep }}>
              <p className="text-sm sm:text-[13px] font-bold">🧮 Calculadora</p>

              <label className="mt-4 flex justify-between text-[12px] sm:text-xs opacity-80">
                <span>Agentes con 100h</span>
                <span className="font-bold" style={{ color: gold }}>{agents}</span>
              </label>
              <input
                type="range"
                min={0}
                max={30}
                value={agents}
                onChange={(e) => { const a = +e.target.value; setAgents(a); if (hours > a * 160) setHours(a * 160); }}
                className="mt-2 w-full h-2 accent-[#C49A4B]"
              />

              <label className="mt-4 flex justify-between text-[12px] sm:text-xs opacity-80">
                <span>Horas totales del equipo</span>
                <span className="font-bold" style={{ color: gold }}>{hours}</span>
              </label>
              <input
                type="range"
                min={0}
                max={4800}
                step={50}
                value={hours}
                onChange={(e) => setHours(Math.min(+e.target.value, agents * 160))}
                className="mt-2 w-full h-2 accent-[#C49A4B]"
              />
               <p className="mt-1 text-[10px] sm:text-xs opacity-60">Máx {agents * 160}h ({agents} agentes × 160h)</p>

               {elite && (
                 <div className="mt-4 rounded-xl p-3 text-center elite-active elite-shine text-white">
                   <p className="text-[11px] sm:text-xs font-bold tracking-wide">👑 CÉLULA ÉLITE ACTIVADA</p>
                   <p className="mt-1 text-[10px] sm:text-xs opacity-90">Promedio: {(hours / agents).toFixed(1)}h/agente ≥ 150h</p>
                 </div>
               )}

               <div className="mt-5 rounded-xl bg-white/10 p-4">
                 <div className="flex justify-between text-[20px] sm:text-[22px] font-extrabold">
                   <span>Total</span>
                   <span style={{ color: gold }}>${total.toFixed(2)}</span>
                 </div>
                 <div className="mt-2 space-y-1 text-[11px] sm:text-xs">
                   <div className="flex justify-between"><span className="opacity-80">Base</span><span>$200.00</span></div>
                   <div className="flex justify-between"><span className="opacity-80">Bono agentes ({agents} × $15)</span><span>${bonus.toFixed(2)}</span></div>
                   <div className="flex justify-between"><span className="opacity-80">Horas extra</span><span>${extra.toFixed(2)}</span></div>
                   {elite && <div className="flex justify-between text-[#C49A4B]"><span className="font-bold">👑 Célula Élite</span><span className="font-bold">+$50.00</span></div>}
                 </div>
                 <p className={`mt-3 text-center text-[11px] sm:text-xs font-bold rounded-full py-1 ${ok ? "bg-green-500" : "bg-red-500/30 border border-red-400"}`}>
                   {ok ? "✅ Meta mínima cumplida" : "⚠️ Falta llegar a 20 agentes / " + (agents * 100) + "h"}
                 </p>
               </div>
            </div>
          </div>
        </section>

        <p className="text-center text-[11px] sm:text-xs text-slate-400 pb-6">Bypsolutions BPO • Confidencial • Proyecto Empowerlink BPO</p>
      </main>
    </div>
  );
}
