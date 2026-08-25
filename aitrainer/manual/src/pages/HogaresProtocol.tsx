import { useState } from 'react';
import {
  Home, Clock, Zap, AlertTriangle, Sun, Moon, Battery, Wifi,
  ChevronDown, CheckCircle2, Brain, Target, TrendingUp, Lightbulb,
  Coffee, BookOpen
} from 'lucide-react';
import { homeActivities } from '../data/sectors';

const dailySchedule = [
  { time: '06:30', block: 'Despertar, desayuno SIN cámara', type: 'break' },
  { time: '07:00', block: 'Preparación: batería, espacio, mount, lente', type: 'prep' },
  { time: '07:10', block: 'Bloque 1 — Limpieza matutina (barrer, trapear, polvo)', type: 'record', mins: 60 },
  { time: '08:10', block: 'Descanso sin cámara + agua', type: 'break' },
  { time: '08:25', block: 'Bloque 2 — Cocina (prep desayuno/almuerzo, lavar platos)', type: 'record', mins: 60 },
  { time: '09:25', block: 'Verificación rápida indicador + revisión de Historial de Sesiones', type: 'prep' },
  { time: '09:30', block: 'Bloque 3 — Lavandería (lavar, tender, doblar)', type: 'record', mins: 60 },
  { time: '10:30', block: 'Descanso largo SIN cámara — comida/snack', type: 'break' },
  { time: '10:50', block: 'Bloque 4 — Orden y organización (clóset, cajones, garaje)', type: 'record', mins: 60 },
  { time: '11:50', block: 'Descanso + hidratación', type: 'break' },
  { time: '12:05', block: 'Bloque 5 — Exterior/jardín (regar, barrer patio)', type: 'record', mins: 50 },
  { time: '12:55', block: 'Almuerzo SIN cámara', type: 'break' },
  { time: '13:40', block: 'Bloque 6 — Cocina post-almuerzo (lavar, limpiar cocina)', type: 'record', mins: 50 },
  { time: '14:30', block: 'Descanso', type: 'break' },
  { time: '14:45', block: 'Bloque 7 — Mantenimiento / Bricolaje (reparaciones, pintura)', type: 'record', mins: 50 },
  { time: '15:35', block: 'Bloque 8 — Tareas finales (planchar, mascotas)', type: 'record', mins: 50 },
  { time: '16:25', block: 'Cierre: Wi-Fi → Historial de Sesiones → Sincronizado ✓ → Bitácora', type: 'prep' },
];

const motivationTips = [
  { emoji: '🎵', title: 'Música o podcasts', desc: 'Escucha algo mientras grabas. El audio de ambiente no afecta la calidad del video aceptado.' },
  { emoji: '📊', title: 'Tracker visual', desc: 'Pega un calendario en la nevera y marca cada día completado. La cadena de días motiva a no romperla.' },
  { emoji: '🏆', title: 'Metas semanales', desc: 'No pienses en 160h/mes. Piensa en 40h/semana. Divide el elefante.' },
  { emoji: '💰', title: 'Visualiza el ingreso', desc: 'Calcula cuánto generas por hora y ponlo visible. Cada clip es dinero real.' },
  { emoji: '🤝', title: 'Buddy system', desc: 'Si otro familiar también graba, compartan metas y celebren logros juntos.' },
  { emoji: '🔄', title: 'Varía las tareas', desc: 'Alternar entre categorías evita monotonía. La app tiene 8+ categorías disponibles.' },
];

const noTasksSolutions = [
  { problem: 'No aparece "doblar ropa" hoy', solutions: ['Busca tareas similares: "organizar clóset", "guardar ropa", "planchar"', 'Usa los chips de categoría: Orden, Lavandería, Tareas Varias', 'Recuerda: las tareas rotan — lo que no aparece hoy, aparecerá mañana'] },
  { problem: 'No aparece "cocinar" hoy', solutions: ['Alternativas: "lavar platos", "limpiar cocina", "organizar alacena"', 'Ve a Tareas Varias — suelen tener tareas genéricas que aplican', 'Prepara ingredientes (mise en place) si hay tarea de preparación disponible'] },
  { problem: 'Se agotaron TODAS las tareas típicas', solutions: ['Explora CADA categoría y subcategoría con "ver más"', 'Bricolaje y General suelen tener tareas siempre disponibles', 'Limpieza profunda: baños, ventanas, electrodomésticos', 'Mantenimiento: reparaciones menores, pintura, organización de garaje', 'Mascotas: alimentar, limpiar, bañar — si tienes mascotas'] },
  { problem: '"No hay tareas disponibles en este momento"', solutions: ['Espera 15-30 minutos y refresca', 'Las tareas se recargan periódicamente', 'NO grabes sin tarea asignada — el clip puede rechazarse', 'Usa el tiempo de espera para subir clips pendientes por Wi-Fi'] },
];

export default function HogaresProtocol() {
  const [openSection, setOpenSection] = useState<string | null>('schedule');
  const [openCategories, setOpenCategories] = useState<string[]>([]);

  const toggleCategory = (cat: string) => {
    setOpenCategories(prev =>
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    );
  };

  const Section = ({ id, title, icon: Icon, children }: { id: string; title: string; icon: React.ElementType; children: React.ReactNode }) => {
    const isOpen = openSection === id;
    return (
      <div className="bg-white rounded-2xl border border-blue-100/50 overflow-hidden">
        <button
          onClick={() => setOpenSection(isOpen ? null : id)}
          className="w-full flex items-center gap-3 p-5 lg:p-6 hover:bg-blue-50/50 transition-colors"
        >
          <Icon className="w-5 h-5 text-blue-500 flex-shrink-0" />
          <h2 className="text-lg font-bold text-gray-900 flex-1 text-left">{title}</h2>
          <ChevronDown className={`w-5 h-5 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>
        {isOpen && <div className="px-5 lg:px-6 pb-6 animate-fade-in">{children}</div>}
      </div>
    );
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 pb-24 lg:pb-12">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm text-emerald-600 mb-2">
          <Home className="w-4 h-4" />
          <span>Protocolo Hogares · B2C</span>
        </div>
        <h1 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-3">
          Protocolo para Hogares
        </h1>
        <p className="text-gray-500 max-w-2xl">
          Guía completa para personas individuales que graban desde casa.
          <strong> Meta: 8 horas diarias, 160 horas mensuales.</strong>
        </p>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
        {[
          { icon: Target, label: 'Meta diaria', value: '8 horas', color: 'text-blue-600 bg-blue-50' },
          { icon: TrendingUp, label: 'Meta mensual', value: '160 horas', color: 'text-emerald-600 bg-emerald-50' },
          { icon: Clock, label: 'Clips por día', value: '16-20', color: 'text-purple-600 bg-purple-50' },
          { icon: Zap, label: 'Min por clip', value: '25-30', color: 'text-amber-600 bg-amber-50' },
        ].map((s, i) => {
          const Icon = s.icon;
          return (
            <div key={i} className="bg-white rounded-xl p-4 border border-blue-100/30">
              <Icon className={`w-5 h-5 ${s.color.split(' ')[0]} mb-2`} />
              <div className="text-xl font-bold text-gray-900">{s.value}</div>
              <div className="text-xs text-gray-500">{s.label}</div>
            </div>
          );
        })}
      </div>

      <div className="space-y-4">
        {/* Daily Schedule */}
        <Section id="schedule" title="Turno Modelo de 8 Horas (06:30 – 16:30)" icon={Clock}>
          <div className="space-y-2">
            {dailySchedule.map((item, i) => (
              <div
                key={i}
                className={`flex items-center gap-3 rounded-xl p-3 ${
                  item.type === 'record' ? 'bg-emerald-50 border border-emerald-100' :
                  item.type === 'break' ? 'bg-gray-50 border border-gray-100' :
                  'bg-blue-50 border border-blue-100'
                }`}
              >
                <span className="text-xs font-mono font-bold text-gray-600 w-12">{item.time}</span>
                <div className={`w-2 h-2 rounded-full ${
                  item.type === 'record' ? 'bg-emerald-500' :
                  item.type === 'break' ? 'bg-gray-400' : 'bg-blue-500'
                }`} />
                <span className="text-sm text-gray-800 flex-1">{item.block}</span>
                {item.type === 'record' && 'mins' in item && (
                  <span className="text-xs font-semibold text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded-full">
                    {item.mins} min
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="mt-4 bg-blue-50 rounded-xl p-4">
            <p className="text-sm text-blue-700">
              <strong>Total:</strong> ~480 min (8h) de material en 8 bloques de grabación + descansos obligatorios.
              Ajusta horarios a tu rutina. Lo importante es completar los 8 bloques.
            </p>
          </div>
        </Section>

        {/* Available Activities */}
        <Section id="activities" title="Actividades Disponibles por Categoría" icon={BookOpen}>
          <p className="text-sm text-gray-600 mb-4">
            Estas son las categorías de tareas típicas en la app. Usa los chips de categoría para encontrar tareas disponibles.
          </p>
          <div className="space-y-2">
            {homeActivities.map((cat) => (
              <div key={cat.category} className="border border-gray-100 rounded-xl overflow-hidden">
                <button
                  onClick={() => toggleCategory(cat.category)}
                  className="w-full flex items-center justify-between p-3 hover:bg-gray-50 transition-colors"
                >
                  <span className="font-semibold text-gray-800 text-sm">{cat.category}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{cat.tasks.length} tareas</span>
                    <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${
                      openCategories.includes(cat.category) ? 'rotate-180' : ''
                    }`} />
                  </div>
                </button>
                {openCategories.includes(cat.category) && (
                  <div className="px-3 pb-3 grid grid-cols-2 gap-1 animate-fade-in">
                    {cat.tasks.map((task, i) => (
                      <div key={i} className="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-2 text-xs text-gray-700">
                        <CheckCircle2 className="w-3 h-3 text-emerald-500 flex-shrink-0" />
                        {task}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Section>

        {/* When tasks run out */}
        <Section id="notasks" title="¿Qué hacer cuando se agotan las tareas?" icon={AlertTriangle}>
          <div className="space-y-4">
            {noTasksSolutions.map((item, i) => (
              <div key={i} className="bg-amber-50 rounded-xl p-4">
                <h4 className="font-semibold text-amber-800 text-sm mb-3 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  {item.problem}
                </h4>
                <div className="space-y-2">
                  {item.solutions.map((sol, j) => (
                    <div key={j} className="flex items-start gap-2 text-sm text-amber-700">
                      <span className="text-amber-500 mt-0.5">→</span>
                      <span>{sol}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            <div className="bg-emerald-50 rounded-xl p-4">
              <h4 className="font-semibold text-emerald-800 text-sm mb-2">💡 Estrategia PRO: Banco de Tareas</h4>
              <p className="text-sm text-emerald-700">
                Cada noche, revisa las tareas disponibles para el día siguiente y planifica tu turno.
                Haz una lista de respaldo con 5 tareas alternativas. Si una no aparece, tienes plan B inmediato.
              </p>
            </div>
          </div>
        </Section>

        {/* Power/Internet outage */}
        <Section id="power" title="¿Qué hacer si se va la luz o el internet?" icon={Battery}>
          <div className="grid gap-4">
            <div className="bg-red-50 rounded-xl p-4">
              <h4 className="font-semibold text-red-800 text-sm mb-3 flex items-center gap-2">
                <Zap className="w-4 h-4" />
                Se fue la luz
              </h4>
              <div className="space-y-2 text-sm text-red-700">
                <p>1. <strong>No te preocupes por el clip actual</strong> — si el teléfono tiene batería, sigue grabando.</p>
                <p>2. <strong>Si la luz no regresa pronto:</strong> continúa grabando tareas que no requieran electricidad (barrer, organizar, doblar ropa).</p>
                <p>3. <strong>Batería del teléfono:</strong> ten siempre un power bank cargado. Es tu seguro de vida.</p>
                <p>4. <strong>La subida puede esperar:</strong> graba todo lo que puedas y sube cuando regrese la conexión Wi-Fi.</p>
                <p>5. <strong>Si se agota TODO:</strong> detén la grabación de forma limpia, anota la hora en tu bitácora y espera.</p>
              </div>
            </div>

            <div className="bg-blue-50 rounded-xl p-4">
              <h4 className="font-semibold text-blue-800 text-sm mb-3 flex items-center gap-2">
                <Wifi className="w-4 h-4" />
                Se fue el internet (pero hay luz)
              </h4>
              <div className="space-y-2 text-sm text-blue-700">
                <p>1. <strong>La grabación NO necesita internet.</strong> Sigue grabando normalmente.</p>
                <p>2. <strong>La subida sí necesita Wi-Fi.</strong> Verás "Esperando Wi-Fi" — es normal.</p>
                <p>3. <strong>Cuando regrese:</strong> abre el Historial de Sesiones y verifica que empiece a subir.</p>
                <p>4. <strong>No cierres la app</strong> mientras dice "Esperando Wi-Fi".</p>
                <p>5. <strong>Alternativa:</strong> si tienes hotspot desde otro dispositivo, puedes usarlo.</p>
              </div>
            </div>
          </div>
        </Section>

        {/* Night recording */}
        <Section id="night" title="¿Puedo grabar en la noche?" icon={Moon}>
          <div className="bg-indigo-50 rounded-xl p-4 mb-4">
            <h4 className="font-semibold text-indigo-800 text-sm mb-2">✅ Sí, puedes grabar de noche</h4>
            <p className="text-sm text-indigo-700 mb-3">
              La app no tiene restricción de horario. Pero el video oscuro puede ser rechazado.
            </p>
          </div>
          <div className="space-y-2">
            {[
              { icon: Sun, text: 'Enciende TODAS las luces de la habitación donde grabas' },
              { icon: Lightbulb, text: 'Añade lámpara adicional dirigida a tu área de trabajo' },
              { icon: Lightbulb, text: 'Evita contraluz (ventanas detrás de ti)' },
              { icon: CheckCircle2, text: 'Verifica siempre con la vista previa de video antes de empezar' },
              { icon: Moon, text: 'Ideal para tareas de cocina (cena) y lavandería nocturna' },
            ].map((tip, i) => {
              const Icon = tip.icon;
              return (
                <div key={i} className="flex items-center gap-3 bg-white rounded-xl p-3 border border-gray-100">
                  <Icon className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                  <span className="text-sm text-gray-700">{tip.text}</span>
                </div>
              );
            })}
          </div>
        </Section>

        {/* Deadline */}
        <Section id="deadline" title="¿Hay momento tope para entregar?" icon={Clock}>
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <div className="text-center mb-4">
              <div className="text-4xl mb-2">🕐</div>
              <h4 className="font-bold text-gray-900">No hay cierre diario en la app</h4>
            </div>
            <div className="space-y-3 text-sm text-gray-600">
              <p>La app <strong>no tiene un deadline diario</strong>. Puedes subir en cualquier momento.</p>
              <p><strong>Sin embargo,</strong> la mejor práctica es:</p>
              <div className="bg-emerald-50 rounded-xl p-3 space-y-1">
                <p className="text-emerald-700">✅ Subir todo <strong>el mismo día</strong> que grabaste</p>
                <p className="text-emerald-700">✅ Tu <strong>Pendiente debe ser 0</strong> antes de dormir</p>
                <p className="text-emerald-700">✅ Esto evita acumulación y riesgo de pérdida de datos</p>
              </div>
              <p>Si no pudiste subir hoy, hazlo mañana <strong>antes</strong> de empezar a grabar nuevos clips.</p>
            </div>
          </div>
        </Section>

        {/* Motivation */}
        <Section id="motivation" title="Cómo mantener la motivación" icon={Brain}>
          <div className="grid sm:grid-cols-2 gap-3">
            {motivationTips.map((tip, i) => (
              <div key={i} className="bg-gray-50 rounded-xl p-4 hover:bg-purple-50 transition-colors">
                <div className="text-2xl mb-2">{tip.emoji}</div>
                <h4 className="font-semibold text-gray-800 text-sm mb-1">{tip.title}</h4>
                <p className="text-xs text-gray-500">{tip.desc}</p>
              </div>
            ))}
          </div>
          
          <div className="mt-4 bg-gradient-to-r from-purple-50 to-pink-50 rounded-xl p-4">
            <h4 className="font-semibold text-purple-800 text-sm mb-2">🧠 Mentalidad de éxito</h4>
            <p className="text-sm text-purple-700">
              No pienses "tengo que grabar 8 horas". Piensa "voy a hacer mis tareas normales con la cámara puesta". 
              La grabación es pasiva — tú solo trabajas. Colócate y olvídate.
            </p>
          </div>
        </Section>

        {/* 160 hours */}
        <Section id="160h" title="Cómo llegar a 160 horas mensuales" icon={Target}>
          <div className="space-y-4">
            <div className="bg-white border border-emerald-200 rounded-xl p-5">
              <h4 className="font-bold text-gray-900 mb-4">La matemática es simple</h4>
              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="bg-emerald-50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-emerald-600">160h</div>
                  <div className="text-xs text-gray-500">Meta mensual</div>
                </div>
                <div className="bg-blue-50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-blue-600">÷ 20</div>
                  <div className="text-xs text-gray-500">Días hábiles</div>
                </div>
                <div className="bg-purple-50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-purple-600">= 8h</div>
                  <div className="text-xs text-gray-500">Por día</div>
                </div>
              </div>
            </div>

            <div className="bg-blue-50 rounded-xl p-4">
              <h4 className="font-semibold text-blue-800 text-sm mb-3">📋 Plan semanal (con buffer)</h4>
              <div className="space-y-2">
                {[
                  { day: 'Lun-Vie', hours: '8h/día', total: '40h', desc: '5 días × 8h = 40h' },
                  { day: 'Sábado', hours: '4-6h', total: '5h', desc: 'Medio turno de respaldo' },
                  { day: 'Domingo', hours: 'Descanso', total: '0h', desc: 'Recarga energías' },
                ].map((d, i) => (
                  <div key={i} className="flex items-center justify-between bg-white rounded-lg p-3">
                    <div>
                      <span className="font-semibold text-gray-800 text-sm">{d.day}</span>
                      <span className="text-xs text-gray-500 ml-2">{d.desc}</span>
                    </div>
                    <span className="text-sm font-mono font-bold text-blue-600">{d.total}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 bg-emerald-100 rounded-lg p-3 text-center">
                <span className="text-sm font-bold text-emerald-700">
                  Total semanal: ~45h → 180h/mes (con buffer de 20h para imprevistos)
                </span>
              </div>
            </div>

            <div className="bg-amber-50 rounded-xl p-4">
              <h4 className="font-semibold text-amber-800 text-sm mb-2">⚠️ Las 160h son de material ACEPTADO</h4>
              <p className="text-sm text-amber-700">
                No todo lo que grabas se acepta al 100%. Clips rechazados por oscuridad, duración incorrecta o 
                contenido prohibido no cuentan. Por eso grabamos con buffer: apunta a 8-9h brutas para asegurar 8h netas.
              </p>
            </div>
          </div>
        </Section>

        {/* Common Problems */}
        <Section id="problems" title="Problemas comunes en hogares" icon={AlertTriangle}>
          <div className="space-y-3">
            {[
              { problem: 'La familia me interrumpe', solution: 'Establece horarios fijos y avisa a todos. Pon una señal visible (ej: gorra = grabando). Los descansos son para interactuar.' },
              { problem: 'Mi casa es pequeña, ya grabé todo', solution: 'Repite tareas: la limpieza se hace diario. Cocina 3 comidas = 3 sesiones. Organización tiene infinitas posibilidades.' },
              { problem: 'Mi teléfono se calienta mucho', solution: 'Quítale la funda, graba cerca de ventilador, deja descansar 10 min entre bloques. El calor excesivo puede detener la grabación.' },
              { problem: 'No tengo mount', solution: 'Imprescindible para cumplir "hands-free". Consigue uno de cabeza ajustable. Mientras tanto, busca soportes improvisados firmes.' },
              { problem: 'El video sale borroso o movido', solution: 'Mount más firme, lente limpia, movimientos más lentos. Verifica con la vista previa de video antes de cada bloque.' },
              { problem: 'Me aburro después de 3 horas', solution: 'Cambia de categoría, cambia de habitación, escucha algo. Toma un descanso real de 20 min. La variedad es clave.' },
              { problem: 'Se me olvidó la alarma de 30 min', solution: 'Usa la alarma del teléfono o un reloj aparte. La falla silenciosa puede costarte 60+ minutos perdidos.' },
            ].map((item, i) => (
              <div key={i} className="bg-white border border-gray-100 rounded-xl p-4">
                <h4 className="font-semibold text-gray-900 text-sm mb-2 flex items-center gap-2">
                  <Coffee className="w-4 h-4 text-amber-500" />
                  {item.problem}
                </h4>
                <p className="text-sm text-gray-600">{item.solution}</p>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}
