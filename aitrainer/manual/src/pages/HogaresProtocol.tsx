import { useState } from 'react';
import {
  Home, Clock, Zap, AlertTriangle, Moon, Battery, Wifi,
  ChevronDown, CheckCircle2, Brain, Target, TrendingUp, Lightbulb,
  Coffee, BookOpen, Car, Trees, Package, Wrench, PawPrint
} from 'lucide-react';

const actividadesReales = [
  {
    grupo: 'Auto y movilidad',
    icono: Car,
    color: 'bg-sky-50 text-sky-700 border-sky-100',
    tareas: [
      'Limpieza del interior del auto',
      'Lavado y detallado de auto',
      'Verificar y agregar aceite',
      'Cambiar una llanta (gato)',
      'Verificar presión de neumáticos',
      'Cargar gasolina',
      'Cargar el auto para un viaje',
    ],
  },
  {
    grupo: 'Hogar y organización',
    icono: Package,
    color: 'bg-blue-50 text-blue-700 border-blue-100',
    tareas: [
      'Guardar las compras del supermercado',
      'Recoger y organizar juguetes',
      'Desempacar y acomodar una mudanza o compra grande',
      'Empacar una habitación parcial o completa',
      'Hacer la maleta',
      'Clasificación de correspondencia',
      'Montaje de estación de bebidas',
      'Preparación y desmontaje de evento o reunión',
      'Limpieza después de fiesta o reunión',
    ],
  },
  {
    grupo: 'Mascotas',
    icono: PawPrint,
    color: 'bg-rose-50 text-rose-700 border-rose-100',
    tareas: [
      'Alimentación de mascotas',
      'Rutina de cuidado de mascotas',
      'Pasear al perro',
      'Limpiar la caja de arena del gato',
    ],
  },
  {
    grupo: 'Jardín, patio y exterior',
    icono: Trees,
    color: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    tareas: [
      'Acomodo de muebles de patio',
      'Mantenimiento completo del jardín',
      'Arrancar malezas a mano o con herramienta',
      'Rastrillado y embolsado de hojas',
      'Esparcir mantillo',
      'Recortar seto / podar arbustos',
      'Jardinería',
      'Regar plantas de interior',
      'Barrer el porche',
      'Lavado a presión',
      'Limpieza de canaletas',
      'Limpieza de piscina (retirar impurezas)',
      'Apilar leña',
      'Palear nieve',
    ],
  },
  {
    grupo: 'Mantenimiento y mejoras',
    icono: Wrench,
    color: 'bg-amber-50 text-amber-700 border-amber-100',
    tareas: [
      'Armado de muebles',
      'Colgar cuadros y espejos',
      'Colgar cortinas en una barra',
      'Reparar y pintar paredes',
      'Cambio de focos y baterías',
      'Reemplazar cabezal de ducha',
      'Ajustar herrajes de gabinetes',
      'Decoración festiva / navideña',
    ],
  },
  {
    grupo: 'Compras y recados',
    icono: Package,
    color: 'bg-purple-50 text-purple-700 border-purple-100',
    tareas: [
      'Compras',
    ],
  },
];

const horarioOptimo = [
  { time: '06:45', block: 'Despertar, desayuno y revisión de tareas del día SIN cámara', type: 'break' },
  { time: '07:10', block: 'Preparación: batería, espacio, mount, lente, ropa cómoda, agua', type: 'prep' },
  { time: '07:20', block: 'Bloque 1 — Mascotas + organización rápida + correspondencia', type: 'record', mins: 50, tag: 'cero preparación' },
  { time: '08:10', block: 'Bloque 2 — Guardar compras / montar estación / desempacar / juguetes', type: 'record', mins: 50, tag: 'interior continuo' },
  { time: '09:00', block: 'Pausa corta + revisión del indicador + cambio de tarea', type: 'prep' },
  { time: '09:10', block: 'Bloque 3 — Armado de muebles / ajustes / colgar cuadros / cortinas', type: 'record', mins: 55, tag: 'alta duración' },
  { time: '10:05', block: 'Descanso real SIN cámara', type: 'break' },
  { time: '10:25', block: 'Bloque 4 — Auto: limpieza interior / presión de neumáticos / aceite', type: 'record', mins: 55, tag: 'mismo escenario' },
  { time: '11:20', block: 'Bloque 5 — Auto: lavado / detallado / carga para viaje / gasolina', type: 'record', mins: 55, tag: 'encadenado exterior' },
  { time: '12:15', block: 'Almuerzo SIN cámara', type: 'break' },
  { time: '13:00', block: 'Bloque 6 — Jardín: maleza / hojas / barrer porche / regar / patio', type: 'record', mins: 55, tag: 'mismo escenario' },
  { time: '13:55', block: 'Pausa + agua + revisión del indicador', type: 'prep' },
  { time: '14:05', block: 'Bloque 7 — Jardín: podar / mantillo / muebles de patio / piscina', type: 'record', mins: 55, tag: 'encadenado exterior' },
  { time: '15:00', block: 'Descanso corto SIN cámara', type: 'break' },
  { time: '15:15', block: 'Bloque 8 — Reparar y pintar paredes / focos / ducha / gabinetes', type: 'record', mins: 55, tag: 'cierre productivo' },
  { time: '16:10', block: 'Bloque 9 opcional — maleta / empaque / limpieza final / evento', type: 'record', mins: 35, tag: 'colchón de aceptación' },
  { time: '16:45', block: 'Cierre: Wi‑Fi → Historial de Sesiones → Sincronizado ✓ → Bitácora', type: 'prep' },
];

const reglasOptimizacion = [
  {
    titulo: 'Agrupa por escenario, no por capricho',
    texto: 'La mejor eficiencia sale de encadenar tareas del mismo lugar: todo auto seguido, todo jardín seguido, todo interior seguido. Así pierdes menos tiempo reubicándote y mantienes clips largos y limpios.',
  },
  {
    titulo: 'Empieza por tareas de fricción baja',
    texto: 'Mascotas, correspondencia, juguetes, guardar compras y desempacar sirven para arrancar rápido el día y asegurar minutos temprano, incluso si luego cambian las condiciones.',
  },
  {
    titulo: 'Reserva exteriores para la mejor luz',
    texto: 'Auto, patio, jardín, canaletas, piscina y lavado a presión rinden mejor entre media mañana y media tarde. Menos ruido visual, mejor exposición y más claridad.',
  },
  {
    titulo: 'Usa tareas largas como columna vertebral',
    texto: 'Armado de muebles, detallado de auto, mantenimiento de jardín, reparar y pintar paredes, decorar, empacar y desempacar son ideales para sostener bloques largos aprobables.',
  },
  {
    titulo: 'Deja un bloque colchón',
    texto: 'Siempre deja un último bloque flexible de 30–40 min para compensar clips cortos, pausas inesperadas o material que no subió todavía.',
  },
  {
    titulo: 'No desperdicies una tarea rara',
    texto: 'Si aparece una tarea poco común como limpieza de canaletas, palear nieve o lavado a presión, priorízala ese mismo día. No siempre vuelve pronto.',
  },
];

const escaleraReemplazos = [
  {
    base: 'Si no aparece limpieza/cocina típica',
    opciones: [
      'Pasa a guardar compras del supermercado',
      'Recoge y organiza juguetes',
      'Clasifica correspondencia',
      'Monta estación de bebidas',
      'Desempaca y acomoda una compra grande',
    ],
  },
  {
    base: 'Si no aparece lavandería o doblar ropa',
    opciones: [
      'Haz maleta',
      'Empaca una habitación parcial',
      'Organiza el garaje',
      'Armado de muebles',
      'Ajusta herrajes de gabinetes',
    ],
  },
  {
    base: 'Si se acabaron las tareas de interior',
    opciones: [
      'Auto: limpieza interior, presión de neumáticos, aceite, gasolina',
      'Exterior: barrer porche, regar plantas, patio, jardín',
      'Mantenimiento: focos, ducha, cuadros, cortinas, pintura',
      'Mascotas: paseo, caja de arena, alimentación, rutina de cuidado',
    ],
  },
  {
    base: 'Si ya grabaste mucho auto o jardín esta semana',
    opciones: [
      'Empaque y desempacado',
      'Preparación o desmontaje de reuniones',
      'Decoración festiva',
      'Limpieza después de evento',
      'Montaje de estación de bebidas',
    ],
  },
];

const matrizPrioridad = [
  { nivel: 'Prioridad alta', color: 'bg-emerald-50 text-emerald-700 border-emerald-100', items: ['Armado de muebles', 'Lavado y detallado de auto', 'Mantenimiento completo del jardín', 'Reparar y pintar paredes', 'Desempacar y acomodar', 'Empacar una habitación', 'Preparación y desmontaje de evento', 'Limpieza después de fiesta'] },
  { nivel: 'Prioridad media', color: 'bg-blue-50 text-blue-700 border-blue-100', items: ['Limpieza del interior del auto', 'Acomodo de muebles de patio', 'Organizar el garaje', 'Recortar seto / podar arbustos', 'Limpieza de piscina', 'Colgar cuadros y espejos', 'Colgar cortinas', 'Montaje de estación de bebidas'] },
  { nivel: 'Prioridad rápida', color: 'bg-amber-50 text-amber-700 border-amber-100', items: ['Alimentación de mascotas', 'Limpiar caja de arena', 'Clasificación de correspondencia', 'Cambio de focos y baterías', 'Verificar presión de neumáticos', 'Verificar y agregar aceite', 'Guardar compras del supermercado', 'Recoger y organizar juguetes'] },
];

const consejosMotivacion = [
  { emoji: '🎯', title: 'Piensa en bloques, no en 8 horas', desc: 'Solo necesitas ganar el siguiente bloque. Ocho victorias pequeñas son más fáciles que una meta enorme.' },
  { emoji: '🧩', title: 'Arma rutas de tareas', desc: 'Ten una ruta interior, una ruta auto y una ruta jardín. Si una falla, cambias de ruta sin perder impulso.' },
  { emoji: '📸', title: 'Aprovecha lo visual', desc: 'Las tareas con transformación visible suelen ser más cómodas para sostener motivación: ordenar, limpiar, armar, detallar, podar.' },
  { emoji: '📅', title: 'Rota familias de tareas por día', desc: 'Lunes auto, martes jardín, miércoles mantenimiento, jueves organización, viernes mixto. Menos monotonía, más control.' },
  { emoji: '🏁', title: 'Cierra el día con tarea fácil', desc: 'Deja una tarea de cierre sencilla para asegurar un último clip: juguetes, basura, correspondencia, mascotas o maleta.' },
  { emoji: '💧', title: 'No sacrifiques descansos', desc: 'La fatiga baja la calidad. Descansar mejora encuadre, atención y tasa de aceptación.' },
];

export default function HogaresProtocol() {
  const [openSection, setOpenSection] = useState<string | null>('schedule');
  const [openGroups, setOpenGroups] = useState<string[]>(['Auto y movilidad']);

  const toggleGroup = (group: string) => {
    setOpenGroups((prev) =>
      prev.includes(group) ? prev.filter((g) => g !== group) : [...prev, group]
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
    <div className="max-w-5xl mx-auto px-4 py-8 pb-24 lg:pb-12">
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm text-emerald-600 mb-2">
          <Home className="w-4 h-4" />
          <span>Protocolo Hogares · B2C</span>
        </div>
        <h1 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-3">
          Protocolo Optimizado para Hogar
        </h1>
        <p className="text-gray-500 max-w-3xl">
          Actualizado según actividades reales que aparecen en Minute para entorno hogar.
          La estrategia óptima no es grabar “lo que salga”, sino <strong>encadenar tareas por escenario, duración y facilidad de aprobación</strong>.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
        {[
          { icon: Target, label: 'Meta diaria', value: '8 h netas', color: 'text-blue-600' },
          { icon: TrendingUp, label: 'Meta mensual', value: '160 h', color: 'text-emerald-600' },
          { icon: Clock, label: 'Bloques ideales', value: '8 + 1', color: 'text-purple-600' },
          { icon: Zap, label: 'Enfoque', value: 'encadenar', color: 'text-amber-600' },
        ].map((s, i) => {
          const Icon = s.icon;
          return (
            <div key={i} className="bg-white rounded-xl p-4 border border-blue-100/30">
              <Icon className={`w-5 h-5 ${s.color} mb-2`} />
              <div className="text-xl font-bold text-gray-900">{s.value}</div>
              <div className="text-xs text-gray-500">{s.label}</div>
            </div>
          );
        })}
      </div>

      <div className="space-y-4">
        <Section id="schedule" title="Turno Óptimo de 8 Horas para estas actividades" icon={Clock}>
          <div className="space-y-2">
            {horarioOptimo.map((item, i) => (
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
                  item.type === 'record' ? 'bg-emerald-500' : item.type === 'break' ? 'bg-gray-400' : 'bg-blue-500'
                }`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-800">{item.block}</p>
                  {'tag' in item && item.tag && (
                    <span className="inline-block mt-1 text-[10px] font-medium bg-white/80 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-100">
                      {item.tag}
                    </span>
                  )}
                </div>
                {'mins' in item && item.mins && (
                  <span className="text-xs font-semibold text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded-full">
                    {item.mins} min
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="mt-4 bg-blue-50 rounded-xl p-4 text-sm text-blue-700">
            <strong>Clave:</strong> primero aseguras minutos rápidos y fáciles; luego metes tareas largas y transformativas; al final dejas un clip colchón.
            Esta estructura reduce tiempos muertos y sube la probabilidad de llegar a 8 horas aceptadas.
          </div>
        </Section>

        <Section id="activities" title="Actividades reales agrupadas para máxima eficiencia" icon={BookOpen}>
          <p className="text-sm text-gray-600 mb-4">
            Estas actividades ya no están organizadas como una lista suelta. Aquí están agrupadas de la forma más eficiente para producir horas.
          </p>
          <div className="space-y-3">
            {actividadesReales.map((grupo) => {
              const Icon = grupo.icono;
              const open = openGroups.includes(grupo.grupo);
              return (
                <div key={grupo.grupo} className="border border-gray-100 rounded-xl overflow-hidden">
                  <button
                    onClick={() => toggleGroup(grupo.grupo)}
                    className="w-full flex items-center justify-between p-4 hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${grupo.color}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="text-left">
                        <p className="font-semibold text-gray-800 text-sm">{grupo.grupo}</p>
                        <p className="text-xs text-gray-400">{grupo.tareas.length} tareas potenciales</p>
                      </div>
                    </div>
                    <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                  </button>
                  {open && (
                    <div className="px-4 pb-4 grid sm:grid-cols-2 gap-2 animate-fade-in">
                      {grupo.tareas.map((tarea, i) => (
                        <div key={i} className="flex items-start gap-2 bg-gray-50 rounded-lg px-3 py-2 text-xs text-gray-700">
                          <CheckCircle2 className="w-3 h-3 text-emerald-500 flex-shrink-0 mt-0.5" />
                          <span>{tarea}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Section>

        <Section id="priority" title="Matriz de prioridad: qué grabar primero" icon={Target}>
          <div className="grid gap-4">
            {matrizPrioridad.map((bloque, i) => (
              <div key={i} className={`rounded-xl border p-4 ${bloque.color}`}>
                <h3 className="font-semibold text-sm mb-3">{bloque.nivel}</h3>
                <div className="grid sm:grid-cols-2 gap-2">
                  {bloque.items.map((item, j) => (
                    <div key={j} className="bg-white/80 rounded-lg px-3 py-2 text-sm">
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 bg-amber-50 rounded-xl p-4 text-sm text-amber-700">
            <strong>Lectura práctica:</strong> si tienes una tarea larga y transformativa disponible, tómala. Si no, toma una media del mismo escenario. Si no, usa una rápida para no perder ritmo ni minutos.
          </div>
        </Section>

        <Section id="logic" title="Lógica óptima para decidir el siguiente clip" icon={Lightbulb}>
          <div className="grid md:grid-cols-2 gap-4">
            {reglasOptimizacion.map((regla, i) => (
              <div key={i} className="bg-gray-50 rounded-xl p-4">
                <h4 className="font-semibold text-gray-900 text-sm mb-2">{regla.titulo}</h4>
                <p className="text-sm text-gray-600">{regla.texto}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section id="fallbacks" title="Qué hacer cuando una actividad no aparece" icon={AlertTriangle}>
          <div className="space-y-4">
            {escaleraReemplazos.map((item, i) => (
              <div key={i} className="bg-amber-50 rounded-xl p-4">
                <h4 className="font-semibold text-amber-800 text-sm mb-3">{item.base}</h4>
                <div className="space-y-2">
                  {item.opciones.map((op, j) => (
                    <div key={j} className="flex items-start gap-2 text-sm text-amber-700">
                      <span className="text-amber-500 mt-0.5">→</span>
                      <span>{op}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div className="bg-emerald-50 rounded-xl p-4">
              <h4 className="font-semibold text-emerald-800 text-sm mb-2">Banco nocturno de tareas</h4>
              <p className="text-sm text-emerald-700">
                Cada noche prepara tres rutas para el día siguiente: <strong>ruta interior</strong>, <strong>ruta auto</strong> y <strong>ruta exterior</strong>.
                Si una ruta falla porque las tareas no aparecen, saltas a la siguiente sin quedarte parado decidiendo.
              </p>
            </div>
          </div>
        </Section>

        <Section id="power" title="Qué hacer si se va la luz o el internet" icon={Battery}>
          <div className="grid gap-4">
            <div className="bg-red-50 rounded-xl p-4">
              <h4 className="font-semibold text-red-800 text-sm mb-3 flex items-center gap-2">
                <Zap className="w-4 h-4" />
                Si se va la luz
              </h4>
              <div className="space-y-2 text-sm text-red-700">
                <p>1. Mantén el clip actual si tu teléfono tiene batería.</p>
                <p>2. Cambia a tareas no dependientes de electricidad: organizar garaje, correspondencia, empacar, mascotas, limpiar interior del auto, cargar gasolina, paseo del perro.</p>
                <p>3. Si pensabas hacer jardín con herramienta eléctrica, sustituye por maleza manual, hojas, barrer porche o apilar leña.</p>
                <p>4. Guarda las tareas de luz fuerte o agua a presión para cuando vuelva el servicio.</p>
              </div>
            </div>
            <div className="bg-blue-50 rounded-xl p-4">
              <h4 className="font-semibold text-blue-800 text-sm mb-3 flex items-center gap-2">
                <Wifi className="w-4 h-4" />
                Si se va el internet
              </h4>
              <div className="space-y-2 text-sm text-blue-700">
                <p>1. La grabación sigue normal; la interrupción afecta la subida, no el trabajo.</p>
                <p>2. Aprovecha el tiempo desconectado para completar los bloques más largos del día.</p>
                <p>3. Cuando regrese la red, abre el Historial de Sesiones y espera hasta ver Sincronizado ✓.</p>
                <p>4. No cierres el día con Pendiente &gt; 0 si puedes evitarlo.</p>
              </div>
            </div>
          </div>
        </Section>

        <Section id="night" title="¿Puedo grabar de noche con estas actividades?" icon={Moon}>
          <div className="bg-indigo-50 rounded-xl p-4 mb-4">
            <h4 className="font-semibold text-indigo-800 text-sm mb-2">Sí, pero no todas rinden igual</h4>
            <p className="text-sm text-indigo-700">
              De noche funcionan mejor tareas de interior y organización. Las de exterior, auto y jardín suelen rendir peor salvo que tengas muy buena iluminación.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {[
              'Mejores de noche: maleta, correspondencia, juguetes, mascotas, estación de bebidas, armado de muebles, herrajes, focos.',
              'Aceptables con buena luz: reparar y pintar paredes, desempacar, empacar una habitación, decoración festiva.',
              'Menos recomendables: lavado de auto, presión de neumáticos, gasolina, jardín, canaletas, piscina, lavado a presión.',
              'Siempre verifica la vista previa antes de iniciar un clip nocturno.',
            ].map((item, i) => (
              <div key={i} className="bg-white rounded-xl p-3 border border-gray-100 text-sm text-gray-700">
                {item}
              </div>
            ))}
          </div>
        </Section>

        <Section id="160h" title="Cómo llegar a 160 horas mensuales con estas actividades" icon={TrendingUp}>
          <div className="space-y-4">
            <div className="bg-white border border-emerald-200 rounded-xl p-5">
              <h4 className="font-bold text-gray-900 mb-3">Estrategia realista</h4>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="bg-emerald-50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-emerald-600">8 h</div>
                  <div className="text-xs text-gray-500">meta neta diaria</div>
                </div>
                <div className="bg-blue-50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-blue-600">8.5–9 h</div>
                  <div className="text-xs text-gray-500">meta bruta sugerida</div>
                </div>
                <div className="bg-purple-50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-purple-600">1 clip colchón</div>
                  <div className="text-xs text-gray-500">para compensar fallas</div>
                </div>
              </div>
            </div>
            <div className="bg-blue-50 rounded-xl p-4 text-sm text-blue-700">
              La razón es simple: con este tipo de tareas del hogar algunas son rápidas y otras largas. Si dependes solo de tareas cortas, te vas a quedar corto. Por eso la mezcla ideal es:
              <strong> 2 bloques rápidos + 4 bloques largos + 2 bloques medios + 1 bloque colchón.</strong>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-gray-50 rounded-xl p-4">
                <h4 className="font-semibold text-gray-900 text-sm mb-2">Semana ideal</h4>
                <p className="text-sm text-gray-600">Lun a vie: 8 h netas. Sábado: 4–5 h de recuperación o materiales raros. Domingo: descanso o solo subidas pendientes.</p>
              </div>
              <div className="bg-gray-50 rounded-xl p-4">
                <h4 className="font-semibold text-gray-900 text-sm mb-2">Rotación sugerida</h4>
                <p className="text-sm text-gray-600">Día 1 auto, día 2 jardín, día 3 mantenimiento, día 4 organización/empaque, día 5 mixto con mascotas y cierres.</p>
              </div>
            </div>
          </div>
        </Section>

        <Section id="motivation" title="Cómo mantener la motivación con esta lista real de tareas" icon={Brain}>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {consejosMotivacion.map((tip, i) => (
              <div key={i} className="bg-gray-50 rounded-xl p-4 hover:bg-purple-50 transition-colors">
                <div className="text-2xl mb-2">{tip.emoji}</div>
                <h4 className="font-semibold text-gray-800 text-sm mb-1">{tip.title}</h4>
                <p className="text-xs text-gray-500">{tip.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 bg-gradient-to-r from-purple-50 to-pink-50 rounded-xl p-4">
            <h4 className="font-semibold text-purple-800 text-sm mb-2">Mentalidad correcta</h4>
            <p className="text-sm text-purple-700">
              No estás buscando “hacer horas por hacer horas”. Estás construyendo una línea de producción doméstica de clips aprobables.
              Cuando piensas así, cada actividad encuentra su lugar: unas abren el día, otras sostienen volumen y otras sirven de respaldo.
            </p>
          </div>
        </Section>

        <Section id="problems" title="Problemas comunes con estas actividades y solución rápida" icon={Coffee}>
          <div className="space-y-3">
            {[
              { problem: 'Solo me salen tareas rápidas y siento que no rinden', solution: 'Úsalas para abrir y cerrar el día, no como columna principal. Necesitas mezclarlas con tareas largas como muebles, jardín, auto o reparaciones.' },
              { problem: 'Ya hice mucho jardín esta semana', solution: 'Rota a auto, empaque, organización, decoración, mascotas o mantenimiento interior. No quemes un solo escenario todos los días.' },
              { problem: 'No tengo auto o piscina o patio', solution: 'Compensa con más profundidad en interior: armado de muebles, empacar, desempacar, decoración, cuadros, cortinas, garaje, bebidas, juguetes, mascotas.' },
              { problem: 'El garaje o patio está muy desordenado para empezar', solution: 'Perfecto: las tareas con transformación visible suelen rendir bien. Solo verifica que no aparezcan documentos, placas o información sensible.' },
              { problem: 'Una tarea terminó antes del mínimo', solution: 'No improvises material vacío. Encadena otra actividad compatible del mismo escenario de inmediato y respeta siempre la duración mínima de la ficha.' },
              { problem: 'El clima dañó mis tareas exteriores', solution: 'Ten siempre una ruta interior de contingencia ya lista: muebles, empaques, herrajes, focos, bebidas, juguetes, mascotas, correspondencia.' },
              { problem: 'Me quedé sin energía a media tarde', solution: 'Por eso el bloque colchón va al final. Si ya cumpliste 7 bloques sólidos, el último te rescata sin presión.' },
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
