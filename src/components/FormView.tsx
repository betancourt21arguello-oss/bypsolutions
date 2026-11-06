import { useEffect, useState } from 'react';
import { fetchMatchingCandidates } from '@/utils/supabase';
import type { ScoreResult } from '@/utils/scoring';

interface FormViewProps {
  lang: string;
  setLang: (l: string) => void;
  result: ScoreResult | null;
  leadData: { name: string; email: string; industry: string; teamSize: string } | null;
  q7Index: number;
  onBack: () => void;
}

interface Candidate {
  id: string;
  full_name: string;
  role_type: string;
  summary?: string;
  photo_url?: string;
  skills?: string[];
  availability_status?: string;
  [key: string]: unknown;
}

export function FormView({ lang, setLang, result, leadData, q7Index, onBack }: FormViewProps) {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [form, setForm] = useState({
    name: leadData?.name || '',
    email: leadData?.email || '',
    phone: '',
    industry: leadData?.industry || '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    fetchMatchingCandidates(q7Index).then((c) => setCandidates(c as Candidate[]));
  }, [q7Index]);

  const diagnosticData = result
    ? {
        score: result.score,
        status: result.status,
        monthlyHours: result.monthlyHours,
        estimatedSavings: result.estimatedSavings,
        recommendedRole: result.recommendedRole[lang as 'en' | 'es'] || result.recommendedRole.en,
        recommendedRate: result.recommendedRate,
      }
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await new Promise((r) => setTimeout(r, 1000));
    if (result) {
      localStorage.setItem('byp_diagnostic', JSON.stringify({
        score: result.score,
        status: result.status,
        recommendedRole: result.recommendedRole,
        recommendedRate: result.recommendedRate,
        monthlyHours: result.monthlyHours,
        estimatedSavings: result.estimatedSavings,
        q7Index,
        lang,
        name: form.name,
        email: form.email,
        industry: form.industry,
      }));
    }
    setSubmitted(true);
    setSubmitting(false);
  };

  const statusColors: Record<string, string> = {
    healthy: 'text-emerald-500',
    opportunity: 'text-amber-500',
    bottleneck: 'text-red-500',
  };

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-white via-pastel-blue-50 to-pastel-purple-50">
        <div className="max-w-lg w-full bg-white rounded-3xl p-8 border border-slate-100 shadow-lg text-center">
          <div className="w-16 h-16 mx-auto bg-gradient-to-br from-emerald-400 to-teal-400 rounded-full flex items-center justify-center text-white text-3xl mb-4 shadow-lg">✓</div>
          <h2 className="text-2xl font-extrabold text-slate-900 mb-2">{lang === 'es' ? '¡Solicitud Enviada!' : 'Request Sent!'}</h2>
          <p className="text-slate-500 text-sm mb-6">
            {lang === 'es'
              ? 'Gracias por tu interés. Nuestro equipo revisará tu diagnóstico y te contactará en 24 horas.'
              : 'Thank you! Our team will review your diagnostic and reach out within 24 hours.'}
          </p>
          <a href={`/talent.html?score=${result?.score || 0}&role=${encodeURIComponent(diagnosticData?.recommendedRole || '')}&q7=${q7Index}&lang=${lang}`}
             className="inline-flex items-center gap-2 bg-slate-900 text-white font-semibold text-sm px-6 py-3 rounded-xl hover:bg-slate-800 transition">
            {lang === 'es' ? 'Ver Talent Bench Completo →' : 'View Full Talent Bench →'}
          </a>
          <button onClick={onBack} className="block mx-auto mt-4 text-xs text-slate-400 hover:text-slate-700 transition">
            {lang === 'es' ? '← Volver al inicio' : '← Back to home'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-pastel-blue-50 to-pastel-purple-50">
      <header className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-xl border-b border-slate-100">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 cursor-pointer" onClick={onBack}>
            <img src="/img/logo.png" alt="ByP Solutions" className="h-7 w-auto" />
            <span className="font-bold text-slate-800 text-sm">ByP Solutions</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center bg-slate-100 rounded-lg p-0.5 text-xs font-semibold">
              <button onClick={() => setLang('en')} className={`px-2.5 py-1.5 rounded-md transition-all ${lang === 'en' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400'}`}>EN</button>
              <button onClick={() => setLang('es')} className={`px-2.5 py-1.5 rounded-md transition-all ${lang === 'es' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400'}`}>ES</button>
            </div>
            <button onClick={onBack} className="text-xs text-slate-400 hover:text-slate-700 font-medium">{lang === 'es' ? '← Volver' : '← Back'}</button>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 pt-24 pb-16">
        {diagnosticData && (
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm mb-8">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-lg">📊</span>
              <h2 className="font-bold text-slate-800">{lang === 'es' ? 'Resumen de tu Diagnóstico' : 'Your Diagnostic Summary'}</h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-slate-50 rounded-xl p-3 text-center">
                <div className="text-lg font-extrabold text-slate-900">{diagnosticData.score}</div>
                <div className={`text-[10px] font-bold ${statusColors[diagnosticData.status]}`}>
                  {lang === 'es'
                    ? (diagnosticData.status === 'healthy' ? 'Saludable' : diagnosticData.status === 'opportunity' ? 'Oportunidad' : 'Crítico')
                    : (diagnosticData.status === 'healthy' ? 'Healthy' : diagnosticData.status === 'opportunity' ? 'Opportunity' : 'Bottleneck')}
                </div>
              </div>
              <div className="bg-slate-50 rounded-xl p-3 text-center">
                <div className="text-lg font-extrabold text-slate-900">{diagnosticData.monthlyHours}h</div>
                <div className="text-[10px] text-slate-400 font-medium">{lang === 'es' ? 'Horas delegables/mes' : 'Delegable hrs/mo'}</div>
              </div>
              <div className="bg-slate-50 rounded-xl p-3 text-center">
                <div className="text-lg font-extrabold text-emerald-600">${diagnosticData.estimatedSavings.toLocaleString()}</div>
                <div className="text-[10px] text-slate-400 font-medium">{lang === 'es' ? 'Ahorro estimado/mes' : 'Est. savings/mo'}</div>
              </div>
              <div className="bg-slate-50 rounded-xl p-3 text-center">
                <div className="text-sm font-extrabold text-indigo-600 truncate">{diagnosticData.recommendedRole}</div>
                <div className="text-[10px] text-slate-400 font-medium">{diagnosticData.recommendedRate}</div>
              </div>
            </div>
          </div>
        )}

        {candidates.length > 0 && (
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-slate-800 flex items-center gap-2">
                <span className="text-lg">⭐</span>
                {lang === 'es' ? 'Perfiles Recomendados para Ti' : 'Recommended Profiles For You'}
              </h2>
              <a href={`/talent.html?score=${result?.score || 0}&role=${encodeURIComponent(diagnosticData?.recommendedRole || '')}&q7=${q7Index}&lang=${lang}`}
                 className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition">
                {lang === 'es' ? 'Ver todos →' : 'View all →'}
              </a>
            </div>
            <div className="space-y-3">
              {candidates.slice(0, 3).map((c, i) => (
                <div key={c.id || i} className="flex items-center gap-4 p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <img src={c.photo_url || `https://api.dicebear.com/7.x/initials/svg?seed=${c.full_name}`}
                       alt={c.full_name} className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-sm flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-800 text-sm">{c.full_name}</div>
                    <div className="text-xs text-slate-400 truncate">{c.role_type}</div>
                    {c.skills && c.skills.length > 0 && (
                      <div className="flex gap-1 mt-1 flex-wrap">
                        {c.skills.slice(0, 3).map((s, j) => (
                          <span key={j} className="text-[9px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded font-semibold">{s}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className={`w-2 h-2 rounded-full ${c.availability_status === 'available' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                    <span className={`text-xs font-semibold ${c.availability_status === 'available' ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {c.availability_status === 'available' ? (lang === 'es' ? 'Disponible' : 'Available') : 'Standby'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="text-center mb-8">
          <p className="text-sm text-slate-400">{lang === 'es' ? '¿No ves lo que buscas?' : 'Don\'t see what you need?'}</p>
          <a href={`/talent.html?score=${result?.score || 0}&role=${encodeURIComponent(diagnosticData?.recommendedRole || '')}&q7=${q7Index}&lang=${lang}`}
             className="text-sm font-bold text-indigo-600 hover:text-indigo-800 transition">
            {lang === 'es' ? 'Explorar Talent Bench Completo →' : 'Explore Full Talent Bench →'}
          </a>
        </div>

        <div className="bg-white rounded-2xl p-6 md:p-8 border border-slate-100 shadow-sm">
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 bg-indigo-50 border border-indigo-100 rounded-full px-4 py-1.5 mb-4">
              <span className="text-[11px] font-bold text-indigo-600 tracking-wider uppercase">
                {lang === 'es' ? 'Agenda tu auditoría' : 'Schedule Your Audit'}
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 mb-2">
              {lang === 'es' ? '¿Listo para recuperar tu tiempo?' : 'Ready to reclaim your time?'}
            </h1>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              {lang === 'es'
                ? 'Completa el formulario y te contactaremos en 24 horas con los candidatos ideales.'
                : 'Fill out the form and we\'ll reach out within 24 hours with the ideal candidates.'}
            </p>
          </div>
          <form onSubmit={handleSubmit} className="max-w-2xl mx-auto space-y-5">
            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  {lang === 'es' ? 'Nombre completo' : 'Full name'} <span className="text-red-400">*</span>
                </label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 transition"
                  placeholder={lang === 'es' ? 'Ej: María García' : 'e.g. Sarah Mitchell'} />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Email <span className="text-red-400">*</span></label>
                <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 transition"
                  placeholder="sarah@company.com" />
              </div>
            </div>
            <div className="grid md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">{lang === 'es' ? 'Teléfono (WhatsApp)' : 'Phone (WhatsApp)'}</label>
                <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 transition"
                  placeholder="+1 (555) 000-0000" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">{lang === 'es' ? 'Industria' : 'Industry'}</label>
                <input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 transition"
                  placeholder={lang === 'es' ? 'Tu industria' : 'Your industry'} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">{lang === 'es' ? 'Mensaje (opcional)' : 'Message (optional)'}</label>
              <textarea rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 transition resize-none"
                placeholder={lang === 'es' ? 'Cuéntanos más...' : 'Tell us more...'} />
            </div>
            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>🔒</span>
                {lang === 'es' ? 'Tus datos están seguros' : 'Your data is secure'}
              </div>
              <button type="submit" disabled={submitting}
                className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm px-8 py-3.5 rounded-xl transition-all active:scale-[0.97] disabled:opacity-50">
                {submitting ? (lang === 'es' ? 'Enviando...' : 'Sending...') : (lang === 'es' ? 'Solicitar Mi Auditoría Gratuita' : 'Request My Free Audit')}
                <span className="bg-white/15 rounded-lg px-1.5 py-0.5 text-xs">→</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
