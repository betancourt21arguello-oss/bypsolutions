import { useState, useMemo } from 'react';
import { Calculator as CalcIcon, Clock, Target, TrendingUp, Zap } from 'lucide-react';

export default function Calculator() {
  const [hoursPerDay, setHoursPerDay] = useState(8);
  const [daysPerWeek, setDaysPerWeek] = useState(5);
  const [clipMinutes, setClipMinutes] = useState(25);
  const [acceptRate, setAcceptRate] = useState(85);

  const calc = useMemo(() => {
    const grossMinutesDay = hoursPerDay * 60;
    const grossMinutesWeek = grossMinutesDay * daysPerWeek;
    const grossMinutesMonth = grossMinutesWeek * 4;
    const netMinutesDay = Math.round(grossMinutesDay * (acceptRate / 100));
    const netMinutesMonth = Math.round(grossMinutesMonth * (acceptRate / 100));
    const clipsPerDay = Math.ceil(grossMinutesDay / clipMinutes);
    const breaksNeeded = Math.floor(clipsPerDay / 2);
    const totalHoursOnSite = hoursPerDay + (breaksNeeded * 15 / 60) + 0.33; // +20 min prep/close
    const netHoursMonth = netMinutesMonth / 60;
    const hitsGoal = netHoursMonth >= 160;

    return {
      grossMinutesDay,
      grossMinutesWeek,
      grossMinutesMonth,
      netMinutesDay,
      netMinutesMonth,
      netHoursMonth: netHoursMonth.toFixed(1),
      clipsPerDay,
      breaksNeeded,
      totalHoursOnSite: totalHoursOnSite.toFixed(1),
      hitsGoal,
    };
  }, [hoursPerDay, daysPerWeek, clipMinutes, acceptRate]);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 pb-24 lg:pb-12">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm text-pink-600 mb-2">
          <CalcIcon className="w-4 h-4" />
          <span>Calculadora</span>
        </div>
        <h1 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-3">
          Calculadora de Horas
        </h1>
        <p className="text-gray-500">
          Planifica tu turno ideal y calcula si llegas a la meta de 160 horas mensuales.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Inputs */}
        <div className="bg-white rounded-2xl border border-blue-100/50 p-6">
          <h3 className="font-bold text-gray-900 mb-6">Configura tu turno</h3>
          
          <div className="space-y-6">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-gray-700">Horas de grabación por día</label>
                <span className="text-lg font-bold text-blue-600">{hoursPerDay}h</span>
              </div>
              <input
                type="range"
                min={2}
                max={12}
                step={0.5}
                value={hoursPerDay}
                onChange={e => setHoursPerDay(Number(e.target.value))}
                className="w-full h-2 bg-blue-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
              <div className="flex justify-between text-xs text-gray-400 mt-1">
                <span>2h</span><span>6h</span><span>12h</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-gray-700">Días por semana</label>
                <span className="text-lg font-bold text-blue-600">{daysPerWeek}</span>
              </div>
              <div className="flex gap-2">
                {[4, 5, 6, 7].map(d => (
                  <button
                    key={d}
                    onClick={() => setDaysPerWeek(d)}
                    className={`flex-1 py-3 rounded-xl text-sm font-medium transition-all ${
                      daysPerWeek === d
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {d} días
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-gray-700">Minutos por clip</label>
                <span className="text-lg font-bold text-blue-600">{clipMinutes} min</span>
              </div>
              <input
                type="range"
                min={5}
                max={30}
                step={5}
                value={clipMinutes}
                onChange={e => setClipMinutes(Number(e.target.value))}
                className="w-full h-2 bg-blue-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
              <div className="flex justify-between text-xs text-gray-400 mt-1">
                <span>5 min</span><span>15 min</span><span>30 min</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-gray-700">Tasa de aceptación estimada</label>
                <span className="text-lg font-bold text-blue-600">{acceptRate}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                step={5}
                value={acceptRate}
                onChange={e => setAcceptRate(Number(e.target.value))}
                className="w-full h-2 bg-blue-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
              <div className="flex justify-between text-xs text-gray-400 mt-1">
                <span>50%</span><span>75%</span><span>100%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Results */}
        <div className="space-y-4">
          {/* Main Result */}
          <div className={`rounded-2xl p-6 border-2 text-center ${
            calc.hitsGoal
              ? 'bg-emerald-50 border-emerald-300'
              : 'bg-red-50 border-red-300'
          }`}>
            <div className="text-5xl mb-2">{calc.hitsGoal ? '🎯' : '⚠️'}</div>
            <div className={`text-4xl font-bold mb-1 ${calc.hitsGoal ? 'text-emerald-600' : 'text-red-600'}`}>
              {calc.netHoursMonth}h
            </div>
            <p className={`text-sm font-medium ${calc.hitsGoal ? 'text-emerald-700' : 'text-red-700'}`}>
              horas aceptadas estimadas por mes
            </p>
            <p className={`text-xs mt-2 ${calc.hitsGoal ? 'text-emerald-600' : 'text-red-600'}`}>
              {calc.hitsGoal
                ? '✅ ¡Superas la meta de 160h!'
                : `❌ Faltan ${(160 - Number(calc.netHoursMonth)).toFixed(1)}h para la meta`
              }
            </p>
          </div>

          {/* Metrics */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { icon: Clock, label: 'Min brutos/día', value: `${calc.grossMinutesDay}`, color: 'text-blue-600 bg-blue-50' },
              { icon: Target, label: 'Min netos/día', value: `${calc.netMinutesDay}`, color: 'text-emerald-600 bg-emerald-50' },
              { icon: Zap, label: 'Clips por día', value: `${calc.clipsPerDay}`, color: 'text-purple-600 bg-purple-50' },
              { icon: TrendingUp, label: 'Tiempo en sitio', value: `${calc.totalHoursOnSite}h`, color: 'text-amber-600 bg-amber-50' },
            ].map((m, i) => {
              const Icon = m.icon;
              return (
                <div key={i} className="bg-white rounded-xl border border-gray-100 p-4">
                  <Icon className={`w-5 h-5 ${m.color.split(' ')[0]} mb-2`} />
                  <div className="text-2xl font-bold text-gray-900">{m.value}</div>
                  <div className="text-xs text-gray-500">{m.label}</div>
                </div>
              );
            })}
          </div>

          {/* Breakdown */}
          <div className="bg-white rounded-2xl border border-blue-100/50 p-4">
            <h4 className="font-semibold text-gray-900 text-sm mb-3">Desglose semanal</h4>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Minutos brutos/semana</span>
                <span className="font-mono font-bold text-gray-900">{calc.grossMinutesWeek} min</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Minutos brutos/mes (×4)</span>
                <span className="font-mono font-bold text-gray-900">{calc.grossMinutesMonth} min</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Con tasa de aceptación ({acceptRate}%)</span>
                <span className="font-mono font-bold text-emerald-600">{calc.netMinutesMonth} min</span>
              </div>
              <div className="flex justify-between text-sm border-t border-gray-100 pt-2">
                <span className="text-gray-500">Descansos sugeridos/día</span>
                <span className="font-mono font-bold text-gray-900">{calc.breaksNeeded} × 15 min</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
