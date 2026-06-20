import { QUIZ_KEYS, industries, teamSizes } from '@/data/constants';

interface QuizStepViewProps {
  lang: string;
  t: (key: string) => string | string[];
  step: number;
  answers: Record<string, number>;
  onSelect: (idx: number) => void;
  onBack: () => void;
}

export function QuizStepView({ lang, t, step, answers, onSelect, onBack }: QuizStepViewProps) {
  const icons = ['📧', '⚡', '🔧', '📱', '🤖', '📋', '🎯', '🤝', '🚀'];
  const key = QUIZ_KEYS[step];
  const opts = t(key + '.o');
  const optArr = Array.isArray(opts) ? opts : [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-pastel-blue-50 to-pastel-purple-50 flex flex-col">
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="max-w-lg w-full step-pulse">
          <div className="flex items-center justify-between mb-6">
            <button onClick={onBack} className="text-sm text-slate-400 hover:text-slate-700 font-medium transition">{String(t('qs.prev'))}</button>
            <span className="text-xs text-slate-400 font-medium">{String(t('qs.qOf'))} {step + 1}/{QUIZ_KEYS.length}</span>
          </div>
          <div className="h-1.5 bg-slate-200/60 rounded-full mb-8 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full transition-all duration-500"
              style={{ width: `${((step + 1) / QUIZ_KEYS.length) * 100}%` }}
            />
          </div>
          <div className="text-center mb-2"><span className="text-4xl">{icons[step]}</span></div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 text-center mb-2 leading-tight">{String(t(key + '.q'))}</h2>
          <p className="text-sm text-slate-400 text-center mb-8">{String(t(key + '.h'))}</p>
          <div className="space-y-3">
            {optArr.map((opt, i) => (
              <button
                key={i}
                onClick={() => onSelect(i)}
                className={`w-full text-left px-5 py-4 rounded-xl border text-sm font-medium transition-all active:scale-[0.98] ${
                  answers[key] === i
                    ? 'bg-gradient-to-r from-blue-50 to-indigo-50 border-indigo-300 text-slate-900 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${
                      answers[key] === i ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {String.fromCharCode(65 + i)}
                  </span>
                  {opt}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}