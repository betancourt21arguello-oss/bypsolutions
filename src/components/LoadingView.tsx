interface LoadingViewProps {
  lang: string;
  t: (key: string) => string | string[];
  loadingStep: number;
}

export function LoadingView({ lang, t, loadingStep }: LoadingViewProps) {
  const steps = [
    { key: 'loading.s1', threshold: 1 },
    { key: 'loading.s2', threshold: 2 },
    { key: 'loading.s3', threshold: 3 },
    { key: 'loading.s4', threshold: 4 },
    { key: 'loading.s5', threshold: 5 },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-pastel-blue-50 to-pastel-purple-50 flex items-center justify-center px-4">
      <div className="text-center max-w-md w-full">
        <div className="text-5xl mb-6 animate-pulse">🔍</div>
        <h2 className="text-2xl font-extrabold text-slate-900 mb-2">{String(t('loading.title'))}</h2>
        <p className="text-sm text-slate-400 mb-8">{String(t('loading.sub'))}</p>
        <div className="space-y-3 text-left">
          {steps.map((s, i) => (
            <div
              key={i}
              className={`flex items-center gap-3 p-3 rounded-xl transition-all duration-500 ${
                loadingStep >= s.threshold ? 'bg-white shadow-sm border border-slate-100' : 'opacity-40'
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs transition-all duration-300 ${
                  loadingStep >= s.threshold ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-400'
                }`}
              >
                {loadingStep >= s.threshold ? '✓' : ''}
              </div>
              <span className={`text-sm font-medium transition-colors ${loadingStep >= s.threshold ? 'text-slate-700' : 'text-slate-400'}`}>
                {String(t(s.key))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}