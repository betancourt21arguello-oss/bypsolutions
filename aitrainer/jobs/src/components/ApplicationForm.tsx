import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "../utils/cn";
import { supabase, isSupabaseConfigured, type FormSubmission } from "../lib/supabase";

type Props = {
  selectedActivities: string[];
  onSuccess: () => void;
  onBack: () => void;
};

type FormData = {
  nombre_completo_propietario: string;
  nombre_comercial: string;
  rif_comercial: string;
  cantidad_empleados: number | null;
  cantidad_trabajadores_interesados: number | null;
  horas_por_persona: number | null;
  direccion_negocio: string;
  motivacion: string;
};

const INITIAL_FORM: FormData = {
  nombre_completo_propietario: "",
  nombre_comercial: "",
  rif_comercial: "",
  cantidad_empleados: null,
  cantidad_trabajadores_interesados: null,
  horas_por_persona: null,
  direccion_negocio: "",
  motivacion: "",
};

const STEPS = [
  { label: "Datos del negocio", description: "Información del propietario" },
  { label: "Equipo y grabación", description: "Tu equipo y disponibilidad" },
  { label: "Motivación", description: "Detalles finales" },
];

export function ApplicationForm({ selectedActivities, onSuccess, onBack }: Props) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [form, setForm] = useState<FormData>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const update = <K extends keyof FormData>(key: K, value: FormData[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const canNext = () => {
    if (step === 0) return !!(form.nombre_completo_propietario.trim() && form.nombre_comercial.trim() && form.rif_comercial.trim());
    if (step === 1) return form.cantidad_empleados !== null && form.cantidad_trabajadores_interesados !== null && form.horas_por_persona !== null;
    return true;
  };

  const next = () => { setDir(1); setStep((s) => Math.min(s + 1, STEPS.length - 1)); };
  const prev = () => { setDir(-1); setStep((s) => Math.max(s - 1, 0)); };

  const handleSubmit = async () => {
    setError("");
    setSubmitting(true);
    try {
      if (isSupabaseConfigured && supabase) {
        const payload: FormSubmission = {
          nombre_completo_propietario: form.nombre_completo_propietario,
          nombre_comercial: form.nombre_comercial,
          rif_comercial: form.rif_comercial,
          cantidad_empleados: form.cantidad_empleados!,
          cantidad_trabajadores_interesados: form.cantidad_trabajadores_interesados!,
          actividades_seleccionadas: selectedActivities,
          horas_por_persona: form.horas_por_persona!,
          direccion_negocio: form.direccion_negocio,
          motivacion: form.motivacion,
        };
        const { error: insertError } = await supabase.from("postulaciones").insert(payload);
        if (insertError) throw insertError;
      }
      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al enviar");
    } finally {
      setSubmitting(false);
    }
  };

  return (
<div className="mx-auto max-w-2xl px-6 py-16">
      {/* Progress bar */}
      <div className="mb-10">
        <div className="flex items-center justify-between mb-2">
          {STEPS.map((s, i) => (
            <div key={s.label} className="flex flex-col items-center">
              <div
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold transition-all",
                  i < step ? "bg-emerald-500 text-white" : i === step
                    ? "border-2 border-emerald-500 text-emerald-400"
                    : "border border-slate-600 text-slate-500"
                )}
              >
                {i < step ? (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : i + 1}
              </div>
              <span className={cn("mt-1.5 text-xs hidden sm:block", i === step ? "text-emerald-400 font-medium" : "text-slate-500")}>{s.label}</span>
            </div>
          ))}
        </div>
        <div className="relative h-1 rounded-full bg-slate-700/50 overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400"
            initial={false}
            animate={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
            transition={{ type: "spring", stiffness: 200, damping: 25 }}
          />
        </div>
        <p className="mt-2 text-xs text-slate-500 text-right">{STEPS[step].description}</p>
      </div>
{/* Step content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ x: dir * 60, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: dir * -60, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 28 }}
          className="space-y-6"
        >
          {/* Step 0: Datos del negocio */}
          {step === 0 && (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">Nombre completo del propietario</label>
                <input type="text" value={form.nombre_completo_propietario}
                  onChange={(e) => update("nombre_completo_propietario", e.target.value)}
                  placeholder="Ej: Juan Carlos Pérez"
                  className="w-full rounded-xl border border-slate-700/50 bg-slate-800/50 px-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 transition-all focus:border-emerald-500/50 focus:bg-slate-800/80 focus:ring-1 focus:ring-emerald-500/30" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">Nombre comercial del negocio</label>
                <input type="text" value={form.nombre_comercial}
                  onChange={(e) => update("nombre_comercial", e.target.value)}
                  placeholder="Ej: Panadería El Sol"
                  className="w-full rounded-xl border border-slate-700/50 bg-slate-800/50 px-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 transition-all focus:border-emerald-500/50 focus:bg-slate-800/80 focus:ring-1 focus:ring-emerald-500/30" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">RIF comercial</label>
                <input type="text" value={form.rif_comercial}
                  onChange={(e) => update("rif_comercial", e.target.value)}
                  placeholder="Ej: J-12345678-9"
                  className="w-full rounded-xl border border-slate-700/50 bg-slate-800/50 px-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 transition-all focus:border-emerald-500/50 focus:bg-slate-800/80 focus:ring-1 focus:ring-emerald-500/30" />
              </div>
            </>
          )}
{/* Step 1: Equipo y grabación */}
          {step === 1 && (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">Cantidad de empleados</label>
                <input type="number" min={0} value={form.cantidad_empleados ?? ""}
                  onChange={(e) => update("cantidad_empleados", e.target.value ? Number(e.target.value) : null)}
                  placeholder="Ej: 15" className="w-full rounded-xl border border-slate-700/50 bg-slate-800/50 px-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 transition-all focus:border-emerald-500/50 focus:bg-slate-800/80 focus:ring-1 focus:ring-emerald-500/30" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">Trabajadores interesados en participar</label>
                <input type="number" min={0} value={form.cantidad_trabajadores_interesados ?? ""}
                  onChange={(e) => update("cantidad_trabajadores_interesados", e.target.value ? Number(e.target.value) : null)}
                  placeholder="Ej: 8" className="w-full rounded-xl border border-slate-700/50 bg-slate-800/50 px-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 transition-all focus:border-emerald-500/50 focus:bg-slate-800/80 focus:ring-1 focus:ring-emerald-500/30" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">Horas por persona que puedes grabar</label>
                <input type="number" min={0} value={form.horas_por_persona ?? ""}
                  onChange={(e) => update("horas_por_persona", e.target.value ? Number(e.target.value) : null)}
                  placeholder="Ej: 40" className="w-full rounded-xl border border-slate-700/50 bg-slate-800/50 px-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 transition-all focus:border-emerald-500/50 focus:bg-slate-800/80 focus:ring-1 focus:ring-emerald-500/30" />
              </div>
              <div className="glass rounded-xl p-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Actividades seleccionadas ({selectedActivities.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedActivities.map((a) => (
                    <span key={a} className="inline-flex items-center rounded-full bg-slate-700/50 px-2.5 py-1 text-xs text-slate-300">{a}</span>
                  ))}
                </div>
              </div>
            </>
          )}
{/* Step 2: Ubicación y motivación */}
          {step === 2 && (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">Dirección del negocio</label>
                <textarea rows={2} value={form.direccion_negocio}
                  onChange={(e) => update("direccion_negocio", e.target.value)}
                  placeholder="Ej: Av. Principal, Edif. Comercial, Local 3, Caracas"
                  className="w-full resize-none rounded-xl border border-slate-700/50 bg-slate-800/50 px-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 transition-all focus:border-emerald-500/50 focus:bg-slate-800/80 focus:ring-1 focus:ring-emerald-500/30" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">¿Qué te motiva a postular con nosotros?</label>
                <textarea rows={3} value={form.motivacion}
                  onChange={(e) => update("motivacion", e.target.value)}
                  placeholder="Cuéntanos por qué quieres participar..."
                  className="w-full resize-none rounded-xl border border-slate-700/50 bg-slate-800/50 px-4 py-2.5 text-sm text-slate-200 placeholder-slate-500 transition-all focus:border-emerald-500/50 focus:bg-slate-800/80 focus:ring-1 focus:ring-emerald-500/30" />
              </div>
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                <div className="flex gap-3">
                  <svg className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <path d="M12 2a10 10 0 1 0 10 10" strokeLinecap="round" />
                    <path d="M12 6v6l4 2" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M22 12a10 10 0 0 0-10-10" strokeDasharray="2 2" />
                  </svg>
                  <div className="text-xs text-amber-300/80 leading-relaxed">
                    <p className="font-semibold text-amber-300">Información importante:</p>
                    <ul className="mt-1 list-inside list-disc space-y-0.5">
                      <li>Se pagan <strong>$3 por hora de grabación aprobada</strong>.</li>
                      <li>El depósito se hace al <strong>propietario del negocio</strong>.</li>
                      <li>Tú eres responsable de <strong>compensar justamente a los trabajadores</strong> que graban.</li>
                      <li>Los pagos se hacen <strong>mensualmente</strong>.</li>
                    </ul>
                  </div>
                </div>
              </div>
            </>
          )}
</motion.div>
      </AnimatePresence>

      {/* Navigation */}
      <div className="mt-8 flex items-center justify-between gap-4">
        <div>
          {step > 0 ? (
            <button onClick={prev} className="rounded-xl border border-slate-600/50 px-5 py-2.5 text-sm font-medium text-slate-400 transition-all hover:border-slate-500/70 hover:text-white">
              ← Anterior
            </button>
          ) : (
            <button onClick={onBack} className="rounded-xl border border-slate-600/50 px-5 py-2.5 text-sm font-medium text-slate-400 transition-all hover:border-slate-500/70 hover:text-white">
              ← Volver al catálogo
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
          {error && <p className="text-sm text-red-400">{error}</p>}
          {step < STEPS.length - 1 ? (
            <button onClick={next} disabled={!canNext()}
              className="rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-500/25 transition-all hover:from-emerald-400 hover:to-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed">
              Siguiente →
            </button>
          ) : (
            <button onClick={handleSubmit} disabled={submitting || !canNext()}
              className="rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-8 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-500/25 transition-all hover:from-emerald-400 hover:to-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed">
              {submitting ? (
                <span className="inline-flex items-center gap-2">
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" className="opacity-25" />
                    <path d="M4 12a8 8 0 0 1 8-8" stroke="currentColor" strokeWidth="4" strokeLinecap="round" className="opacity-75" />
                  </svg>
                  Enviando…
                </span>
              ) : "Enviar postulación"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}