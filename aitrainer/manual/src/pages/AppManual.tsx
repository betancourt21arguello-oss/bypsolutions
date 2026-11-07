import { useState } from 'react';
import {
  Download, UserPlus, MapPin, Home as HomeIcon, ListTodo,
  FileText, Smartphone, Video, Upload, ChevronDown,
  ChevronRight, CheckCircle2, AlertCircle, Wifi, RotateCw,
  MonitorSmartphone, Eye
} from 'lucide-react';
import PhoneMockup from '../components/PhoneMockup';

const registrationSteps = [
  {
    step: 1,
    title: 'Descarga la app oficial',
    icon: Download,
    detail: 'Google Play (com.bakerdata.minute) o App Store (id 6760918280). En iOS requiere 17.4+. Verifica que el desarrollador sea Baker Data LLC.',
    tip: 'Busca exactamente "Minute" de "Baker Data LLC"',
  },
  {
    step: 2,
    title: 'Abre y pulsa "comenzar"',
    icon: Smartphone,
    detail: 'Verás el mosaico de bienvenida con el lema "Captura tus tareas diarias y gana dinero por hacer tu día a día."',
    tip: 'Pantalla con fotos de tareas domésticas y botón blanco',
  },
  {
    step: 3,
    title: 'Recorre "Cómo funciona" (5 pantallas)',
    icon: Eye,
    detail: 'Tareas reales, dinero real · Colócate y olvídate · Totalmente flexible. Pulsa Siguiente en cada una.',
    tip: 'Son 5 pantallas de bienvenida — léelas todas',
  },
  {
    step: 4,
    title: 'Reglas de la casa: acepta Términos y Privacidad',
    icon: FileText,
    detail: 'Marca las dos casillas ("Acepto los Términos de Uso" / "…Política de Privacidad") para habilitar el botón aceptar. Repasa las 6 reglas de "NO GRABAR".',
    tip: 'Lee las 6 reglas de "NO GRABAR" — son motivo de descarte',
  },
  {
    step: 5,
    title: 'Crea la cuenta',
    icon: UserPlus,
    detail: 'Ingresa: código de invitación (el que te dio la empresa), correo del trabajo (el correo que recibió la empresa) y contraseña con confirmación. El código queda ligado a ese correo.',
    tip: 'El código de invitación es único y se asocia a un solo correo',
  },
  {
    step: 6,
    title: '"Confirmando tu ubicación"',
    icon: MapPin,
    detail: 'La app verifica tu ubicación. Si tu país no está habilitado verás "La grabación no está disponible actualmente." — repórtalo antes de continuar.',
    tip: 'Asegúrate de tener GPS activo y ubicación precisa',
  },
  {
    step: 7,
    title: 'Llegas al Inicio',
    icon: HomeIcon,
    detail: 'Panel con Hoy / Pendiente / Tareas / Puntaje y el botón azul Iniciar Nueva Grabación. ¡Listo para tu primer turno!',
    tip: '¡Felicidades! Ya puedes empezar a grabar',
  },
];

const recordingSteps = [
  {
    step: 1,
    title: 'Chequeo previo (2 min)',
    icon: CheckCircle2,
    detail: 'Batería ≥ 80% o power bank · ≥ 10 GB libres · pantalla sin auto-apagado · lente limpia · mount firme.',
  },
  {
    step: 2,
    title: 'Entra a Tareas y elige una disponible',
    icon: ListTodo,
    detail: '"Elige una tarea para comenzar". Usa los chips de categorías y "ver más". Si no hay tareas: "No hay tareas disponibles ahora mismo." — espera o consulta.',
  },
  {
    step: 3,
    title: 'Lee la ficha y el rango de minutos',
    icon: FileText,
    detail: 'Cada tarea muestra su regla, p. ej. "Graba durante al menos 1 minuto y no más de 30 minutos." Ese es tu contrato por clip. La app valida automáticamente el rango.',
    tip: 'Los videos deben durar entre 1 y 30 minutos. No edites ni acortes los clips.',
  },
  {
    step: 4,
    title: 'Alarma y auto-stop a los 30 minutos',
    icon: AlertCircle,
    detail: 'Al acercarte al límite verás "Casi alcanzas el límite máximo de grabación". Al llegar a 30 minutos exactos suena una alarma, el video se detiene automáticamente y debes guardarlo. No puedes extender el clip más allá de 30 min.',
    tip: 'La alarma es tu señal para cerrar el clip y guardar. No ignores el límite.',
  },
  {
    step: 5,
    title: 'Guarda y continúa en un nuevo video',
    icon: Upload,
    detail: 'Después de guardar el clip, puedes iniciar un nuevo video para continuar la misma tarea o cambiar a otra. La app permite repetir la misma tarea las veces que necesites; cada clip es independiente.',
    tip: 'Puedes repetir la misma tarea en múltiples clips. Cada uno debe cumplir el rango de 1-30 min.',
  },
  {
    step: 6,
    title: 'Gira el teléfono a horizontal',
    icon: RotateCw,
    detail: '"Gira tu teléfono de lado — la grabación con mount de cabeza funciona en horizontal." Sujétalo al mount y confirma encuadre con la vista previa.',
  },
  {
    step: 7,
    title: 'Graba trabajando normal',
    icon: Video,
    detail: 'La superposición muestra la tarea activa, el modo (Estándar – 0.5x) y la vista previa. La app corre en segundo plano; tú solo trabajas.',
  },
  {
    step: 8,
    title: 'Sube y cierra',
    icon: MonitorSmartphone,
    detail: 'Conéctate al Wi-Fi y abre el Historial de Sesiones: Pendiente → Subiendo → Sincronizado ✓. Mientras diga "Esperando Wi-Fi" no cierres la app.',
  },
];

const appScreens = [
  {
    name: 'Inicio / Panel principal',
    tag: 'real',
    desc: 'Tarjetas Hoy, Pendiente, Tareas y Puntaje. Carrusel de categorías con progreso. Botón azul Iniciar Nueva Grabación.',
  },
  {
    name: 'Tareas',
    tag: 'real',
    desc: 'Lista priorizada con foto, descripción y categoría. Chips con conteo, búsqueda y estados vacíos.',
  },
  {
    name: 'Ficha de tarea',
    tag: 'real',
    desc: 'Imagen, instrucciones, rango de duración mínimo/máximo por clip y botón de iniciar tarea.',
  },
  {
    name: 'Pantalla de grabación',
    tag: 'real',
    desc: 'Exige horizontal; superposición con selector de tarea, modo de calidad y vista previa; botón rojo.',
  },
  {
    name: 'Historial de Sesiones',
    tag: 'real',
    desc: 'Panel de subida: espacio libre, app, velocidad, red. Botones Reiniciar, Recuperar, Reconstruir. Historial de sesiones.',
  },
  {
    name: 'Ajustes',
    tag: 'código',
    desc: 'Subidas con datos móviles (apagado por defecto), idioma (español/inglés/portugués), cerrar sesión y borrar cuenta.',
  },
];

export default function AppManual() {
  const [activeSection, setActiveSection] = useState<string | null>('registro');

  const Section = ({ id, title, children }: { id: string; title: string; children: React.ReactNode }) => {
    const isOpen = activeSection === id;
    return (
      <div className="bg-white rounded-2xl border border-blue-100/50 overflow-hidden transition-all">
        <button
          onClick={() => setActiveSection(isOpen ? null : id)}
          className="w-full flex items-center justify-between p-5 lg:p-6 hover:bg-blue-50/50 transition-colors"
        >
          <h2 className="text-lg lg:text-xl font-bold text-gray-900">{title}</h2>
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
        <div className="flex items-center gap-2 text-sm text-blue-600 mb-2">
          <Smartphone className="w-4 h-4" />
          <span>Manual de la App</span>
        </div>
        <h1 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-3">
          Manual Completo de Minute
        </h1>
        <p className="text-gray-500 max-w-2xl">
          Operación paso a paso de la app com.bakerdata.minute v1.22.0.
          Desde el registro hasta la subida de material.
        </p>
      </div>

      {/* Interactive Phone Simulator */}
      <div className="bg-white rounded-2xl border border-blue-100/50 p-6 lg:p-8 mb-6">
        <h2 className="text-lg font-bold text-gray-900 mb-2 text-center">Simulador Interactivo</h2>
        <p className="text-sm text-gray-500 text-center mb-6">
          Navega por las pantallas de la app Minute paso a paso
        </p>
        <PhoneMockup />
      </div>

      <div className="space-y-4">
        {/* Registration */}
        <Section id="registro" title="1 · Registro en la App">
          <div className="bg-amber-50 rounded-xl p-4 mb-6 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-amber-800">
              El alta exige <strong>código de invitación</strong> emitido por tu organización y el 
              <strong> correo recibido por la empresa</strong>. Sin código válido, la app lo rechaza.
            </p>
          </div>

          <div className="space-y-4">
            {registrationSteps.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.step} className="flex gap-4 group">
                  <div className="flex-shrink-0 flex flex-col items-center">
                    <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-sm group-hover:bg-blue-600 group-hover:text-white transition-all">
                      {s.step}
                    </div>
                    {s.step < 7 && <div className="w-0.5 h-full bg-blue-100 mt-2" />}
                  </div>
                  <div className="flex-1 pb-6">
                    <div className="flex items-center gap-2 mb-1">
                      <Icon className="w-4 h-4 text-blue-500" />
                      <h3 className="font-semibold text-gray-900">{s.title}</h3>
                    </div>
                    <p className="text-sm text-gray-600 mb-2">{s.detail}</p>
                    {s.tip && (
                      <div className="inline-flex items-center gap-1 bg-blue-50 rounded-lg px-3 py-1.5 text-xs text-blue-700">
                        <ChevronRight className="w-3 h-3" />
                        {s.tip}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Registration errors */}
          <div className="mt-6 bg-red-50 rounded-xl p-4">
            <h4 className="font-semibold text-red-800 mb-3 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              Si el registro falla
            </h4>
            <div className="space-y-2">
              {[
                { msg: '"Ese código de invitación no es válido o ya no está activo."', fix: 'Código vencido o de otra organización — pide uno nuevo.' },
                { msg: '"No se pudo crear la cuenta."', fix: 'Revisa que el correo sea exactamente el asignado por la empresa.' },
                { msg: '"No se pudo verificar tu ubicación"', fix: 'GPS apagado o país no habilitado — activa ubicación precisa.' },
              ].map((e, i) => (
                <div key={i} className="bg-white rounded-lg p-3">
                  <p className="text-xs font-mono text-red-600 mb-1">{e.msg}</p>
                  <p className="text-xs text-gray-600">→ {e.fix}</p>
                </div>
              ))}
            </div>
          </div>
        </Section>

        {/* Recording */}
        <Section id="grabacion" title="2 · Cómo Iniciar el Turno de Grabación">
          <p className="text-sm text-gray-600 mb-6">
            Hay dos caminos: elegir tarea primero (recomendado) o iniciar grabación libre desde el Home.
            En ambos, <strong>el cierre correcto es el que paga</strong>.
          </p>

          <div className="space-y-4">
            {recordingSteps.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.step} className="flex gap-4 group">
                  <div className="flex-shrink-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-600 font-bold text-sm group-hover:bg-emerald-600 group-hover:text-white transition-all">
                      {s.step}
                    </div>
                  </div>
                  <div className="flex-1 pb-4 border-b border-gray-50 last:border-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Icon className="w-4 h-4 text-emerald-500" />
                      <h3 className="font-semibold text-gray-900">{s.title}</h3>
                    </div>
                    <p className="text-sm text-gray-600">{s.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </Section>

        {/* App Screens */}
        <Section id="pantallas" title="3 · Recorrido por Todas las Funciones">
          <div className="grid gap-4">
            {appScreens.map((screen, i) => (
              <div key={i} className="bg-gray-50 rounded-xl p-4 hover:bg-blue-50 transition-colors">
                <div className="flex items-center gap-2 mb-2">
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                    screen.tag === 'real' ? 'bg-green-100 text-green-700' : 'bg-purple-100 text-purple-700'
                  }`}>
                    {screen.tag}
                  </span>
                  <h3 className="font-semibold text-gray-900">{screen.name}</h3>
                </div>
                <p className="text-sm text-gray-600">{screen.desc}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* Session History */}
        <Section id="session" title="4 · Historial de Sesiones y Subida de Material">
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <h4 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Wifi className="w-4 h-4 text-blue-500" />
              Panel de Salud de Subida
            </h4>
            
            <div className="grid grid-cols-4 gap-3 mb-4">
              {[
                { label: 'Libre', value: '220 GB', icon: '💾' },
                { label: 'App', value: '0 KB', icon: '📱' },
                { label: 'Velocidad', value: 'Inactivo', icon: '⚡' },
                { label: 'Red', value: 'Wi-Fi', icon: '📶' },
              ].map((item, i) => (
                <div key={i} className="bg-gray-50 rounded-xl p-3 text-center">
                  <div className="text-lg mb-1">{item.icon}</div>
                  <div className="text-xs font-bold text-gray-900">{item.value}</div>
                  <div className="text-[10px] text-gray-500">{item.label}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-3 mb-4">
              {[
                { label: 'Pendiente', value: '0', color: 'text-gray-600' },
                { label: 'Subiendo', value: '0', color: 'text-blue-600' },
                { label: 'Sincronizado ✓', value: '✓', color: 'text-green-600' },
              ].map((item, i) => (
                <div key={i} className="bg-gray-50 rounded-xl p-3 text-center">
                  <div className={`text-xl font-bold ${item.color}`}>{item.value}</div>
                  <div className="text-xs text-gray-500">{item.label}</div>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              {['Reiniciar', 'Recuperar', 'Reconstruir'].map((btn) => (
                <div key={btn} className="flex-1 bg-gray-100 rounded-xl py-2 text-center text-xs font-medium text-gray-600 border border-gray-200">
                  {btn}
                </div>
              ))}
            </div>

            <div className="mt-4 p-3 bg-blue-50 rounded-xl">
              <p className="text-xs text-blue-700">
                <strong>Orden de rescate:</strong> Reiniciar → Recuperar → Reconstruir. Nunca borres la app. 
                El material vive en el almacenamiento interno.
              </p>
            </div>
          </div>
        </Section>

        {/* Settings */}
        <Section id="ajustes" title="5 · Ajustes y Configuración">
          <div className="space-y-3">
            {[
              { setting: 'Subidas por datos móviles', desc: '"Permitir subidas con datos móviles" — desactivado por defecto. Consume muchos datos.', status: 'Apagado' },
              { setting: 'Idioma', desc: 'Español, inglés y portugués disponibles en la app.', status: 'ES' },
              { setting: 'Cerrar sesión', desc: 'Cierra tu sesión actual. No borra datos locales.', status: '→' },
              { setting: 'Borrar cuenta', desc: 'CUIDADO: los videos ya subidos siguen siendo propiedad de la compañía.', status: '⚠️' },
            ].map((item, i) => (
              <div key={i} className="flex items-center justify-between bg-gray-50 rounded-xl p-4 hover:bg-blue-50 transition-colors">
                <div>
                  <h4 className="font-semibold text-gray-900 text-sm">{item.setting}</h4>
                  <p className="text-xs text-gray-500 mt-0.5">{item.desc}</p>
                </div>
                <span className="text-xs font-mono bg-white px-2 py-1 rounded-lg border border-gray-200 text-gray-600">
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}
