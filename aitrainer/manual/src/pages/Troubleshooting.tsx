import { useState } from 'react';
import { AlertTriangle, Search, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { troubleshootItems } from '../data/troubleshooting';

export default function Troubleshooting() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'low' | 'medium' | 'high'>('all');

  const filtered = troubleshootItems.filter(item => {
    const matchesSearch = search === '' ||
      item.symptom.toLowerCase().includes(search.toLowerCase()) ||
      item.meaning.toLowerCase().includes(search.toLowerCase()) ||
      item.action.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === 'all' || item.severity === filter;
    return matchesSearch && matchesFilter;
  });

  const severityConfig = {
    low: { color: 'bg-blue-50 border-blue-200 text-blue-700', icon: Info, label: 'Normal', badge: 'bg-blue-100 text-blue-700' },
    medium: { color: 'bg-amber-50 border-amber-200 text-amber-700', icon: AlertCircle, label: 'Atención', badge: 'bg-amber-100 text-amber-700' },
    high: { color: 'bg-red-50 border-red-200 text-red-700', icon: AlertTriangle, label: 'Crítico', badge: 'bg-red-100 text-red-700' },
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 pb-24 lg:pb-12">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm text-amber-600 mb-2">
          <AlertTriangle className="w-4 h-4" />
          <span>Solución de Problemas</span>
        </div>
        <h1 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-3">
          Problemas y Soluciones
        </h1>
        <p className="text-gray-500 max-w-2xl">
          Mensajes reales del código de la app (v1.22.0) y fallas reportadas por usuarios, con su acción correcta.
        </p>
      </div>

      {/* Golden Rule */}
      <div className="bg-gradient-to-r from-amber-50 to-yellow-50 rounded-2xl p-5 mb-6 border border-amber-200">
        <h3 className="font-bold text-amber-800 mb-2 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5" />
          Regla de oro del troubleshooting
        </h3>
        <p className="text-sm text-amber-700">
          Ante cualquier falla, <strong>no borres nada</strong>. El material vive en el almacenamiento de la app.
          <strong> Reiniciar → Recuperar → Reconstruir</strong> es el orden de rescate, y la bitácora diaria es tu comprobante de horas.
        </p>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Buscar síntoma o solución..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          />
        </div>
        <div className="flex gap-2">
          {(['all', 'low', 'medium', 'high'] as const).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                filter === f
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {f === 'all' ? 'Todos' : f === 'low' ? '🔵 Normal' : f === 'medium' ? '🟡 Atención' : '🔴 Crítico'}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      <div className="space-y-3">
        {filtered.length === 0 && (
          <div className="text-center py-12">
            <div className="text-4xl mb-3">🔍</div>
            <p className="text-gray-500">No se encontraron resultados para "{search}"</p>
          </div>
        )}
        {filtered.map((item, i) => {
          const config = severityConfig[item.severity];
          const Icon = config.icon;
          return (
            <div
              key={i}
              className={`rounded-2xl border p-5 transition-all hover:shadow-md ${config.color}`}
            >
              <div className="flex items-start gap-3">
                <Icon className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <h3 className="font-semibold text-sm">{item.symptom}</h3>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${config.badge}`}>
                      {config.label}
                    </span>
                  </div>
                  <p className="text-sm opacity-80 mb-2">
                    <strong>Qué significa:</strong> {item.meaning}
                  </p>
                  <div className="flex items-start gap-2 bg-white/60 rounded-xl p-3">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                    <p className="text-sm font-medium">
                      <strong>Acción:</strong> {item.action}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Rescue Flow */}
      <div className="mt-8 bg-white rounded-2xl border border-blue-100/50 p-6">
        <h3 className="font-bold text-gray-900 mb-4">Flujo de Rescate de Subidas</h3>
        <div className="flex items-center justify-center gap-4 flex-wrap">
          {['1. Reiniciar', '2. Recuperar', '3. Reconstruir'].map((step, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className={`px-4 py-3 rounded-xl font-medium text-sm ${
                i === 0 ? 'bg-blue-100 text-blue-700' :
                i === 1 ? 'bg-amber-100 text-amber-700' :
                'bg-red-100 text-red-700'
              }`}>
                {step}
              </div>
              {i < 2 && <span className="text-gray-300 text-lg">→</span>}
            </div>
          ))}
        </div>
        <p className="text-center text-sm text-gray-500 mt-4">
          Si Reconstruir no funciona, <strong>no borres la app</strong>. Escala a tu organización con tu bitácora.
        </p>
      </div>
    </div>
  );
}
