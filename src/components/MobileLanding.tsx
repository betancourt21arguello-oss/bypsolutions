import { motion } from 'framer-motion';
import {
  ArrowRight,
  Cpu,
  FileText,
  Sparkles,
  ShieldCheck,
  Rocket,
  Heart,
  BarChart3,
} from 'lucide-react';

type Lang = 'en' | 'es';

interface MobileLandingProps {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: any;
  heroFomo: string;
  onOpenQuiz: () => void;
}

const MobileLanding = ({ lang, setLang, t, heroFomo, onOpenQuiz }: MobileLandingProps) => {
  return (
    <div className="min-h-screen bg-[#FDFCFB] text-[#1A202C]">
      <div className="sticky top-0 z-40 bg-[#FDFCFB]/90 backdrop-blur border-b border-slate-200/70 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP" className="h-8 w-auto" />
          <div>
            <p className="font-serif font-bold text-sm">ByP</p>
            <p className="text-[10px] uppercase tracking-[0.3em] text-slate-500">BPO</p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-slate-100 p-1 text-[10px] font-semibold">
          <button onClick={() => setLang('en')} className={`px-2.5 py-1 rounded-full ${lang === 'en' ? 'bg-white shadow-sm' : 'text-slate-500'}`}>EN</button>
          <button onClick={() => setLang('es')} className={`px-2.5 py-1 rounded-full ${lang === 'es' ? 'bg-white shadow-sm' : 'text-slate-500'}`}>ES</button>
        </div>
      </div>

      <div className="px-4 pt-8 pb-10">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.25em] text-amber-700 font-bold mb-4">
            <Sparkles size={12} />
            {t.hero.badge}
          </div>
          <h1 className="font-serif text-3xl leading-tight font-bold mb-4">{t.hero.h1}</h1>
          <p className="text-sm text-slate-600 leading-7 mb-6">{t.hero.p}</p>
          <div className="flex flex-col gap-3">
            <button onClick={onOpenQuiz} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1A202C] px-5 py-3 text-sm font-bold text-white">
              {t.hero.cta} <ArrowRight size={16} />
            </button>
            <p className="text-[11px] text-amber-700 font-semibold text-center">{heroFomo}</p>
          </div>
        </motion.div>
      </div>

      <div className="px-4 pb-10">
        <div className="rounded-[1.75rem] border border-slate-200 bg-slate-900 p-5 text-white">
          <p className="text-[10px] uppercase tracking-[0.25em] text-amber-400 font-bold mb-3">{t.process.eyebrow}</p>
          <h2 className="font-serif text-2xl font-bold mb-2">{t.process.h2}</h2>
          <p className="text-sm text-slate-300 leading-6 mb-5">{t.process.p}</p>
          <div className="space-y-3">
            {t.process.steps.map((step: any, idx: number) => (
              <div key={step.title} className="rounded-2xl bg-white/10 border border-white/10 p-4">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-9 h-9 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center text-sm font-bold">0{idx+1}</div>
                  <div>
                    <p className="text-sm font-semibold">{step.title}</p>
                    <p className="text-[11px] text-slate-400">{step.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="px-4 pb-10">
        <div className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-serif text-2xl font-bold mb-2">{t.marketplace.h2}</h2>
          <p className="text-sm text-slate-600 leading-6 mb-5">{t.marketplace.p}</p>
          <div className="space-y-3">
            {t.marketplace.items.slice(0, 4).map((item: any) => (
              <div key={item.name} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="font-semibold text-sm">{item.name}</p>
                  <span className="text-[11px] text-amber-700 font-semibold">{item.price}</span>
                </div>
                <p className="text-[12px] text-slate-500 leading-6">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="px-4 pb-10">
        <div className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-serif text-2xl font-bold mb-3">{t.index.h2}</h2>
          <div className="space-y-4">
            {t.index.metrics.map((m: any) => (
              <div key={m.label} className="rounded-2xl bg-slate-50 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold">{m.label}</span>
                  <span className="text-lg font-serif font-bold text-amber-700">{m.value}{m.suffix}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(m.value / 100 * 100, 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="px-4 pb-10">
        <div className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-serif text-2xl font-bold mb-3">{t.whyChoose.h2}</h2>
          <div className="space-y-3">
            {t.whyChoose.items.map((item: any, idx: number) => (
              <div key={item.title} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center">
                    {idx === 0 && <Sparkles size={16} />}
                    {idx === 1 && <Cpu size={16} />}
                    {idx === 2 && <BarChart3 size={16} />}
                    {idx === 3 && <FileText size={16} />}
                    {idx === 4 && <ShieldCheck size={16} />}
                    {idx === 5 && <Rocket size={16} />}
                  </div>
                  <p className="font-semibold text-sm">{item.title}</p>
                </div>
                <p className="text-sm text-slate-600 leading-6">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="px-4 pb-16">
        <div className="rounded-[1.75rem] bg-slate-900 text-white p-5">
          <h2 className="font-serif text-2xl font-bold mb-3">{t.footer.h2}</h2>
          <p className="text-sm text-slate-300 leading-6 mb-5">{t.footer.p}</p>
          <button onClick={onOpenQuiz} className="inline-flex items-center justify-center gap-2 rounded-full bg-amber-500 px-5 py-3 text-sm font-bold text-slate-900 mb-4">
            {t.footer.cta} <ArrowRight size={16} />
          </button>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <a href="#" className="rounded-2xl border border-white/10 px-3 py-2 text-center inline-flex items-center justify-center gap-2"><img width="40" height="40" src="https://img.icons8.com/office/40/about.png" alt="about" className="h-4 w-auto" /> About</a>
            <a href="#" className="rounded-2xl border border-white/10 px-3 py-2 text-center inline-flex items-center justify-center gap-2"><img width="64" height="64" src="https://img.icons8.com/cute-clipart/64/terms-and-conditions.png" alt="terms-and-conditions" className="h-4 w-auto" /> Terms</a>
            <a href="https://www.linkedin.com/" className="rounded-2xl border border-white/10 px-3 py-2 text-center inline-flex items-center justify-center gap-2"><img width="48" height="48" src="https://img.icons8.com/fluency/48/linkedin.png" alt="linkedin" className="h-4 w-auto" /> LinkedIn</a>
            <a href="https://www.instagram.com/" className="rounded-2xl border border-white/10 px-3 py-2 text-center inline-flex items-center justify-center gap-2"><img width="48" height="48" src="https://img.icons8.com/fluency/48/instagram-new.png" alt="instagram-new" className="h-4 w-auto" /> Instagram</a>
            <a href="https://www.facebook.com/" className="rounded-2xl border border-white/10 px-3 py-2 text-center inline-flex items-center justify-center gap-2"><img width="48" height="48" src="https://img.icons8.com/fluency/48/facebook-new.png" alt="facebook-new" className="h-4 w-auto" /> Facebook</a>
            <a href="https://x.com/" className="rounded-2xl border border-white/10 px-3 py-2 text-center inline-flex items-center justify-center gap-2"><img width="48" height="48" src="https://img.icons8.com/color/48/twitterx--v1.png" alt="twitterx--v1" className="h-4 w-auto" /> X</a>
            <a href="https://www.threads.net/" className="rounded-2xl border border-white/10 px-3 py-2 text-center inline-flex items-center justify-center gap-2"><img width="50" height="50" src="https://img.icons8.com/ios-filled/50/threads.png" alt="threads" className="h-4 w-auto" /> Threads</a>
            <a href="mailto:contact@bypsolutionsbpo.com" className="rounded-2xl border border-white/10 px-3 py-2 text-center inline-flex items-center justify-center gap-2"><img width="94" height="94" src="https://img.icons8.com/3d-fluency/94/email.png" alt="email" className="h-4 w-auto" /> Contact</a>
          </div>
          <a href="https://caritasvenezuela.org/donaciones/" target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-[11px] font-semibold text-amber-400">
            <Heart size={14} /> {t.footer.donate}
          </a>
        </div>
      </div>
    </div>
  );
};

export default MobileLanding;
