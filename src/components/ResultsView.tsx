import { useEffect, useState } from 'react';
import { fetchMatchingCandidates } from '@/utils/supabase';
import { ScoreResult } from '@/utils/scoring';

interface ResultsViewProps {
  lang: string;
  t: (key: string) => string | string[];
  result: ScoreResult;
  leadData: { name: string; email: string; industry: string; teamSize: string } | null;
  q7Index: number;
  onRestart: () => void;
  onForm?: () => void;
}

interface Candidate {
  id: string;
  full_name: string;
  role_type: string;
  photo_url?: string;
  availability_status?: string;
  [key: string]: unknown;
}

export function ResultsView({ lang, t, result, leadData, q7Index, onRestart, onForm }: ResultsViewProps) {
  const [candidates, setCandidates] = useState<Candidate[]>([]);

  useEffect(() => {
    fetchMatchingCandidates(q7Index).then((c) => setCandidates(c as Candidate[]));
  }, [q7Index]);

  const { score, status, monthlyHours, costSelf, estimatedSavings, recommendedRole, recommendedRate, recommendedTasks, personalizedAnalysis } = result;
  const circumference = 2 * Math.PI * 45;
  const dashoffset = circumference - (score / 100) * circumference;
  const statusColors = { healthy: 'text-emerald-500', opportunity: 'text-amber-500', bottleneck: 'text-red-500' };
  const statusBgs = { healthy: 'bg-emerald-50 border-emerald-200', opportunity: 'bg-amber-50 border-amber-200', bottleneck: 'bg-red-50 border-red-200' };
  const confetti = Array.from({ length: 20 }).map((_, i) => ({
    left: `${Math.random() * 100}%`,
    delay: `${Math.random() * 3}s`,
    dur: `${2 + Math.random() * 3}s`,
    color: ['#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b'][i % 5],
  }));

  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-pastel-blue-50 to-pastel-purple-50 pt-24 pb-16 relative">
      {score >= 50 &&
        confetti.map((c, i) => (
          <div
            key={i}
            className="confetti-piece"
            style={{ left: c.left, animationDelay: c.delay, animationDuration: c.dur, background: c.color }}
          />
        ))}
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <button onClick={onRestart} className="text-sm text-slate-400 hover:text-slate-700 mb-8 font-medium">{String(t('res.repeatDiag'))}</button>
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-full px-4 py-1.5 mb-4">
            <span className="text-emerald-600 text-xs font-bold">✓</span>
            <span className="text-xs font-bold text-emerald-700">{String(t('res.ready'))}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mb-2">{String(t('res.title'))}</h1>
          <p className="text-sm text-slate-500 max-w-lg mx-auto">{String(t('res.sub'))}</p>
        </div>

        {/* Score Ring */}
        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm mb-6">
          <div className="flex items-center gap-8">
            <div className="relative w-28 h-28 flex-shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="45" fill="none" stroke="#e2e8f0" strokeWidth="8" />
                <circle
                  cx="50"
                  cy="50"
                  r="45"
                  fill="none"
                  stroke={status === 'healthy' ? '#10b981' : status === 'opportunity' ? '#f59e0b' : '#ef4444'}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashoffset}
                  style={{ transition: 'stroke-dashoffset 1.2s ease' }}
                  className="score-ring"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-2xl font-extrabold text-slate-900">{score}</span>
              </div>
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-400 mb-1">{String(t('res.score'))}</div>
              <div className={`text-lg font-bold ${statusColors[status]}`}>{String(t('status.' + status))}</div>
            </div>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="bg-white rounded-xl p-4 border border-slate-100 text-center shadow-sm">
            <div className="text-lg font-extrabold text-slate-900">{monthlyHours}h</div>
            <div className="text-[10px] text-slate-400 font-medium">{String(t('res.monthlyHrs'))}</div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-100 text-center shadow-sm">
            <div className="text-lg font-extrabold text-slate-900">${costSelf.toLocaleString()}</div>
            <div className="text-[10px] text-slate-400 font-medium">{String(t('res.costSelf'))}</div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-emerald-200 text-center shadow-sm bg-emerald-50/50">
            <div className="text-lg font-extrabold text-emerald-600">${estimatedSavings.toLocaleString()}</div>
            <div className="text-[10px] text-emerald-500 font-medium">{String(t('res.savings'))}</div>
          </div>
        </div>

        {/* Analysis */}
        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm mb-6">
          <h3 className="font-bold text-slate-800 mb-3">{String(t('res.analysis'))}</h3>
          <p className="text-sm text-slate-600 leading-relaxed mb-4">{String(personalizedAnalysis[lang as 'en' | 'es'] ?? personalizedAnalysis.en)}</p>
          <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
            <div className="text-xs font-bold text-slate-500 mb-2">{String(t('res.recommended'))}</div>
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">{String(recommendedRole[lang as 'en' | 'es'] ?? recommendedRole.en)}</span>
              <span className="text-sm font-bold text-indigo-600">{recommendedRate}</span>
            </div>
          </div>
        </div>

        {/* Tasks */}
        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm mb-6">
          <h3 className="font-bold text-slate-800 mb-3">{String(t('res.tasks'))}</h3>
          <div className="space-y-2">
            {recommendedTasks.map((task, i) => (
              <div key={i} className="flex items-start gap-2 text-sm text-slate-600 p-2 rounded-lg hover:bg-slate-50 transition">
                <span>{String(task[lang as 'en' | 'es'] ?? task.en)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Candidates */}
        {candidates.length > 0 ? (
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm mb-6">
            <h3 className="font-bold text-slate-800 mb-4">⭐ {lang === 'es' ? 'Perfiles disponibles para ti' : 'Available Profiles For You'}</h3>
            <div className="space-y-3">
              {candidates.map((c, i) => (
                <div key={i} className="flex items-center gap-4 p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <img
                    src={c.photo_url || `https://api.dicebear.com/7.x/initials/svg?seed=${c.full_name}`}
                    alt={c.full_name}
                    className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-sm"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-800 text-sm">{c.full_name}</div>
                    <div className="text-xs text-slate-400 truncate">{c.role_type}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 bg-emerald-400 rounded-full" />
                    <span className="text-xs font-semibold text-emerald-600">{String(t('res.ready'))}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm mb-6 text-center">
            <div className="text-3xl mb-3">🎯</div>
            <h3 className="font-bold text-slate-800 mb-1">{String(t('res.noCandidate'))}</h3>
            <p className="text-sm text-slate-400 mb-4">{String(t('res.noCandidateSub'))}</p>
            <a href="/talent.html" className="inline-flex items-center gap-2 bg-slate-900 text-white font-semibold text-sm px-6 py-2.5 rounded-xl hover:bg-slate-800 transition">
              {String(t('res.viewTalent'))}
            </a>
          </div>
        )}

        {/* CTA */}
        <div className="bg-gradient-to-r from-blue-500 to-indigo-500 rounded-2xl p-8 text-center text-white">
          <h3 className="text-xl font-extrabold mb-2">{String(t('res.ctaTitle'))}</h3>
          <p className="text-sm text-white/80 mb-6 max-w-md mx-auto">{String(t('res.ctaSub'))}</p>
           <button onClick={onForm || (() => window.location.href = '/form.html')} className="inline-flex items-center gap-2 bg-white text-slate-900 font-bold px-8 py-3.5 rounded-xl hover:bg-slate-100 transition-all active:scale-[0.97]">
            {String(t('res.ctaBtn'))}
          </button>
          <div className="flex items-center justify-center gap-6 mt-4">
            <span className="text-[10px] text-white/60">✓ {lang === 'es' ? 'Sin compromiso' : 'No commitment'}</span>
            <span className="text-[10px] text-white/60">✓ {lang === 'es' ? 'Confidencial' : 'Confidential'}</span>
            <span className="text-[10px] text-white/60">✓ 100% {lang === 'es' ? 'Gratuito' : 'Free'}</span>
          </div>
        </div>

        <div className="text-center mt-8">
          <button onClick={onRestart} className="text-sm text-slate-400 hover:text-slate-700 font-medium transition">
            {String(t('res.restart'))}
          </button>
        </div>
      </div>
    </div>
  );
}