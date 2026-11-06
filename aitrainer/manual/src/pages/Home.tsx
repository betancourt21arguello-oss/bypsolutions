import { Link } from 'react-router-dom';
import {
  BookOpen, Users, Building2, AlertTriangle, HelpCircle,
  Calculator, CheckSquare, ArrowRight, Zap, Shield, Clock, Target,
  Smartphone, Wifi, Camera, Play
} from 'lucide-react';

const features = [
  {
    icon: BookOpen,
    title: 'Manual de la App',
    desc: 'Registro, grabación, funciones y recorrido completo por Minute.',
    path: '/manual',
    color: 'from-blue-400 to-blue-600',
    bg: 'bg-blue-50',
  },
  {
    icon: Users,
    title: 'Protocolo Hogares (B2C)',
    desc: 'Guía para grabar 8h diarias desde casa. Tips, motivación y 160h/mes.',
    path: '/hogares',
    color: 'from-emerald-400 to-emerald-600',
    bg: 'bg-emerald-50',
  },
  {
    icon: Building2,
    title: 'Protocolo Empresas (B2B)',
    desc: '10+ sectores con PMI e ISO 45001. Construcción, restaurantes, hoteles y más.',
    path: '/empresas',
    color: 'from-purple-400 to-purple-600',
    bg: 'bg-purple-50',
  },
  {
    icon: AlertTriangle,
    title: 'Solución de Problemas',
    desc: 'Solución a problemas reales: mensajes de error, clips perdidos, subidas.',
    path: '/problemas',
    color: 'from-amber-400 to-amber-600',
    bg: 'bg-amber-50',
  },
  {
    icon: HelpCircle,
    title: 'Preguntas Frecuentes',
    desc: 'Pagos, límites, derechos, privacidad y todas las dudas comunes.',
    path: '/faq',
    color: 'from-sky-400 to-sky-600',
    bg: 'bg-sky-50',
  },
  {
    icon: Calculator,
    title: 'Calculadora de Horas',
    desc: 'Planifica tus minutos diarios y calcula tu meta mensual.',
    path: '/calculadora',
    color: 'from-pink-400 to-pink-600',
    bg: 'bg-pink-50',
  },
  {
    icon: CheckSquare,
    title: 'Lista de Verificación',
    desc: 'Lista interactiva para no olvidar nada antes, durante y después del turno.',
    path: '/checklist',
    color: 'from-teal-400 to-teal-600',
    bg: 'bg-teal-50',
  },
];

const stats = [
  { icon: Clock, value: '160h', label: 'Meta mensual', color: 'text-blue-600' },
  { icon: Target, value: '8h', label: 'Meta diaria', color: 'text-emerald-600' },
  { icon: Camera, value: '16-20', label: 'Clips por día', color: 'text-purple-600' },
  { icon: Zap, value: '25-30', label: 'Min por clip', color: 'text-amber-600' },
];

export default function Home() {
  return (
    <div className="pb-20 lg:pb-8">
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50" />
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-200/20 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-purple-200/20 rounded-full blur-3xl" />
        
        <div className="relative max-w-7xl mx-auto px-4 py-12 lg:py-20">
          <div className="grid lg:grid-cols-2 gap-8 items-center">
            <div className="animate-fade-in-up">
              <div className="inline-flex items-center gap-2 bg-white/80 backdrop-blur-sm rounded-full px-4 py-2 mb-6 border border-blue-100">
                <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                <span className="text-sm text-gray-600 font-medium">Portal Educativo Minute · v1.22.0</span>
              </div>
              
              <h1 className="text-4xl lg:text-5xl font-bold text-gray-900 leading-tight mb-4">
                Graba. Sube. <br />
                <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                  Genera ingresos.
                </span>
              </h1>
              
              <p className="text-lg text-gray-600 mb-8 max-w-lg">
                Manual completo para maximizar tus horas con Minute.
                Protocolos PMI e ISO 45001 para hogares y empresas.
                Todo lo que necesitas para llegar a <strong>160 horas mensuales</strong>.
              </p>
              
              <div className="flex flex-wrap gap-3">
                <Link
                  to="/manual"
                  className="inline-flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-2xl font-semibold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 hover:shadow-xl hover:shadow-blue-300"
                >
                  <Play className="w-5 h-5" />
                  Empezar el Manual
                </Link>
                <Link
                  to="/hogares"
                  className="inline-flex items-center gap-2 bg-white text-gray-700 px-6 py-3 rounded-2xl font-semibold hover:bg-gray-50 transition-all border border-gray-200"
                >
                  Protocolo Hogares
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 gap-4 animate-fade-in-up animation-delay-200">
              {stats.map((stat, i) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={i}
                    className="bg-white/80 backdrop-blur-sm rounded-2xl p-5 border border-blue-100/50 hover:shadow-lg transition-all hover:-translate-y-1"
                  >
                    <Icon className={`w-8 h-8 ${stat.color} mb-3`} />
                    <div className="text-3xl font-bold text-gray-900">{stat.value}</div>
                    <div className="text-sm text-gray-500 mt-1">{stat.label}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* How Minute Works */}
      <section className="max-w-7xl mx-auto px-4 py-12">
        <div className="text-center mb-10">
          <h2 className="text-2xl lg:text-3xl font-bold text-gray-900 mb-3">¿Cómo funciona Minute?</h2>
          <p className="text-gray-500 max-w-2xl mx-auto">Tres pasos simples basados en la app oficial de Baker Data LLC</p>
        </div>
        
        <div className="grid md:grid-cols-3 gap-6">
          {[
            { icon: Smartphone, title: 'Tareas reales. Dinero real.', desc: 'Cocinar, limpiar, doblar ropa — lo que ya haces. Pagado por minuto.', step: '01' },
            { icon: Camera, title: 'Colócate y olvídate.', desc: 'Ponte el mount de cabeza o conecta tu cámara y empieza a trabajar.', step: '02' },
            { icon: Wifi, title: 'Totalmente flexible.', desc: 'Graba cuando quieras y sube directamente por Wi-Fi.', step: '03' },
          ].map((item, i) => {
            const Icon = item.icon;
            return (
              <div key={i} className="relative bg-white rounded-2xl p-6 border border-blue-100/50 hover:shadow-lg transition-all group">
                <div className="absolute top-4 right-4 text-4xl font-bold text-blue-100 group-hover:text-blue-200 transition-colors">
                  {item.step}
                </div>
                <div className="w-12 h-12 rounded-2xl bg-blue-50 flex items-center justify-center mb-4">
                  <Icon className="w-6 h-6 text-blue-600" />
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-2">{item.title}</h3>
                <p className="text-sm text-gray-500">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quick Access Cards */}
      <section className="max-w-7xl mx-auto px-4 py-8">
        <div className="text-center mb-10">
          <h2 className="text-2xl lg:text-3xl font-bold text-gray-900 mb-3">Todo en un solo lugar</h2>
          <p className="text-gray-500">Explora cada sección del portal educativo</p>
        </div>
        
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {features.map((feat, i) => {
            const Icon = feat.icon;
            return (
              <Link
                key={feat.path}
                to={feat.path}
                className={`group relative bg-white rounded-2xl p-5 border border-blue-100/30 hover:shadow-xl transition-all hover:-translate-y-1 animate-fade-in-up`}
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <div className={`w-11 h-11 rounded-xl ${feat.bg} flex items-center justify-center mb-3`}>
                  <Icon className="w-5 h-5 text-gray-700" />
                </div>
                <h3 className="font-semibold text-gray-800 mb-1">{feat.title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{feat.desc}</p>
                <ArrowRight className="absolute top-5 right-5 w-4 h-4 text-gray-300 group-hover:text-blue-500 group-hover:translate-x-1 transition-all" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Safety Banner */}
      <section className="max-w-7xl mx-auto px-4 py-8">
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-3xl p-8 lg:p-12 text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-white/5 rounded-full translate-y-1/2 -translate-x-1/2" />
          
          <div className="relative grid lg:grid-cols-2 gap-8 items-center">
            <div>
              <Shield className="w-10 h-10 mb-4 text-blue-200" />
              <h3 className="text-2xl font-bold mb-3">Seguridad y Consentimiento Primero</h3>
              <p className="text-blue-100 leading-relaxed">
                Todos los protocolos siguen el marco PMI (5 fases de proyecto) e ISO 45001 
                (identificación de peligros → evaluación de riesgos → controles jerárquicos). 
                El consentimiento es obligatorio y el veto es absoluto.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                '🚫 No grabar personas sin consentimiento',
                '🚫 No grabar niños',
                '🚫 No grabar pantallas ni contraseñas',
                '🚫 No grabar documentos ni correo',
                '🚫 No grabar placas de autos',
                '🚫 No grabar tarjetas e IDs',
              ].map((rule, i) => (
                <div key={i} className="bg-white/10 backdrop-blur-sm rounded-xl px-3 py-2 text-sm">
                  {rule}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Key Rules */}
      <section className="max-w-7xl mx-auto px-4 py-8 mb-8">
        <div className="bg-white rounded-2xl border border-blue-100/50 p-6 lg:p-8">
          <h3 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-500" />
            8 Reglas de Oro para el Éxito
          </h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { emoji: '💡', title: 'Luz primero', desc: 'Prueba 30s con la vista previa de video antes de cada bloque' },
              { emoji: '📱', title: 'Mount firme', desc: 'La protección de "boca abajo" descarta clips' },
              { emoji: '⏰', title: 'Alarma c/30 min', desc: 'La falla silenciosa es el enemigo #1' },
              { emoji: '🔋', title: 'Espacio y batería', desc: '≥ 10 GB y power bank siempre conectado' },
              { emoji: '📋', title: 'Respeta el rango', desc: 'Ni bajo el mínimo ni sobre el máximo de cada ficha' },
              { emoji: '☕', title: 'Descansos sin cámara', desc: 'Obligatorio por política y por ti' },
              { emoji: '📶', title: 'Wi-Fi al cierre', desc: 'El turno termina en "Sincronizado ✓"' },
              { emoji: '📝', title: 'Bitácora diaria', desc: 'Tu comprobante de pago y horas trabajadas' },
            ].map((rule, i) => (
              <div key={i} className="bg-gray-50 rounded-xl p-4 hover:bg-blue-50 transition-colors">
                <div className="text-2xl mb-2">{rule.emoji}</div>
                <h4 className="font-semibold text-gray-800 text-sm mb-1">{rule.title}</h4>
                <p className="text-xs text-gray-500">{rule.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
