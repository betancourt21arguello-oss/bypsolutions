"use client";

import type { WeekPlan } from "@/lib/schedule";
import { formatMinutes, scoreLabel } from "@/lib/schedule";
import { trackPixel } from "@/lib/meta-pixel";

const GOLDEN_RULES = [
  { emoji: "🤲", text: "Manos siempre visibles y buena iluminación." },
  { emoji: "🚶", text: "Nunca camines vacío: lleva algo en las manos." },
  { emoji: "⏱️", text: "Cada video con principio, proceso y final. Cero tiempos muertos." },
  { emoji: "📱", text: "Headmount a 45°, video horizontal 1080p · 30 FPS." },
  { emoji: "🚫", text: "Ningún rostro visible (ni el tuyo, ni reflejos, ni fotos)." },
  { emoji: "📶", text: "Sube cada video por Wi-Fi apenas lo termines." },
];

const BLOCK_NAMES: Record<number, string> = {
  1: "Mañana",
  2: "Media mañana",
  3: "Tarde",
  4: "Cierre",
};

export default function ScheduleView({
  plan,
  name,
  minuteAccountFound = false,
}: {
  plan: WeekPlan;
  name: string;
  minuteAccountFound?: boolean;
}) {
  const score = scoreLabel(plan.score);

  return (
    <div className="print-area animate-step mx-auto w-full max-w-5xl">
      {/* Encabezado de éxito */}
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-50 text-4xl">
          🎉
        </div>
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-sky-600">
          Preselección enviada
        </p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
          {name ? `${name}, ` : ""}tu rutina semanal está lista
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-slate-600">
          Esto es exactamente lo que grabarías cada día. Cópialo, ejecútalo y deja que tus videos
          entrenen a la próxima generación de robótica doméstica.
        </p>
      </div>

      {minuteAccountFound && (
        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <strong>Ya tienes actividad en Minute.</strong> Tu correo aparece con grabaciones
          previas. Un reclutador lo revisará antes de continuar; si ya perteneces a otro equipo,
          indícalo por WhatsApp para evitar registros duplicados.
        </div>
      )}

      {/* Tarjetas de resumen */}
      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Horas al mes</p>
          <p className="mt-1 text-3xl font-bold text-slate-900">{plan.monthlyHours} h</p>
          <p className="mt-1 text-xs text-slate-400">≈ {plan.weeklyHours} h por semana</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Tu tarifa</p>
          <p className="mt-1 text-3xl font-bold text-sky-600">${plan.rate.toFixed(2)}</p>
          <p className="mt-1 text-xs text-slate-400">USD por hora aprobada</p>
        </div>
        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-5 text-center shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-sky-600">
            Ingreso estimado
          </p>
          <p className="mt-1 text-3xl font-bold text-sky-700">${plan.salary.toFixed(0)}</p>
          <p className="mt-1 text-xs text-slate-500">USDT al mes</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Preselección</p>
          <p className={`mt-1 text-xl font-bold ${score.tone}`}>
            {score.emoji} {plan.score}/100
          </p>
          <p className="mt-1 text-xs text-slate-400">{score.label}</p>
        </div>
      </div>

      {plan.suggestion && (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          💡 <strong>Oportunidad de oro:</strong> si haces{" "}
          <strong>{plan.suggestion.extraHours} horas más al mes</strong> llegarías a{" "}
          <strong>{plan.suggestion.targetHours} h</strong> y tu tarifa subiría a{" "}
          <strong>${plan.suggestion.targetRate.toFixed(2)}/h</strong> para TODO el mes. Con tu ritmo
          actual, son menos de{" "}
          {Math.ceil(plan.suggestion.extraHours / Math.max(1, plan.weeklyHours / 7))} minutos extra
          al día. ¡Tú puedes! 🚀
        </div>
      )}

      {/* Schedule semanal */}
      <div className="mt-8 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-5">
          <h3 className="text-lg font-bold text-slate-900">📅 Tu semana tipo</h3>
          <p className="text-sm text-slate-500">
            {plan.slotsPerDay} clips de {plan.avgDuration} min por día · rotación con ~80% de
            variación para que nunca te quemes
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-400">
                <th className="px-6 py-3">Día</th>
                <th className="px-4 py-3">Horario</th>
                <th className="px-4 py-3">Tarea a grabar</th>
                <th className="px-6 py-3 text-right">Duración</th>
              </tr>
            </thead>
            <tbody>
              {plan.days.map((day) => (
                <tr
                  key={day.dayIndex}
                  className="border-b border-slate-100 align-top last:border-0"
                >
                  <td className="px-6 py-4">
                    <p className="font-bold text-slate-900">{day.label}</p>
                    <p className="text-xs text-slate-400">{formatMinutes(day.totalMinutes)}</p>
                  </td>
                  <td className="px-4 py-4">
                    {Array.from(new Set(day.slots.map((s) => s.block))).map((b) => {
                      const blockSlots = day.slots.filter((s) => s.block === b);
                      return (
                        <p key={b} className="text-xs text-slate-500">
                          {blockSlots[0].time} – {blockSlots[blockSlots.length - 1].end}{" "}
                          <span className="text-slate-400">· {BLOCK_NAMES[b]}</span>
                        </p>
                      );
                    })}
                  </td>
                  <td className="px-4 py-4">
                    <ul className="space-y-1">
                      {day.slots.map((slot, i) => (
                        <li key={i} className="flex items-center gap-2 text-slate-700">
                          <span>{slot.emoji}</span>
                          <span className="flex-1">{slot.name}</span>
                          <span className="whitespace-nowrap text-xs text-slate-400">
                            {slot.time}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="px-6 py-4 text-right text-slate-600">
                    {day.slots.length} × {day.slots[0]?.duration ?? 0} min
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {plan.truncated && (
        <p className="mt-3 text-xs text-slate-400">
          ⓘ Tu jornada genera más de 32 clips; la tabla muestra los primeros y la rotación se
          repite.
        </p>
      )}

      {/* Reglas de oro */}
      <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
        <h3 className="text-lg font-bold text-slate-900">
          🥇 Reglas de oro para que aprueben tus videos
        </h3>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {GOLDEN_RULES.map((rule) => (
            <div
              key={rule.text}
              className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700"
            >
              <span className="text-xl">{rule.emoji}</span>
              <span>{rule.text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Acciones */}
      <div className="mt-8 grid gap-3 md:grid-cols-2 no-print">
        <a
          href={`https://wa.me/584128913842?text=${encodeURIComponent(
            `Hola 👋 Soy ${name}. Acabo de completar el quiz de Minute Data.\n📊 Mi meta: ${plan.monthlyHours} h/mes ≈ $${plan.salary} USDT.\n✅ Puntaje de preselección: ${plan.score}/100.\nQuiero continuar con el proceso de validación de mi equipo.`
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackPixel("Contact", { content_name: "WhatsApp · Entrena la IA" })}
          className="rounded-2xl bg-gradient-to-r from-sky-500 to-blue-500 px-6 py-4 text-center font-bold text-white shadow-lg shadow-sky-500/25 transition hover:from-sky-600 hover:to-blue-600"
        >
          💬 Adelantar mi registro por WhatsApp
        </a>
        <button
          onClick={() => window.print()}
          className="rounded-2xl border border-slate-200 bg-white px-6 py-4 font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          🖨️ Imprimir / guardar mi plan (PDF)
        </button>
      </div>

      <p className="mt-6 text-center text-sm text-slate-500">
        Nuestro equipo de validación te contactará por WhatsApp para confirmar tu equipo, coordinar
        el envío de tu headmount y darte acceso a la app. 📲
      </p>
    </div>
  );
}
