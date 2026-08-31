import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft, Shield, CheckCircle2, XCircle, Clock, Lightbulb,
  AlertTriangle, ChevronRight
} from 'lucide-react';
import { sectors } from '../data/sectors';

export default function SectorDetail() {
  const { id } = useParams();
  const sector = sectors.find(s => s.id === id);

  if (!sector) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Sector no encontrado</h2>
        <Link to="/empresas" className="text-blue-600 hover:underline">← Volver a Empresas</Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 pb-24 lg:pb-12">
      {/* Back */}
      <Link to="/empresas" className="inline-flex items-center gap-2 text-sm text-blue-600 hover:text-blue-700 mb-6">
        <ArrowLeft className="w-4 h-4" />
        Volver a Protocolos
      </Link>

      {/* Hero */}
      <div className="relative rounded-2xl overflow-hidden mb-8">
        <img
          src={sector.image}
          alt={sector.name}
          className="w-full h-48 lg:h-64 object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
        <div className="absolute bottom-4 left-4 right-4">
          <div className="text-3xl mb-1">{sector.emoji}</div>
          <h1 className="text-3xl font-bold text-white mb-1">{sector.name}</h1>
          <p className="text-sm text-white/80">{sector.description}</p>
          <div className="flex items-center gap-2 mt-2">
            <span className="text-xs bg-white/20 backdrop-blur-sm text-white px-2 py-0.5 rounded-full">PMI</span>
            <span className="text-xs bg-white/20 backdrop-blur-sm text-white px-2 py-0.5 rounded-full">ISO 45001</span>
          </div>
        </div>
      </div>

      {/* Activities */}
      <div className="bg-white rounded-2xl border border-blue-100/50 p-6 mb-4">
        <h2 className="font-bold text-gray-900 text-lg mb-4 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          Actividades Permitidas
        </h2>
        <div className="grid sm:grid-cols-2 gap-2">
          {sector.activities.map((activity, i) => (
            <div key={i} className="flex items-start gap-2 bg-emerald-50 rounded-xl px-3 py-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
              <span className="text-sm text-gray-700">{activity}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Prohibited */}
      <div className="bg-white rounded-2xl border border-red-100/50 p-6 mb-4">
        <h2 className="font-bold text-gray-900 text-lg mb-4 flex items-center gap-2">
          <XCircle className="w-5 h-5 text-red-500" />
          Prohibido Grabar
        </h2>
        <div className="space-y-2">
          {sector.prohibited.map((item, i) => (
            <div key={i} className="flex items-start gap-2 bg-red-50 rounded-xl px-3 py-2.5">
              <XCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
              <span className="text-sm text-gray-700">{item}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Shift Example */}
      <div className="bg-white rounded-2xl border border-blue-100/50 p-6 mb-4">
        <h2 className="font-bold text-gray-900 text-lg mb-4 flex items-center gap-2">
          <Clock className="w-5 h-5 text-blue-500" />
          {sector.shiftTitle ?? 'Turno Modelo (Ejemplo)'}
        </h2>
        <div className="space-y-2">
          {sector.shiftExample.map((item, i) => {
            const blockLower = item.block.toLowerCase();
            const isBreak = blockLower.includes('descanso') || blockLower.includes('sin cámara') || blockLower.includes('pausa');
            const isClose = blockLower.includes('cierre');
            return (
              <div
                key={i}
                className={`flex items-center gap-3 rounded-xl p-3 ${
                  isBreak ? 'bg-gray-50 border border-gray-100' :
                  isClose ? 'bg-blue-50 border border-blue-100' :
                  'bg-emerald-50 border border-emerald-100'
                }`}
              >
                <span className="text-xs font-mono font-bold text-gray-600 w-12">{item.time}</span>
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                  isBreak ? 'bg-gray-400' : isClose ? 'bg-blue-500' : 'bg-emerald-500'
                }`} />
                <span className="text-sm text-gray-800">{item.block}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* PMI */}
      <div className="bg-white rounded-2xl border border-blue-100/50 p-6 mb-4">
        <h2 className="font-bold text-gray-900 text-lg mb-4 flex items-center gap-2">
          <Shield className="w-5 h-5 text-blue-500" />
          PMI — Ciclo del Proyecto
        </h2>
        <div className="space-y-3">
          {sector.pmi.map((phase, i) => (
            <div key={i} className="flex gap-3">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-sm font-bold text-blue-600">
                  {i + 1}
                </div>
              </div>
              <div className="flex-1 bg-blue-50 rounded-xl p-3">
                <h4 className="font-semibold text-blue-800 text-sm mb-1">{phase.phase}</h4>
                <p className="text-sm text-blue-700">{phase.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ISO 45001 */}
      <div className="bg-white rounded-2xl border border-emerald-100/50 p-6 mb-4">
        <h2 className="font-bold text-gray-900 text-lg mb-4 flex items-center gap-2">
          <Shield className="w-5 h-5 text-emerald-500" />
          ISO 45001 — Seguridad y Salud
        </h2>
        <div className="space-y-3">
          {sector.iso.map((item, i) => (
            <div key={i} className="bg-emerald-50 rounded-xl p-4">
              <h4 className="font-semibold text-emerald-800 text-sm mb-1 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                {item.item}
              </h4>
              <p className="text-sm text-emerald-700">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Tips */}
      <div className="bg-white rounded-2xl border border-amber-100/50 p-6 mb-4">
        <h2 className="font-bold text-gray-900 text-lg mb-4 flex items-center gap-2">
          <Lightbulb className="w-5 h-5 text-amber-500" />
          Recomendaciones Específicas
        </h2>
        <div className="space-y-2">
          {sector.tips.map((tip, i) => (
            <div key={i} className="flex items-start gap-2 bg-amber-50 rounded-xl px-3 py-2.5">
              <ChevronRight className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
              <span className="text-sm text-gray-700">{tip}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between mt-8">
        <Link to="/empresas" className="text-sm text-blue-600 hover:underline flex items-center gap-1">
          <ArrowLeft className="w-4 h-4" />
          Todos los sectores
        </Link>
        <Link to="/checklist" className="text-sm text-blue-600 hover:underline flex items-center gap-1">
          Ir a la Lista de Verificación
          <ChevronRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
