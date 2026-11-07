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
      const [step, setStep] = useState(0); // 0 = intro, 1..N = form steps
  const [dir, setDir] = useState(1);
  const [form, setForm] = useState<FormData>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const update = <K extends keyof FormData>(key: K, value: FormData[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const canNext = () => {
        if (step === 1) return !!(form.nombre_completo_propietario.trim() && form.nombre_comercial.trim() && form.rif_comercial.trim());
        if (step === 2) return form.cantidad_empleados !== null && form.cantidad_trabajadores_interesados !== null && form.horas_por_persona !== null;
    return true;
  };

  const next = () => { setDir(1); setStep((s) => Math.min(s + 1, STEPS.length)); };
  const prev = () => { setDir(-1); setStep((s) => Math.max(s, 1)); };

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
      {/* ─── Intro screen (step 0) ─── */}
      {step === 0 && (
        <AnimatePresence mode="wait">
          <motion.div
            key="intro"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className="space-y-8 text-center"
          >
            <div className="flex justify-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-200 to-blue-100 text-3xl">
                ⭐
              </div>
            </div>

            <h2 className="text-2xl font-extrabold text-slate-800">
              Tu equipo ya realiza{" "}
              <span className="text-sky-700">
                {selectedActivities.join(", ")}
              </span>
              .
            </h2>
            <p className="mx-auto max-w-lg text-slate-600">
              Todos los días. Ahora puedes convertir esa dedicación diaria en un
              ingreso extra mientras ayudas a entrenar la tecnología del futuro.
            </p>

            <div className="space-y-5 text-left">
              <div className="flex gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-600">
                  1
                </div>
                <div>
                  <h3 className="font-semibold text-slate-700">El proceso</h3>
                  <p className="text-sm text-slate-500">
                    El operador realiza su labor habitual usando un soporte de
                    cabeza con un celular, grabando sus tareas en primera
                    persona.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-600">
                  2
                </div>
                <div>
                  <h3 className="font-semibold text-slate-700">
                    La compensación
                  </h3>
                  <p className="text-sm text-slate-500">
                    Pagamos <strong>$3 por cada hora de video aprobada</strong>.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-600">
                  3
                </div>
                <div>
                  <h3 className="font-semibold text-slate-700">Comenzar</h3>
                  <p className="text-sm text-slate-500">
                    Completa el siguiente formulario con los datos de tu empresa
                    para comenzar.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      )}

      {/* ─── Progress bar (hidden on intro) ─── */}
      {step > 0 && (
        <div className="mb-10">
          <div className="flex items-center justify-between mb-2">
            {STEPS.map((s, i) => {
              const si = i + 1;
              return (
                <div key={s.label} className="flex flex-col items-center">
                  <div
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold transition-all",
                      si < step
                        ? "bg-sky-500 text-white border-2 border-sky-500"
                        : si === step
                        ? "border-2 border-sky-500 text-sky-600 bg-white"
                        : "border-2 border-sky-200 text-slate-400 bg-white"
                    )}
                  >
                    {si < step ? (
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    ) : si}
                  </div>
                  <span className={cn("mt-1.5 text-xs hidden sm:block", si === step ? "text-sky-600 font-medium" : "text-slate-500")}>{s.label}</span>
                </div>
              );
            })}
          </div>
          <div className="relative h-1 rounded-full bg-sky-100 overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-400"
              initial={false}
              animate={{ width: `${(step / STEPS.length) * 100}%` }}
              transition={{ type: "spring", stiffness: 200, damping: 25 }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500 text-right">{STEPS[step - 1].description}</p>
        </div>
      )}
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
          {/* Step 1: Datos del negocio */}
          {step === 1 && (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-600">Nombre completo del propietario</label>
                <input type="text" value={form.nombre_completo_propietario}
                  onChange={(e) => update("nombre_completo_propietario", e.target.value)}
                  placeholder="Ej: Juan Carlos Pérez"
                  className="w-full rounded-xl border border-sky-200 bg-white px-4 py-2.5 text-sm text-slate-700 placeholder-sky-300 shadow-sm transition-all focus:border-sky-400 focus:bg-white focus:ring-1 focus:ring-sky-300" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-600">Nombre comercial del negocio</label>
                <input type="text" value={form.nombre_comercial}
                  onChange={(e) => update("nombre_comercial", e.target.value)}
                  placeholder="Ej: Panadería El Sol"
                  className="w-full rounded-xl border border-sky-200 bg-white px-4 py-2.5 text-sm text-slate-700 placeholder-sky-300 shadow-sm transition-all focus:border-sky-400 focus:bg-white focus:ring-1 focus:ring-sky-300" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-600">RIF comercial</label>
                <input type="text" value={form.rif_comercial}
                  onChange={(e) => update("rif_comercial", e.target.value)}
                  placeholder="Ej: J-12345678-9"
                  className="w-full rounded-xl border border-sky-200 bg-white px-4 py-2.5 text-sm text-slate-700 placeholder-sky-300 shadow-sm transition-all focus:border-sky-400 focus:bg-white focus:ring-1 focus:ring-sky-300" />
              </div>
            </>
          )}
          {/* Step 2: Equipo y grabación */}
          {step === 2 && (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-600">Cantidad de empleados</label>
                <input type="number" min={0} value={form.cantidad_empleados ?? ""}
                  onChange={(e) => update("cantidad_empleados", e.target.value ? Number(e.target.value) : null)}
                  placeholder="Ej: 15" className="w-full rounded-xl border border-sky-200 bg-white px-4 py-2.5 text-sm text-slate-700 placeholder-sky-300 shadow-sm transition-all focus:border-sky-400 focus:bg-white focus:ring-1 focus:ring-sky-300" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-600">Trabajadores interesados en participar</label>
                <input type="number" min={0} value={form.cantidad_trabajadores_interesados ?? ""}
                  onChange={(e) => update("cantidad_trabajadores_interesados", e.target.value ? Number(e.target.value) : null)}
                  placeholder="Ej: 8" className="w-full rounded-xl border border-sky-200 bg-white px-4 py-2.5 text-sm text-slate-700 placeholder-sky-300 shadow-sm transition-all focus:border-sky-400 focus:bg-white focus:ring-1 focus:ring-sky-300" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-600">Horas por persona que puedes grabar</label>
                <input type="number" min={0} value={form.horas_por_persona ?? ""}
                  onChange={(e) => update("horas_por_persona", e.target.value ? Number(e.target.value) : null)}
                  placeholder="Ej: 40" className="w-full rounded-xl border border-sky-200 bg-white px-4 py-2.5 text-sm text-slate-700 placeholder-sky-300 shadow-sm transition-all focus:border-sky-400 focus:bg-white focus:ring-1 focus:ring-sky-300" />
              </div>
              <div className="glass rounded-xl p-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-sky-600">
                  Actividades seleccionadas ({selectedActivities.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedActivities.map((a) => (
                    <span key={a} className="inline-flex items-center rounded-full bg-sky-100 px-2.5 py-1 text-xs text-sky-700">{a}</span>
                  ))}
                </div>
              </div>
            </>
          )}
          {/* Step 3: Ubicación y motivación */}
          {step === 3 && (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-600">Dirección del negocio</label>
                <textarea rows={2} value={form.direccion_negocio}
                  onChange={(e) => update("direccion_negocio", e.target.value)}
                  placeholder="Ej: Av. Principal, Edif. Comercial, Local 3, Caracas"
                  className="w-full resize-none rounded-xl border border-sky-200 bg-white px-4 py-2.5 text-sm text-slate-700 placeholder-sky-300 shadow-sm transition-all focus:border-sky-400 focus:bg-white focus:ring-1 focus:ring-sky-300" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-600">¿Qué te motiva a postular con nosotros?</label>
                <textarea rows={3} value={form.motivacion}
                  onChange={(e) => update("motivacion", e.target.value)}
                  placeholder="Cuéntanos por qué quieres participar..."
                  className="w-full resize-none rounded-xl border border-sky-200 bg-white px-4 py-2.5 text-sm text-slate-700 placeholder-sky-300 shadow-sm transition-all focus:border-sky-400 focus:bg-white focus:ring-1 focus:ring-sky-300" />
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
          {step > 1 ? (
            <button onClick={prev} className="rounded-xl border border-sky-200 px-5 py-2.5 text-sm font-medium text-slate-500 transition-all hover:border-sky-400 hover:text-sky-700">
              ← Anterior
            </button>
          ) : (
            <button onClick={onBack} className="rounded-xl border border-sky-200 px-5 py-2.5 text-sm font-medium text-slate-500 transition-all hover:border-sky-400 hover:text-sky-700">
              ← Volver al catálogo
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
          {error && <p className="text-sm text-red-400">{error}</p>}
          {step < STEPS.length ? (
            <button onClick={next} disabled={step > 0 && !canNext()}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-500 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-300/50 transition-all hover:from-sky-400 hover:to-blue-400 disabled:opacity-40 disabled:cursor-not-allowed">
              {step === 0 ? "Continuar" : "Siguiente →"}
            </button>
          ) : (
            <button onClick={handleSubmit} disabled={submitting || !canNext()}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-500 px-8 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-300/50 transition-all hover:from-sky-400 hover:to-blue-400 disabled:opacity-40 disabled:cursor-not-allowed">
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