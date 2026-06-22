import { useState, useEffect, useRef } from "react";

type Lang = "es" | "en";

interface QuizParams {
  score: string;
  role: string;
  q7: string;
  lang: string;
}

const LABELS: Record<Lang, Record<string, string>> = {
  es: {
    title: "¿Listo para tu próxima oportunidad?",
    subtitle:
      "Completá el formulario y un reclutador te contacta en menos de 48hs.",
    name: "Nombre completo",
    email: "Email",
    phone: "Teléfono / WhatsApp",
    role: "Rol buscado",
    send: "Enviar",
    sending: "Enviando…",
    back: "Volver",
    success: "¡Gracias! Te contactaremos pronto.",
    error: "Error al enviar. Intentá de nuevo.",
    validation: "Completá todos los campos para continuar.",
    cvLabel: "Adjuntá tu CV",
    cvOpt: "CV opcional (PDF, DOCX, max 5MB)",
    cvRequired: "CV requerido (PDF, DOCX, max 5MB)",
    gen: "Genero",
    genM: "Masculino",
    genF: "Femenino",
    genO: "Otro",
    exp: "Experiencia (años)",
    exp0: "Sin experiencia",
    exp1: "1-3 años",
    exp2: "3-5 años",
    exp3: "5+ años",
    portfolio: "Portfolio / LinkedIn",
    extra: "Contanos algo más (opcional)",
    role1: "Atención al Cliente (SDR/CSR)",
    role2: "Asistente Virtual / Administrativo",
    role3: "Edición de Video / Contenido",
    role4: "Automatizaciones / Operaciones (Make/Zapier)",
  },
  en: {
    title: "Ready for your next opportunity?",
    subtitle:
      "Fill out the form and a recruiter will contact you within 48 hours.",
    name: "Full name",
    email: "Email",
    phone: "Phone / WhatsApp",
    role: "Role sought",
    send: "Send",
    sending: "Sending…",
    back: "Back",
    success: "Thank you! We'll contact you soon.",
    error: "Error sending. Please try again.",
    validation: "Please complete all fields to continue.",
    cvLabel: "Attach your CV",
    cvOpt: "Optional CV (PDF, DOCX, max 5MB)",
    cvRequired: "CV required (PDF, DOCX, max 5MB)",
    gen: "Gender",
    genM: "Male",
    genF: "Female",
    genO: "Other",
    exp: "Experience (years)",
    exp0: "No experience",
    exp1: "1-3 years",
    exp2: "3-5 years",
    exp3: "5+ years",
    portfolio: "Portfolio / LinkedIn",
    extra: "Tell us more (optional)",
    role1: "Customer Service (SDR/CSR)",
    role2: "Virtual Assistant / Admin",
    role3: "Video Editing / Content",
    role4: "Automations / Operations (Make/Zapier)",
  },
};

const ROLE_OPTIONS = ["role1", "role2", "role3", "role4"];

function readUrlParams(): QuizParams {
  const p = new URLSearchParams(window.location.search);
  return {
    score: p.get("score") || "",
    role: p.get("role") || "",
    q7: p.get("q7") || "",
    lang: (p.get("lang") as Lang) || "es",
  };
}

function cx(...classes: (string | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export default function FormApp() {
  const params = readUrlParams();
  const rawLang = params.lang;
  const lang: Lang = rawLang === "en" ? "en" : "es";
  const t = LABELS[lang];

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    role: params.role || ROLE_OPTIONS[0],
    gender: "",
    experience: "",
    cv: null as File | null,
    cvName: "",
    portfolio: "",
    extra: "",
  });

  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (params.role && !form.role) {
      setForm((f) => ({ ...f, role: params.role }));
    }
  }, [params.role]);

  const update = (key: string, value: string | File | null) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErr(null);
  };

  const cvRequired = form.role === "role1" || form.role === "role2";

  const validate = () => {
    if (!form.fullName.trim() || !form.email.trim() || !form.phone.trim())
      return false;
    if (cvRequired && !form.cv) return false;
    return true;
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!validate()) {
      setErr(t.validation);
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      await new Promise((res, rej) => setTimeout(res, 900));
      setDone(true);
    } catch {
      setErr(t.error);
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-xl w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center">
          <div className="text-4xl mb-4">🎉</div>
          <h2 className="text-2xl font-semibold mb-3">{t.success}</h2>
          <p className="text-slate-300 text-sm">
            {lang === "es"
              ? "Próximamente nos pondremos en contacto."
              : "We'll reach out soon."}
          </p>
          <a
            href="/"
            className="inline-block mt-6 px-4 py-2 rounded-lg bg-white text-slate-900 text-sm font-medium hover:bg-slate-200"
          >
            {t.back}
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-8">
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight mb-2">
            {t.title}
          </h1>
          <p className="text-slate-300 text-lg">{t.subtitle}</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 md:p-8">
          <div className="flex items-center gap-2 mb-8 text-sm text-slate-400">
            <span
              className={cx(
                "px-3 py-1 rounded-full text-xs font-medium",
                step === 1
                  ? "bg-white text-slate-900"
                  : "bg-slate-800 text-slate-300"
              )}
            >
              {lang === "es" ? "Datos" : "Data"}
            </span>
            <span className="h-px flex-1 bg-slate-800" />
            <span
              className={cx(
                "px-3 py-1 rounded-full text-xs font-medium",
                step === 2
                  ? "bg-white text-slate-900"
                  : "bg-slate-800 text-slate-300"
              )}
            >
              {lang === "es" ? "CV" : "CV"}
            </span>
          </div>

          <form onSubmit={handleSubmit}>
            {step === 1 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {t.name}
                  </label>
                  <input
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-white/30"
                    value={form.fullName}
                    onChange={(e) => update("fullName", e.target.value)}
                    placeholder={t.name}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {t.email}
                  </label>
                  <input
                    type="email"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-white/30"
                    value={form.email}
                    onChange={(e) => update("email", e.target.value)}
                    placeholder={t.email}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {t.phone}
                  </label>
                  <input
                    type="tel"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-white/30"
                    value={form.phone}
                    onChange={(e) => update("phone", e.target.value)}
                    placeholder={t.phone}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {t.role}
                  </label>
                  <select
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-white/30"
                    value={form.role}
                    onChange={(e) => update("role", e.target.value)}
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {t[opt]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {t.gen}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {["genM", "genF", "genO"].map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => update("gender", g)}
                        className={cx(
                          "rounded-xl px-4 py-3 text-sm border transition-colors",
                          form.gender === g
                            ? "bg-white text-slate-900 border-white"
                            : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                        )}
                      >
                        {t[g]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {t.exp}
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { v: "0", k: "exp0" },
                      { v: "1", k: "exp1" },
                      { v: "3", k: "exp2" },
                      { v: "5", k: "exp3" },
                    ].map(({ v, k }) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => update("experience", v)}
                        className={cx(
                          "rounded-xl px-4 py-3 text-sm border transition-colors",
                          form.experience === v
                            ? "bg-white text-slate-900 border-white"
                            : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                        )}
                      >
                        {t[k]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!form.fullName.trim() || !form.email.trim() || !form.phone.trim()) {
                        setErr(t.validation);
                        return;
                      }
                      setStep(2);
                    }}
                    className="w-full bg-white text-slate-900 font-semibold py-3 rounded-xl hover:bg-slate-200 transition-colors"
                  >
                    {lang === "es" ? "Siguiente" : "Next"}
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {cvRequired ? t.cvRequired : t.cvLabel}
                  </label>
                  <p className="text-xs text-slate-500 mb-2">
                    {cvRequired
                      ? (lang === "es"
                          ? "PDF, DOCX — máximo 5MB"
                          : "PDF, DOCX — max 5MB")
                      : (lang === "es"
                          ? "Opcional: PDF, DOCX — máximo 5MB"
                          : "Optional: PDF, DOCX — max 5MB")}
                  </p>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      update("cv", f);
                      update("cvName", f?.name || "");
                    }}
                  />
                  {!form.cv && !cvRequired && (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-300 hover:border-slate-700"
                    >
                      {lang === "es" ? "Elegir archivo" : "Choose file"}
                    </button>
                  )}
                  {form.cv && (
                    <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm">
                      <span className="text-slate-300 truncate">
                        {form.cvName}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          update("cv", null);
                          update("cvName", "");
                          if (fileRef.current) fileRef.current.value = "";
                        }}
                        className="text-red-400 text-xs ml-2 shrink-0"
                      >
                        {lang === "es" ? "Quitar" : "Remove"}
                      </button>
                    </div>
                  )}
                  {cvRequired && (
                    <p className="text-xs text-red-400">
                      {t.cvRequired}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {t.portfolio}
                  </label>
                  <input
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-white/30"
                    value={form.portfolio}
                    onChange={(e) => update("portfolio", e.target.value)}
                    placeholder="https://..."
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {t.extra}
                  </label>
                  <textarea
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-white/30 min-h-[90px]"
                    value={form.extra}
                    onChange={(e) => update("extra", e.target.value)}
                    placeholder={t.extra}
                  />
                </div>

                {err && <p className="text-sm text-red-400">{err}</p>}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-4 py-3 rounded-xl border border-slate-800 text-slate-300 text-sm hover:border-slate-700"
                  >
                    {t.back}
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 bg-white text-slate-900 font-semibold py-3 rounded-xl text-sm hover:bg-slate-200 disabled:opacity-60 transition-colors"
                  >
                    {loading ? t.sending : t.send}
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}