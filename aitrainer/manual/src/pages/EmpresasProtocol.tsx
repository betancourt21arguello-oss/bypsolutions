import { Link } from 'react-router-dom';
import { Building2, Shield, ArrowRight, ChevronRight, Clock, Target, CheckCircle2, Users } from 'lucide-react';
import { sectors } from '../data/sectors';

export default function EmpresasProtocol() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-8 pb-24 lg:pb-12">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm text-purple-600 mb-2">
          <Building2 className="w-4 h-4" />
          <span>Protocolo Empresas · B2B</span>
        </div>
        <h1 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-3">
          Protocolos por Sector
        </h1>
        <p className="text-gray-500 max-w-2xl">
          Cada protocolo sigue los 5 grupos de procesos del <strong>PMI</strong> y el ciclo de la 
          <strong> ISO 45001</strong> de seguridad y salud ocupacional.
        </p>
      </div>

      {/* Framework Banner */}
      <div className="grid md:grid-cols-2 gap-4 mb-8">
        <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl p-6 border border-blue-100/50">
          <Shield className="w-8 h-8 text-blue-600 mb-3" />
          <h3 className="font-bold text-gray-900 mb-2">PMI — Project Management</h3>
          <div className="space-y-2">
            {['Inicio', 'Planificación', 'Ejecución', 'Monitoreo y Control', 'Cierre'].map((phase, i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center text-xs font-bold text-blue-600">
                  {i + 1}
                </div>
                <span className="text-sm text-gray-700">{phase}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-gradient-to-br from-emerald-50 to-teal-50 rounded-2xl p-6 border border-emerald-100/50">
          <Shield className="w-8 h-8 text-emerald-600 mb-3" />
          <h3 className="font-bold text-gray-900 mb-2">ISO 45001 — SST</h3>
          <div className="space-y-2">
            {[
              'Identificación de peligros',
              'Evaluación de riesgos',
              'Controles jerárquicos',
              'Participación de trabajadores',
              'Mejora continua',
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span className="text-sm text-gray-700">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* General B2B Protocol */}
      <div className="bg-white rounded-2xl border border-blue-100/50 p-6 mb-8">
        <h3 className="font-bold text-gray-900 text-lg mb-4 flex items-center gap-2">
          <Users className="w-5 h-5 text-blue-600" />
          Protocolo General para Todas las Empresas
        </h3>
        
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <div className="space-y-3">
            <h4 className="font-semibold text-gray-800 text-sm flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-500" />
              Cómo grabar sin interrumpir el trabajo
            </h4>
            <div className="space-y-2 text-sm text-gray-600">
              <p>• El mount hace el trabajo: <strong>colócate y olvídate</strong>. Manos libres, cero cambio de método.</p>
              <p>• El único hábito nuevo es un <strong>check de 30 seg cada 30 min</strong> y el cierre por Wi-Fi.</p>
              <p>• Graba lo que <strong>ya haces normalmente</strong>. No actúes, no cambies tu rutina.</p>
              <p>• Los descansos <strong>nunca</strong> se graban — son tu tiempo.</p>
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="font-semibold text-gray-800 text-sm flex items-center gap-2">
              <Target className="w-4 h-4 text-emerald-500" />
              Cómo maximizar horas aprobadas
            </h4>
            <div className="space-y-2 text-sm text-gray-600">
              <p>• <strong>Luz primero:</strong> prueba la vista previa de video antes de cada bloque.</p>
              <p>• <strong>Respeta los rangos:</strong> ni bajo el mínimo ni sobre el máximo de cada ficha.</p>
              <p>• <strong>Alarma c/30 min:</strong> evita la falla silenciosa que cuesta horas.</p>
              <p>• <strong>Bitácora diaria:</strong> tu comprobante para reclamar horas perdidas.</p>
              <p>• <strong>Pendiente = 0 al cierre:</strong> si no subiste, no cuenta.</p>
            </div>
          </div>
        </div>

        <div className="bg-amber-50 rounded-xl p-4">
          <h4 className="font-semibold text-amber-800 text-sm mb-2">⚠️ Regla ética del programa</h4>
          <p className="text-sm text-amber-700">
            No prometas montos de pago a los trabajadores. El pago lo define la organización empleadora.
            Tú llevas la operación y el cumplimiento. Transparencia primero.
          </p>
        </div>
      </div>

      {/* Sector Cards */}
      <h3 className="font-bold text-gray-900 text-xl mb-4">Protocolos Específicos por Sector</h3>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {sectors.map((sector) => (
          <Link
            key={sector.id}
            to={`/sector/${sector.id}`}
            className="group bg-white rounded-2xl border border-blue-100/30 overflow-hidden hover:shadow-xl transition-all hover:-translate-y-1"
          >
            <div className="h-36 overflow-hidden relative">
              <img
                src={sector.image}
                alt={sector.name}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
              <div className="absolute bottom-3 left-3 right-3">
                <div className="text-2xl mb-1">{sector.emoji}</div>
                <h3 className="font-bold text-white text-lg">{sector.name}</h3>
              </div>
            </div>
            <div className="p-4">
              <p className="text-sm text-gray-500 line-clamp-2 mb-3">{sector.description}</p>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-medium">PMI</span>
                  <span className="text-[10px] bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded-full font-medium">ISO 45001</span>
                </div>
                <div className="flex items-center gap-1 text-blue-600 text-sm font-medium">
                  Ver <ChevronRight className="w-4 h-4" />
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Additional common sectors info */}
      <div className="mt-8 bg-white rounded-2xl border border-blue-100/50 p-6">
        <h3 className="font-bold text-gray-900 text-lg mb-4">Categorías de Tareas Disponibles</h3>
        <p className="text-sm text-gray-600 mb-4">
          Estas son las 10 categorías principales de actividades que la plataforma acepta, aplicables a múltiples sectores:
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { num: 1, name: 'Agricultura, paisajismo y jardinería', count: 10 },
            { num: 2, name: 'Hotelería y housekeeping', count: 10 },
            { num: 3, name: 'Servicio automotriz', count: 10 },
            { num: 4, name: 'Cocina y servicio de alimentos', count: 10 },
            { num: 5, name: 'Servicios de campo', count: 10 },
            { num: 6, name: 'Limpieza comercial y janitorial', count: 10 },
            { num: 7, name: 'Retail, inventario y bodega', count: 10 },
            { num: 8, name: 'Construcción y oficios', count: 10 },
            { num: 9, name: 'Almacén y logística', count: 10 },
            { num: 10, name: 'Fabricación y ensamblaje', count: 10 },
          ].map((cat) => (
            <div key={cat.num} className="flex items-center gap-3 bg-gray-50 rounded-xl p-3 hover:bg-blue-50 transition-colors">
              <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-sm font-bold text-blue-600">
                {cat.num}
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-800">{cat.name}</p>
                <p className="text-xs text-gray-400">{cat.count} tareas</p>
              </div>
              <ArrowRight className="w-4 h-4 text-gray-300" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
