import { useState } from 'react';

interface QuizIntroViewProps {
  lang: string;
  setLang: (lang: string) => void;
  t: (key: string) => string | string[];
  onSubmit: (data: { name: string; email: string; industry: string; teamSize: string }) => void;
  onBack: () => void;
}

export function QuizIntroView({ lang, setLang, t, onSubmit, onBack }: QuizIntroViewProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [industry, setIndustry] = useState('');
  const [teamSize, setTeamSize] = useState('');
  const [errors, setErrors] = useState<Record<string, boolean>>({});

  const handleSubmit = () => {
    const e: Record<string, boolean> = {};
    if (!name.trim()) e.name = true;
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = true;
    if (!industry) e.industry = true;
    if (!teamSize) e.teamSize = true;
    setErrors(e);
    if (Object.keys(e).length === 0) onSubmit({ name, email, industry, teamSize });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-pastel-blue-50 to-pastel-purple-50 pt-24 pb-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <button onClick={onBack} className="text-sm text-slate-400 hover:text-slate-700 mb-8 font-medium">{String(t('qi.back'))}</button>
        <div className="grid md:grid-cols-2 gap-10 items-start">
          <div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-4 leading-tight">
              {String(t('qi.title1'))} <span className="bg-gradient-to-r from-blue-500 to-indigo-500 bg-clip-text text-transparent">{String(t('qi.title2'))}</span>{' '}
              <span className="bg-gradient-to-r from-indigo-500 to-purple-500 bg-clip-text text-transparent">{String(t('qi.title3'))}</span>
            </h2>
            <p className="text-slate-500 text-sm leading-relaxed mb-8">{String(t('qi.sub'))}</p>
            <div className="space-y-3 mb-8">
              {['qi.check1', 'qi.check2', 'qi.check3', 'qi.check4', 'qi.check5', 'qi.check6'].map((k, i) => (
                <div key={i} className="flex items-start gap-3 bg-white/60 rounded-xl p-3 border border-slate-100">
                  <span className="text-red-400 mt-0.5">✗</span>
                  <span className="text-sm text-slate-600">{String(t(k))}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-4 text-center">
              <div className="bg-white/60 rounded-xl p-3 border border-slate-100 flex-1">
                <div className="text-lg font-extrabold text-blue-500">33%</div>
                <div className="text-[10px] text-slate-400">{lang === 'es' ? 'del tiempo en emails' : 'of time on emails'}</div>
              </div>
              <div className="bg-white/60 rounded-xl p-3 border border-slate-100 flex-1">
                <div className="text-lg font-extrabold text-indigo-500">20h+</div>
                <div className="text-[10px] text-slate-400">{lang === 'es' ? 'recuperables/semana' : 'recoverable/week'}</div>
              </div>
              <div className="bg-white/60 rounded-xl p-3 border border-slate-100 flex-1">
                <div className="text-lg font-extrabold text-purple-500">3x</div>
                <div className="text-[10px] text-slate-400">{lang === 'es' ? 'más output/$' : 'more output/$'}</div>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
            <h3 className="font-bold text-slate-800 mb-1">{String(t('qi.formTitle'))}</h3>
            <p className="text-xs text-slate-400 mb-5">{String(t('qi.formSub'))}</p>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">{String(t('qi.name'))}</label>
                <input
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-300 transition"
                  placeholder={String(t('qi.namePh'))}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                {errors.name && <span className="text-xs text-red-400 mt-1 block">Required</span>}
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">{String(t('qi.email'))}</label>
                <input
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-300 transition"
                  placeholder={String(t('qi.emailPh'))}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                {errors.email && <span className="text-xs text-red-400 mt-1 block">Required</span>}
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">{String(t('qi.industry'))}</label>
                <select
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-300 transition bg-white"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                >
                  <option value="">{String(t('qi.industryPh'))}</option>
                  {['E-commerce / Retail', 'Marketing Agency', 'Real Estate', 'Consulting / Coaching', 'SaaS / Technology', 'Health & Wellness', 'Education', 'Professional Services', 'Construction / Contractor', 'Other'].map((ind) => (
                    <option key={ind} value={ind}>{ind}</option>
                  ))}
                </select>
                {errors.industry && <span className="text-xs text-red-400 mt-1 block">Required</span>}
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">{String(t('qi.teamSize'))}</label>
                <select
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-300 transition bg-white"
                  value={teamSize}
                  onChange={(e) => setTeamSize(e.target.value)}
                >
                  <option value="">{String(t('qi.teamSizePh'))}</option>
                  {['Just me (Solopreneur)', '2–5 people', '6–15 people', '16–50 people', '50+ people'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                {errors.teamSize && <span className="text-xs text-red-400 mt-1 block">Required</span>}
              </div>
              <p className="text-[11px] text-slate-400">{String(t('qi.privacy'))}</p>
              <button onClick={handleSubmit} className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm py-3.5 rounded-xl transition-all active:scale-[0.97]">{String(t('qi.submit'))}</button>
              <p className="text-[10px] text-slate-400 text-center">{String(t('qi.submitSub'))}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}