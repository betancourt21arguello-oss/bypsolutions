import { useState, useEffect, useRef } from 'react';
import { T } from '@/data/translations';
import { industries, teamSizes, QUIZ_KEYS, pricingPlans, marketTable, fallbackTestimonials } from '@/data/constants';
import { calculateScore } from '@/utils/scoring';
import { fetchTestimonials } from '@/utils/supabase';
import { QuizIntroView } from '@/components/QuizIntroView';
import { QuizStepView } from '@/components/QuizStepView';
import { LoadingView } from '@/components/LoadingView';
import { ResultsView } from '@/components/ResultsView';
import { FormView } from '@/components/FormView';

type View = 'landing' | 'quiz-intro' | 'quiz-step' | 'loading' | 'results' | 'form';

function App() {
  const [lang, setLang] = useState(() => {
    try {
      return (navigator.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en';
    } catch {
      return 'en';
    }
  });
  const [view, setView] = useState<View>('landing');
  const [quizStep, setQuizStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [leadData, setLeadData] = useState<{ name: string; email: string; industry: string; teamSize: string } | null>(null);
  const [result, setResult] = useState<ReturnType<typeof calculateScore> | null>(null);
  const [testimonials, setTestimonials] = useState(fallbackTestimonials);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [view]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    fetchTestimonials().then((t) => {
      if (t.length > 0) setTestimonials(t);
    });
  }, []);

  const t = (key: string) => T(lang, key);
  const goTo = (v: View) => setView(v);
  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    setMobileMenu(false);
  };

  const handleIntroSubmit = (data: { name: string; email: string; industry: string; teamSize: string }) => {
    setLeadData(data);
    setQuizStep(0);
    goTo('quiz-step');
  };

  const handleAnswer = (stepIdx: number, optionIdx: number) => {
    const key = QUIZ_KEYS[stepIdx];
    const newAnswers = { ...answers, [key]: optionIdx };
    setAnswers(newAnswers);
    setTimeout(() => {
      if (stepIdx < QUIZ_KEYS.length - 1) {
        setQuizStep(stepIdx + 1);
      } else {
        goTo('loading');
        setLoadingStep(0);
        const steps = [1, 2, 3, 4, 5];
        steps.forEach((s, i) => {
          setTimeout(() => setLoadingStep(s), (i + 1) * 600);
        });
        setTimeout(() => {
          const qa: Record<string, number> = {};
          QUIZ_KEYS.forEach((k, i) => {
            qa[k] = newAnswers[k] ?? 0;
          });
          setResult(calculateScore(qa));
          goTo('results');
        }, 3500);
      }
    }, 400);
  };

  const handleRestart = () => {
    setAnswers({});
    setQuizStep(0);
    setResult(null);
    setLeadData(null);
    goTo('landing');
  };

  return (
    <div className="min-h-screen">
      {/* HEADER */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled ? 'bg-white/90 backdrop-blur-xl shadow-sm border-b border-slate-100/80' : 'bg-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 md:h-[72px]">
            <div
              className="flex items-center gap-2.5 cursor-pointer"
              onClick={() => {
                goTo('landing');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <img src="/img/logo.png" alt="ByP Solutions" className="h-8 w-auto" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              <div className="leading-none">
                <span className="font-bold text-slate-800 text-[15px] tracking-tight block">ByP Solutions</span>
                <span className="text-[10px] text-blue-500 font-bold tracking-[0.15em] uppercase">BPO</span>
              </div>
            </div>
            <nav className="hidden md:flex items-center gap-1">
              {[
                { l: 'nav.howItWorks', id: 'como-funciona' },
                { l: 'nav.whyUs', id: 'por-que-nosotros' },
                { l: 'nav.pricing', id: 'precios' },
              ].map((i) => (
                <button
                  key={i.id}
                  onClick={() => {
                    goTo('landing');
                    setTimeout(() => scrollTo(i.id), 50);
                  }}
                  className="px-3.5 py-2 text-[13px] font-medium text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-50 transition-all"
                >
                  {String(t(i.l))}
                </button>
              ))}
            </nav>
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100/80 rounded-lg p-0.5 text-xs font-semibold">
                <button
                  onClick={() => setLang('en')}
                  className={`px-2.5 py-1.5 rounded-md transition-all ${lang === 'en' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                >
                  EN
                </button>
                <button
                  onClick={() => setLang('es')}
                  className={`px-2.5 py-1.5 rounded-md transition-all ${lang === 'es' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                >
                  ES
                </button>
              </div>
              <button
                onClick={() => goTo('quiz-intro')}
                className="hidden sm:inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-all active:scale-[0.97]"
              >
                {String(t('nav.cta'))}
                <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
              <button
                onClick={() => setMobileMenu(!mobileMenu)}
                className="md:hidden p-2 rounded-lg hover:bg-slate-100 transition-colors"
                aria-label="Menu"
              >
                <div className="w-[18px] space-y-[4px]">
                  <span className={`block h-[2px] bg-slate-700 rounded-full transition-all ${mobileMenu ? 'rotate-45 translate-y-[6px]' : ''}`} />
                  <span className={`block h-[2px] bg-slate-700 rounded-full transition-all ${mobileMenu ? 'opacity-0' : ''}`} />
                  <span className={`block h-[2px] bg-slate-700 rounded-full transition-all ${mobileMenu ? '-rotate-45 -translate-y-[6px]' : ''}`} />
                </div>
              </button>
            </div>
          </div>
          <div className={`md:hidden transition-all duration-300 overflow-hidden ${mobileMenu ? 'max-h-60 pb-4' : 'max-h-0'}`}>
            <div className="border-t border-slate-100 pt-3 space-y-1">
              {[
                { l: 'nav.howItWorks', id: 'como-funciona' },
                { l: 'nav.whyUs', id: 'por-que-nosotros' },
                { l: 'nav.pricing', id: 'precios' },
              ].map((i) => (
                <button
                  key={i.id}
                  onClick={() => {
                    goTo('landing');
                    setTimeout(() => scrollTo(i.id), 50);
                  }}
                  className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  {String(t(i.l))}
                </button>
              ))}
              <button
                onClick={() => goTo('quiz-intro')}
                className="w-full bg-slate-900 text-white text-sm font-semibold px-4 py-3 rounded-xl mt-2 transition-all"
              >
                {String(t('nav.cta'))} →
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* LANDING VIEW */}
      {view === 'landing' && (
        <div>
          {/* HERO */}
          <section className="relative min-h-screen flex items-center justify-center overflow-hidden bg-gradient-to-br from-white via-pastel-blue-50 to-pastel-purple-50 pt-20">
            <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
              <div className="absolute -top-40 -right-40 w-[550px] h-[550px] bg-pastel-blue-100 rounded-full opacity-50 blur-[100px]" />
              <div className="absolute -bottom-32 -left-32 w-[400px] h-[400px] bg-pastel-purple-100 rounded-full opacity-40 blur-[100px]" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[200px] bg-pastel-green-50 rounded-full opacity-30 blur-[120px]" />
            </div>
            <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center py-12">
              <div className="animate-fadeUp inline-flex items-center gap-2 bg-white/70 backdrop-blur-sm border border-slate-200/60 rounded-full px-4 py-1.5 mb-8 shadow-sm">
                <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
                <span className="text-[11px] font-semibold text-slate-500 tracking-wide">{String(t('hero.badge'))}</span>
              </div>
              <h1 className="animate-fadeUp animate-fadeUp1 text-[2.5rem] sm:text-5xl md:text-6xl lg:text-[4.25rem] font-extrabold text-slate-900 leading-[1.08] tracking-[-0.02em] mb-6">
                {String(t('hero.headline1'))}{' '}
                <span className="bg-gradient-to-r from-blue-500 to-indigo-500 bg-clip-text text-transparent">{String(t('hero.headline2'))}</span>
                <br className="hidden sm:block" />
                <span className="sm:hidden"> </span>
                {String(t('hero.headline3'))}{' '}
                <span className="bg-gradient-to-r from-indigo-500 to-purple-500 bg-clip-text text-transparent">{String(t('hero.headline4'))}</span>
              </h1>
              <p className="animate-fadeUp animate-fadeUp2 max-w-2xl mx-auto text-base sm:text-lg text-slate-500 leading-relaxed mb-10 font-medium">
                {String(t('hero.sub'))}
              </p>
              <div className="animate-fadeUp animate-fadeUp3 flex flex-col sm:flex-row gap-3 justify-center items-center mb-16">
                <button
                  onClick={() => goTo('quiz-intro')}
                  className="group flex items-center gap-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm sm:text-base px-7 py-3.5 sm:py-4 rounded-2xl shadow-xl shadow-slate-200 transition-all active:scale-[0.97]"
                >
                  <span>{String(t('hero.cta1'))}</span>
                  <span className="bg-white/15 rounded-lg px-1.5 py-0.5 text-xs group-hover:translate-x-0.5 transition-transform">→</span>
                </button>
                <button
                  onClick={() => {
                    goTo('landing');
                    setTimeout(() => scrollTo('como-funciona'), 50);
                  }}
                  className="flex items-center gap-2 text-slate-500 hover:text-slate-700 font-semibold text-sm px-5 py-3.5 rounded-2xl hover:bg-white/60 border border-transparent hover:border-slate-200/50 transition-all"
                >
                  {String(t('hero.cta2'))} <span className="text-slate-300">↓</span>
                </button>
              </div>
              <div className="animate-fadeUp animate-fadeUp4 grid grid-cols-3 gap-3 sm:gap-4 max-w-xl mx-auto">
                {[
                  ['hero.stat1v', 'hero.stat1l'],
                  ['hero.stat2v', 'hero.stat2l'],
                  ['hero.stat3v', 'hero.stat3l'],
                ].map(([v, l], i) => (
                  <div key={i} className="bg-white/60 backdrop-blur-sm border border-white/70 rounded-2xl p-3 sm:p-4 shadow-sm">
                    <div className="text-xl sm:text-2xl font-extrabold bg-gradient-to-r from-blue-500 to-indigo-500 bg-clip-text text-transparent mb-0.5">
                      {String(t(v))}
                    </div>
                    <div className="text-[10px] sm:text-xs text-slate-400 font-medium leading-tight">{String(t(l))}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 opacity-30">
              <div className="w-5 h-8 border-[1.5px] border-slate-400 rounded-full flex justify-center pt-1.5">
                <div className="w-1 h-2 bg-slate-400 rounded-full animate-bounce" />
              </div>
            </div>
          </section>

          {/* HOW IT WORKS */}
          <section id="como-funciona" className="py-20 md:py-28 bg-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center mb-16">
                <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-100 rounded-full px-4 py-1.5 mb-5">
                  <span className="text-[11px] font-bold text-blue-500 tracking-[0.12em] uppercase">{String(t('how.badge'))}</span>
                </div>
                <h2 className="text-3xl sm:text-4xl md:text-[2.75rem] font-extrabold text-slate-900 tracking-tight mb-4">
                  {String(t('how.title1'))}{' '}
                  <span className="bg-gradient-to-r from-blue-500 to-indigo-500 bg-clip-text text-transparent">{String(t('how.title2'))}</span>
                </h2>
                <p className="max-w-xl mx-auto text-base text-slate-500 font-medium">{String(t('how.sub'))}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {[
                  ['🔍', 'how.s1', 'bg-blue-50 border-blue-100'],
                  ['🎯', 'how.s2', 'bg-indigo-50 border-indigo-100'],
                  ['⚡', 'how.s3', 'bg-purple-50 border-purple-100'],
                  ['📊', 'how.s4', 'bg-violet-50 border-violet-100'],
                ].map(([icon, key, bg], i) => (
                  <div key={i} className={`relative rounded-2xl border p-6 ${bg} hover-card`}>
                    <div className="text-2xl mb-4">{icon}</div>
                    <div className="text-[10px] font-bold tracking-[0.15em] text-slate-400 uppercase mb-2">
                      {String(i + 1).padStart(2, '0')}
                    </div>
                    <h3 className="font-bold text-slate-800 text-[15px] mb-2 leading-snug">{String(t(key + '.title'))}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{String(t(key + '.desc'))}</p>
                  </div>
                ))}
              </div>
              <div className="mt-14 bg-slate-50 rounded-2xl p-6 md:p-8 border border-slate-100">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-5 text-center">
                  {[
                    ['🛡️', 'how.trust1'],
                    ['📋', 'how.trust2'],
                    ['📈', 'how.trust3'],
                    ['🔄', 'how.trust4'],
                  ].map(([e, l], i) => (
                    <div key={i} className="flex flex-col items-center gap-2">
                      <span className="text-xl">{e}</span>
                      <span className="text-xs font-semibold text-slate-600">{String(t(l))}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* WHY US */}
          <section id="por-que-nosotros" className="py-20 md:py-28 bg-gradient-to-br from-slate-50 via-white to-pastel-blue-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center mb-16">
                <div className="inline-flex items-center gap-2 bg-indigo-50 border border-indigo-100 rounded-full px-4 py-1.5 mb-5">
                  <span className="text-[11px] font-bold text-indigo-500 tracking-[0.12em] uppercase">{String(t('why.badge'))}</span>
                </div>
                <h2 className="text-3xl sm:text-4xl md:text-[2.75rem] font-extrabold text-slate-900 tracking-tight mb-4">
                  {String(t('why.title1'))}{' '}
                  <span className="bg-gradient-to-r from-indigo-500 to-purple-500 bg-clip-text text-transparent">{String(t('why.title2'))}</span>
                  {String(t('why.title3'))}
                </h2>
                <p className="max-w-xl mx-auto text-base text-slate-500 font-medium">{String(t('why.sub'))}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {[
                  ['💎', 'why.r1'],
                  ['🧩', 'why.r2'],
                  ['📊', 'why.r3'],
                  ['⚡', 'why.r4'],
                  ['🛡️', 'why.r5'],
                  ['📈', 'why.r6'],
                ].map(([icon, key], i) => (
                  <div key={i} className="group bg-white rounded-2xl p-6 border border-slate-100/80 shadow-sm hover-card">
                    <div className="w-11 h-11 bg-gradient-to-br from-slate-50 to-blue-50 rounded-xl flex items-center justify-center text-xl mb-4 group-hover:scale-110 transition-transform duration-200">
                      {icon}
                    </div>
                    <h3 className="font-bold text-slate-800 text-[15px] mb-2">{String(t(key + '.title'))}</h3>
                    <p className="text-sm text-slate-500 leading-relaxed">{String(t(key + '.desc'))}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* TESTIMONIALS */}
          <section className="py-20 md:py-28 bg-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center mb-16">
                <div className="inline-flex items-center gap-2 bg-violet-50 border border-violet-100 rounded-full px-4 py-1.5 mb-5">
                  <span className="text-[11px] font-bold text-violet-500 tracking-[0.12em] uppercase">{String(t('testimonials.badge'))}</span>
                </div>
                <h2 className="text-3xl sm:text-4xl md:text-[2.75rem] font-extrabold text-slate-900 tracking-tight mb-4">
                  {String(t('testimonials.title1'))}{' '}
                  <span className="bg-gradient-to-r from-violet-500 to-purple-500 bg-clip-text text-transparent">{String(t('testimonials.title2'))}</span>
                </h2>
                <p className="max-w-xl mx-auto text-base text-slate-500 font-medium">{String(t('testimonials.sub'))}</p>
              </div>
              <div className="grid md:grid-cols-3 gap-6">
                {testimonials.slice(0, 3).map((test, i) => (
                  <div key={test.id || i} className="bg-gradient-to-br from-slate-50 to-white rounded-2xl p-6 border border-slate-100 shadow-sm hover-card">
                    <div className="flex items-center gap-3 mb-4">
                      <img
                        src={test.author_photo_url || `https://api.dicebear.com/7.x/initials/svg?seed=${test.author_name}`}
                        alt={test.author_name}
                        className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-sm"
                      />
                      <div>
                        <div className="font-bold text-slate-800 text-sm">{test.author_name}</div>
                        <div className="text-xs text-slate-400">
                          {test.author_role}
                          {test.author_company ? `, ${test.author_company}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-0.5 mb-3">
                      {Array.from({ length: test.rating || 5 }).map((_, j) => (
                        <span key={j} className="text-amber-400 text-sm">★</span>
                      ))}
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {lang === 'es' && test.content_es ? test.content_es : test.content_en}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* PRICING */}
          <section id="precios" className="py-20 md:py-28 bg-gradient-to-br from-slate-50 via-white to-pastel-purple-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center mb-12">
                <div className="inline-flex items-center gap-2 bg-emerald-50 border border-emerald-100 rounded-full px-4 py-1.5 mb-5">
                  <span className="text-[11px] font-bold text-emerald-600 tracking-[0.12em] uppercase">{String(t('pricing.badge'))}</span>
                </div>
                <h2 className="text-3xl sm:text-4xl md:text-[2.75rem] font-extrabold text-slate-900 tracking-tight mb-4">
                  {String(t('pricing.title1'))}{' '}
                  <span className="bg-gradient-to-r from-emerald-500 to-teal-500 bg-clip-text text-transparent">{String(t('pricing.title2'))}</span>
                </h2>
                <p className="max-w-xl mx-auto text-base text-slate-500 font-medium">{String(t('pricing.sub'))}</p>
              </div>
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 rounded-2xl p-4 text-center mb-10">
                <span className="text-sm font-semibold text-blue-700">{String(t('pricing.banner'))}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {pricingPlans.map((plan) => (
                  <div
                    key={plan.id}
                    className={`relative bg-white rounded-2xl p-5 border shadow-sm hover-card ${
                      plan.popular
                        ? 'border-indigo-300 shadow-indigo-100 ring-1 ring-indigo-200'
                        : plan.topTier
                        ? 'border-orange-200 shadow-orange-100 ring-1 ring-orange-200'
                        : 'border-slate-100'
                    }`}
                  >
                    {(plan.popular || plan.topTier) && (
                      <div
                        className={`absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[10px] font-bold text-white ${
                          plan.popular ? 'bg-gradient-to-r from-violet-500 to-indigo-500' : 'bg-gradient-to-r from-orange-400 to-red-500'
                        }`}
                      >
                        {plan.popular ? String(t('pricing.popular')) : String(t('pricing.topTier'))}
                      </div>
                    )}
                    <h3 className="font-bold text-slate-800 text-[14px] mb-3">{String(plan.title[lang as 'en' | 'es'] ?? plan.title.en)}</h3>
                    <div className="flex items-baseline gap-0.5 mb-1">
                      <span className="text-2xl font-extrabold text-slate-900">${plan.rate.toFixed(2)}</span>
                      <span className="text-xs text-slate-400">{String(t('pricing.perHr'))}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mb-3">
                      {String(t('pricing.globalAvg'))} ${plan.globalRate}
                      {String(t('pricing.perHr'))}
                    </div>
                    <ul className="space-y-1.5 mb-4">
                      {plan.tasks.map((task, i) => (
                        <li key={i} className="flex items-start gap-1.5 text-[11px] text-slate-600">
                          <span className="text-emerald-400 mt-0.5">✓</span>
                          {task}
                        </li>
                      ))}
                    </ul>
                    <button
                      onClick={() => goTo('quiz-intro')}
                      className={`w-full py-2.5 rounded-xl text-xs font-semibold transition-all active:scale-[0.97] ${
                        plan.popular
                          ? 'bg-gradient-to-r from-violet-500 to-indigo-500 text-white hover:opacity-90'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {String(t('pricing.calcCta'))}
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-12 bg-white rounded-2xl border border-slate-100 overflow-hidden shadow-sm">
                <div className="p-5 border-b border-slate-100">
                  <h3 className="font-bold text-slate-800">{String(t('pricing.tableTitle'))}</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50">
                        <th className="text-left px-5 py-3 font-semibold text-slate-500 text-xs">{String(t('pricing.category'))}</th>
                        <th className="text-center px-5 py-3 font-semibold text-blue-600 text-xs">{String(t('pricing.bypRate'))}</th>
                        <th className="text-center px-5 py-3 font-semibold text-slate-400 text-xs">{String(t('pricing.globalRate'))}</th>
                        <th className="text-center px-5 py-3 font-semibold text-emerald-600 text-xs">{String(t('pricing.savings'))}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {marketTable.map((row, i) => (
                        <tr key={i} className="border-b border-slate-50 hover:bg-slate-50/50">
                          <td className="px-5 py-3 font-medium text-slate-700">{row.category}</td>
                          <td className="px-5 py-3 text-center font-bold text-blue-600">
                            {row.bypRate}
                            <span className="text-slate-400">/hr</span>
                          </td>
                          <td className="px-5 py-3 text-center text-slate-400">
                            {row.globalRate}
                            <span className="text-slate-300">/hr</span>
                          </td>
                          <td className="px-5 py-3 text-center">
                            <span className="bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full text-xs font-bold">{row.savings}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>

          {/* FOOTER */}
          <footer className="bg-slate-900 text-slate-300 py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="bg-gradient-to-r from-blue-500/20 to-indigo-500/20 rounded-2xl p-8 md:p-12 text-center mb-12 border border-white/10">
                <h3 className="text-2xl md:text-3xl font-extrabold text-white mb-3">{String(t('footer.cta.title'))}</h3>
                <p className="text-slate-400 mb-6 max-w-lg mx-auto">{String(t('footer.cta.sub'))}</p>
                <button
                  onClick={() => goTo('quiz-intro')}
                  className="inline-flex items-center gap-2 bg-white text-slate-900 font-bold px-8 py-3.5 rounded-xl hover:bg-slate-100 transition-all active:scale-[0.97]"
                >
                  {String(t('footer.cta.btn'))}
                </button>
              </div>
              <div className="grid md:grid-cols-3 gap-8 mb-8">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <img src="/img/logo.png" alt="ByP Solutions" className="h-7 w-auto" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                    <span className="font-bold text-white text-lg">ByP Solutions</span>
                  </div>
                  <p className="text-sm text-slate-400 leading-relaxed">{String(t('footer.desc'))}</p>
                </div>
                <div>
                  <h4 className="text-white font-semibold mb-3 text-sm">{String(t('footer.services'))}</h4>
                  <ul className="space-y-2 text-sm">
                    <li>
                      <a href="#como-funciona" className="hover:text-white transition-colors">{String(t('nav.howItWorks'))}</a>
                    </li>
                    <li>
                      <a href="#por-que-nosotros" className="hover:text-white transition-colors">{String(t('nav.whyUs'))}</a>
                    </li>
                    <li>
                      <a href="#precios" className="hover:text-white transition-colors">{String(t('nav.pricing'))}</a>
                    </li>
                    <li>
                      <a href="/talent.html" className="hover:text-white transition-colors">
                        Talent Bench
                      </a>
                    </li>
                  </ul>
                </div>
                <div>
                  <h4 className="text-white font-semibold mb-3 text-sm">{String(t('footer.company'))}</h4>
                  <ul className="space-y-2 text-sm">
                    <li>
                      <a href="/form.html" className="hover:text-white transition-colors">
                        Apply as Talent
                      </a>
                    </li>
                    <li>
                      <a href="mailto:contact@bypsolutions.com" className="hover:text-white transition-colors">
                        Contact
                      </a>
                    </li>
                    <li>
                      <a href="#" className="hover:text-white transition-colors">{String(t('footer.privacy'))}</a>
                    </li>
                    <li>
                      <a href="/tos.html" className="hover:text-white transition-colors">{String(t('footer.terms'))}</a>
                    </li>
                  </ul>
                </div>
              </div>
              <div className="border-t border-slate-800 pt-6 text-center text-xs text-slate-500">{String(t('footer.rights'))}</div>
            </div>
          </footer>
        </div>
      )}

      {/* QUIZ INTRO */}
      {view === 'quiz-intro' && (
        <QuizIntroView
          lang={lang}
          setLang={setLang}
          t={t}
          onSubmit={handleIntroSubmit}
          onBack={() => goTo('landing')}
        />
      )}

      {/* QUIZ STEP */}
      {view === 'quiz-step' && (
        <QuizStepView
          lang={lang}
          t={t}
          step={quizStep}
          answers={answers}
          onSelect={(idx) => handleAnswer(quizStep, idx)}
          onBack={() => {
            if (quizStep > 0) setQuizStep(quizStep - 1);
            else goTo('quiz-intro');
          }}
        />
      )}

      {/* LOADING */}
      {view === 'loading' && <LoadingView lang={lang} t={t} loadingStep={loadingStep} />}

        {/* RESULTS */}
      {view === 'results' && result && (
        <ResultsView
          lang={lang}
          t={t}
          result={result}
          leadData={leadData}
          q7Index={answers.q7 ?? 0}
          onRestart={handleRestart}
          onForm={() => {
            localStorage.setItem('byp_diagnostic', JSON.stringify({
              score: result.score,
              status: result.status,
              recommendedRole: result.recommendedRole,
              recommendedRate: result.recommendedRate,
              monthlyHours: result.monthlyHours,
              estimatedSavings: result.estimatedSavings,
              q7Index: answers.q7 ?? 0,
              lang,
              name: leadData?.name || '',
              email: leadData?.email || '',
              industry: leadData?.industry || '',
            }));
            goTo('form');
          }}
        />
      )}

      {/* FORM */}
      {view === 'form' && (
        <FormView
          lang={lang}
          setLang={setLang}
          result={result}
          leadData={leadData}
          q7Index={answers.q7 ?? 0}
          onBack={() => goTo('results')}
        />
      )}
    </div>
  );
}

export default App;