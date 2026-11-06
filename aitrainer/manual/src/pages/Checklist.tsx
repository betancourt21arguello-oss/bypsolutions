import { useState } from 'react';
import { CheckSquare, RotateCcw, Star } from 'lucide-react';

interface CheckItem {
  id: string;
  text: string;
  category: 'before' | 'during' | 'after';
}

const checklistItems: CheckItem[] = [
  // Before
  { id: 'b1', text: 'Batería del teléfono ≥ 80% o power bank conectado', category: 'before' },
  { id: 'b2', text: 'Espacio libre ≥ 10 GB', category: 'before' },
  { id: 'b3', text: 'Pantalla sin auto-apagado (display always on)', category: 'before' },
  { id: 'b4', text: 'Lente de la cámara limpia', category: 'before' },
  { id: 'b5', text: 'Mount firme y nivelado (no boca abajo)', category: 'before' },
  { id: 'b6', text: 'Wi-Fi disponible para después (verificar red)', category: 'before' },
  { id: 'b7', text: 'Compañeros/familia avisados de la grabación', category: 'before' },
  { id: 'b8', text: 'Consentimiento de personas en el área', category: 'before' },
  { id: 'b9', text: 'Zonas prohibidas identificadas y señalizadas', category: 'before' },
  { id: 'b10', text: 'EPP adecuado para el sector (si aplica)', category: 'before' },
  { id: 'b11', text: 'Tarea elegida en la app y ficha leída', category: 'before' },
  { id: 'b12', text: 'Vista previa de video verificada (luz y encuadre correctos)', category: 'before' },
  // During
  { id: 'd1', text: 'Alarma de 30 minutos activada', category: 'during' },
  { id: 'd2', text: 'Check de indicador de grabación c/30 min', category: 'during' },
  { id: 'd3', text: 'Descanso sin cámara (cada 2 clips)', category: 'during' },
  { id: 'd4', text: 'Hidratación adecuada', category: 'during' },
  { id: 'd5', text: 'No grabar personas sin consentimiento', category: 'during' },
  { id: 'd6', text: 'No grabar pantallas, documentos ni IDs', category: 'during' },
  { id: 'd7', text: 'Respetar rango mínimo/máximo de cada tarea', category: 'during' },
  { id: 'd8', text: 'Detener clip desde la app (no botón físico)', category: 'during' },
  // After
  { id: 'a1', text: 'Conectar a Wi-Fi', category: 'after' },
  { id: 'a2', text: 'Abrir Historial de Sesiones y verificar subida', category: 'after' },
  { id: 'a3', text: 'Esperar hasta "Sincronizado ✓" en todos los clips', category: 'after' },
  { id: 'a4', text: 'Pendiente = 0 verificado', category: 'after' },
  { id: 'a5', text: 'Bitácora actualizada (fecha, tareas, minutos, incidencias)', category: 'after' },
  { id: 'a6', text: 'Mount guardado de forma segura', category: 'after' },
  { id: 'a7', text: 'Planificar tareas para mañana', category: 'after' },
];

const categoryConfig = {
  before: { label: '☀️ Antes del Turno', color: 'border-blue-200 bg-blue-50', checkColor: 'accent-blue-600' },
  during: { label: '🎥 Durante el Turno', color: 'border-emerald-200 bg-emerald-50', checkColor: 'accent-emerald-600' },
  after: { label: '🌙 Después del Turno', color: 'border-purple-200 bg-purple-50', checkColor: 'accent-purple-600' },
};

export default function Checklist() {
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const toggle = (id: string) => {
    setChecked(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const resetAll = () => setChecked({});

  const totalItems = checklistItems.length;
  const completedItems = Object.values(checked).filter(Boolean).length;
  const progress = Math.round((completedItems / totalItems) * 100);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 pb-24 lg:pb-12">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm text-teal-600 mb-2">
          <CheckSquare className="w-4 h-4" />
          <span>Lista de Verificación Diaria</span>
        </div>
        <h1 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-3">
          Lista de Verificación del Turno
        </h1>
        <p className="text-gray-500">
          Lista interactiva para no olvidar nada. Marca cada item antes, durante y después de grabar.
        </p>
      </div>

      {/* Progress */}
      <div className="bg-white rounded-2xl border border-blue-100/50 p-5 mb-6">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className={`text-3xl ${progress === 100 ? '' : ''}`}>
              {progress === 100 ? '🎉' : progress >= 50 ? '💪' : '📋'}
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">{completedItems}/{totalItems}</div>
              <div className="text-xs text-gray-500">items completados</div>
            </div>
          </div>
          <button
            onClick={resetAll}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors text-sm font-medium"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
        </div>
        <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500 ease-out bg-gradient-to-r from-blue-400 to-blue-600"
            style={{ width: `${progress}%` }}
          />
        </div>
        {progress === 100 && (
          <div className="mt-3 bg-emerald-50 rounded-xl p-3 flex items-center gap-2">
            <Star className="w-5 h-5 text-emerald-500" />
            <span className="text-sm text-emerald-700 font-medium">
              ¡Turno completado perfectamente! Todo verificado. 🎯
            </span>
          </div>
        )}
      </div>

      {/* Checklist Sections */}
      <div className="space-y-4">
        {(['before', 'during', 'after'] as const).map(cat => {
          const config = categoryConfig[cat];
          const items = checklistItems.filter(i => i.category === cat);
          const catCompleted = items.filter(i => checked[i.id]).length;
          
          return (
            <div key={cat} className={`rounded-2xl border p-5 ${config.color}`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900">{config.label}</h3>
                <span className="text-xs font-medium text-gray-500 bg-white px-2 py-1 rounded-full">
                  {catCompleted}/{items.length}
                </span>
              </div>
              <div className="space-y-2">
                {items.map(item => (
                  <label
                    key={item.id}
                    className={`flex items-center gap-3 bg-white rounded-xl p-3 cursor-pointer transition-all hover:shadow-sm ${
                      checked[item.id] ? 'opacity-60' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={!!checked[item.id]}
                      onChange={() => toggle(item.id)}
                      className={`w-5 h-5 rounded ${config.checkColor}`}
                    />
                    <span className={`text-sm flex-1 ${checked[item.id] ? 'line-through text-gray-400' : 'text-gray-700'}`}>
                      {item.text}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bitácora Template */}
      <div className="mt-6 bg-white rounded-2xl border border-blue-100/50 p-6">
        <h3 className="font-bold text-gray-900 mb-4">📝 Plantilla de Bitácora Diaria</h3>
        <div className="bg-gray-50 rounded-xl p-4 font-mono text-sm text-gray-600 space-y-1">
          <p>Fecha: ____/____/2026</p>
          <p>Hora inicio: ___:___ &nbsp; Hora fin: ___:___</p>
          <p>Clips grabados: ___</p>
          <p>Minutos brutos: ___</p>
          <p>Tareas realizadas: _________________</p>
          <p>Pendiente al cierre: ☐ 0 &nbsp; ☐ {'>'} 0 (detalle: ___)</p>
          <p>Incidencias: _________________</p>
          <p>Notas: _________________</p>
        </div>
        <p className="text-xs text-gray-400 mt-3">
          Esta bitácora es tu comprobante de horas trabajadas. Llénala TODOS los días.
        </p>
      </div>
    </div>
  );
}
