import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const mosaicImages = [
  'https://images.pexels.com/photos/20952757/pexels-photo-20952757.png?auto=compress&cs=tinysrgb&dpr=1&fit=crop&h=300&w=300',
  'https://images.pexels.com/photos/36573009/pexels-photo-36573009.jpeg?auto=compress&cs=tinysrgb&dpr=1&fit=crop&h=300&w=300',
  'https://images.pexels.com/photos/37552794/pexels-photo-37552794.jpeg?auto=compress&cs=tinysrgb&dpr=1&fit=crop&h=300&w=300',
  'https://images.pexels.com/photos/33447163/pexels-photo-33447163.jpeg?auto=compress&cs=tinysrgb&dpr=1&fit=crop&h=300&w=300',
  'https://images.pexels.com/photos/31149584/pexels-photo-31149584.jpeg?auto=compress&cs=tinysrgb&dpr=1&fit=crop&h=300&w=300',
  'https://images.pexels.com/photos/34299334/pexels-photo-34299334.jpeg?auto=compress&cs=tinysrgb&dpr=1&fit=crop&h=300&w=300',
];

interface ScreenProps {
  onAdvance: () => void;
}

interface Screen {
  title: string;
  tag: string;
  content: (props: ScreenProps) => React.ReactNode;
}

const screens: Screen[] = [
  {
    title: 'Bienvenida',
    tag: 'Paso 1',
    content: ({ onAdvance }) => (
      <div className="h-full bg-gray-900 flex flex-col">
        <div className="px-3 pt-1 pb-2">
          <h3 className="text-white text-lg font-bold">Minute.</h3>
        </div>
        <div className="flex-1 grid grid-cols-2 gap-0.5 px-2">
          {mosaicImages.map((src, i) => (
            <div key={i} className="overflow-hidden rounded-sm">
              <img src={src} alt="" className="w-full h-full object-cover" style={{ aspectRatio: '1/1' }} />
            </div>
          ))}
        </div>
        <div className="p-4 text-center bg-gradient-to-t from-black via-black/90 to-transparent -mt-10 pt-10">
          <p className="text-gray-300 text-[11px] mb-3 leading-snug">
            Captura tus tareas diarias y gana dinero por hacer tu día a día. Tú tienes el control total de cómo, dónde y cuándo grabas.
          </p>
          <button
            onClick={onAdvance}
            className="bg-white rounded-full py-2.5 px-6 text-sm font-semibold text-gray-900 w-full active:scale-95 transition-transform"
          >
            comenzar
          </button>
        </div>
      </div>
    ),
  },
  {
    title: 'Cómo Funciona',
    tag: 'Paso 2',
    content: ({ onAdvance }) => (
      <div className="h-full bg-gray-900 flex flex-col p-5">
        <h3 className="text-white text-lg font-bold mb-1">M.</h3>
        <p className="text-gray-400 text-sm mb-6">Cómo funciona.</p>
        <div className="space-y-3 flex-1">
          {[
            { title: 'Tareas reales. Dinero real.', desc: 'Cocinar, limpiar, doblar ropa — lo que ya haces. Pagado por minuto.' },
            { title: 'Colócate y olvídate.', desc: 'Ponte el mount de cabeza o conecta tu cámara y empieza a trabajar.' },
            { title: 'Totalmente flexible.', desc: 'Graba cuando quieras y sube directamente por Wi-Fi.' },
          ].map((item, i) => (
            <div key={i} className="bg-gray-800 rounded-xl p-3">
              <h4 className="text-white font-semibold text-sm">{item.title}</h4>
              <p className="text-gray-400 text-xs">{item.desc}</p>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-center gap-1 mb-2 mt-4">
          {[0,1,2,3,4].map(i => (
            <div key={i} className={`w-1.5 h-1.5 rounded-full ${i === 1 ? 'bg-white' : 'bg-gray-600'}`} />
          ))}
        </div>
        <button
          onClick={onAdvance}
          className="bg-gray-700 rounded-full py-2 text-center text-white text-sm font-medium active:scale-95 transition-transform"
        >
          Siguiente
        </button>
      </div>
    ),
  },
  {
    title: 'Reglas de la Casa',
    tag: 'Paso 3',
    content: ({ onAdvance }) => (
      <div className="h-full bg-gray-900 flex flex-col p-5 overflow-hidden">
        <h3 className="text-white text-lg font-bold mb-1">M.</h3>
        <p className="text-gray-400 text-sm mb-3">Reglas importantes de la casa.</p>
        <div className="bg-gray-800 rounded-xl p-3 mb-3">
          <div className="flex items-center gap-1 mb-2">
            <div className="w-4 h-4 rounded-full bg-green-500 flex items-center justify-center text-white text-[8px]">✓</div>
            <span className="text-green-400 text-xs font-bold">SÍ HACER</span>
          </div>
          <div className="space-y-1">
            {['Pide permiso antes de grabar a alguien', 'Graba en tu residencia privada', 'También en espacios exteriores privados'].map((r, i) => (
              <p key={i} className="text-gray-300 text-[10px] flex items-center gap-1">
                <span className="text-green-400">✓</span> {r}
              </p>
            ))}
          </div>
        </div>
        <p className="text-red-400 text-xs font-bold mb-2">NO GRABAR</p>
        <div className="grid grid-cols-3 gap-1 mb-3">
          {['Personas', 'Niños', 'Pantallas', 'Correo', 'Placas', 'Tarjetas'].map((item, i) => (
            <div key={i} className="bg-gray-800 rounded-lg p-1.5 text-center">
              <div className="text-red-400 text-lg">🚫</div>
              <p className="text-gray-400 text-[8px]">{item}</p>
            </div>
          ))}
        </div>
        <div className="space-y-1 mt-auto mb-2">
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 border border-gray-500 rounded-sm bg-white/10" />
            <span className="text-gray-400 text-[9px]">Acepto los Términos de Uso</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 border border-gray-500 rounded-sm bg-white/10" />
            <span className="text-gray-400 text-[9px]">Acepto la Política de Privacidad</span>
          </div>
        </div>
        <button
          onClick={onAdvance}
          className="bg-gray-700 rounded-full py-2 text-center text-white text-sm font-medium active:scale-95 transition-transform"
        >
          Aceptar
        </button>
      </div>
    ),
  },
  {
    title: 'Crear Cuenta',
    tag: 'Paso 4',
    content: ({ onAdvance }) => (
      <div className="h-full bg-gray-900 flex flex-col p-5">
        <h3 className="text-white text-lg font-bold mb-1">M.</h3>
        <p className="text-gray-400 text-sm mb-6">Crear cuenta.</p>
        <div className="space-y-3 flex-1">
          <div>
            <label className="text-gray-400 text-[10px]">Código de invitación</label>
            <div className="bg-gray-800 rounded-lg px-3 py-2 text-gray-300 text-xs mt-1">MN-4F7K-2210</div>
          </div>
          <div>
            <label className="text-gray-400 text-[10px]">Correo del trabajo</label>
            <div className="bg-gray-800 rounded-lg px-3 py-2 text-gray-300 text-xs mt-1">agente@empowerlinkbpo.com</div>
          </div>
          <div>
            <label className="text-gray-400 text-[10px]">Contraseña</label>
            <div className="bg-gray-800 rounded-lg px-3 py-2 text-gray-500 text-xs mt-1">••••••••</div>
          </div>
          <div>
            <label className="text-gray-400 text-[10px]">Confirmar contraseña</label>
            <div className="bg-gray-800 rounded-lg px-3 py-2 text-gray-500 text-xs mt-1">••••••••</div>
          </div>
        </div>
        <button
          onClick={onAdvance}
          className="bg-white rounded-full py-2 text-center text-gray-900 text-sm font-semibold active:scale-95 transition-transform"
        >
          Crear cuenta
        </button>
        <p className="text-gray-500 text-[10px] text-center mt-2">reconstruida · textos del código de la app</p>
      </div>
    ),
  },
  {
    title: 'Inicio',
    tag: 'Paso 5',
    content: () => (
      <div className="h-full bg-gray-50 flex flex-col p-4">
        <div className="flex items-center justify-between mb-4">
          <span className="text-gray-400 text-sm">☰</span>
          <span className="font-semibold text-gray-900 text-sm">Inicio</span>
          <span className="text-gray-400 text-sm">📊</span>
        </div>
        <div className="grid grid-cols-2 gap-2 mb-3">
          <div className="bg-white rounded-xl p-3 border border-gray-100">
            <p className="text-[10px] text-gray-400">HOY</p>
            <p className="text-xl font-bold text-gray-900">0s</p>
            <p className="text-[10px] text-gray-400">0 sesiones</p>
          </div>
          <div className="bg-white rounded-xl p-3 border border-gray-100">
            <p className="text-[10px] text-gray-400">PENDIENTE</p>
            <p className="text-xl font-bold text-gray-900">0m</p>
          </div>
        </div>
        <div className="flex gap-2 mb-3">
          <div className="bg-white rounded-xl p-2 border border-gray-100 flex-1 text-center">
            <p className="text-[10px] text-gray-400">TAREAS</p>
            <div className="w-5 h-5 bg-blue-500 rounded-md mx-auto flex items-center justify-center text-white text-[8px] font-bold">4</div>
          </div>
          <div className="bg-white rounded-xl p-2 border border-gray-100 flex-1 text-center">
            <p className="text-[10px] text-gray-400">PUNTAJE</p>
            <p className="text-sm font-bold text-gray-400">N/D</p>
          </div>
        </div>
        <div className="flex gap-2 mb-4 overflow-hidden">
          {['Bricolaje 7%', 'General 9%', 'Lavandería'].map((cat, i) => (
            <div key={i} className="bg-white rounded-xl p-2 border border-gray-100 min-w-[80px]">
              <p className="text-[10px] font-semibold text-gray-700">{cat.split(' ')[0]}</p>
              <div className="w-full bg-gray-100 rounded-full h-1 mt-1">
                <div className="bg-blue-500 h-1 rounded-full" style={{ width: `${(i + 1) * 7}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="flex-1" />
        <div className="text-center">
          <div className="w-16 h-16 bg-blue-500 rounded-full mx-auto flex items-center justify-center shadow-lg shadow-blue-200">
            <span className="text-white text-2xl">▶</span>
          </div>
          <p className="text-xs text-gray-500 mt-2">Iniciar Nueva Grabación</p>
        </div>
      </div>
    ),
  },
];

export default function PhoneMockup() {
  const [currentScreen, setCurrentScreen] = useState(0);

  const prev = () => setCurrentScreen(s => Math.max(0, s - 1));
  const next = () => setCurrentScreen(s => Math.min(screens.length - 1, s + 1));

  return (
    <div className="flex flex-col items-center">
      {/* Phone Frame */}
      <div className="relative w-64 h-[500px] bg-black rounded-[2.5rem] border-4 border-gray-800 shadow-2xl overflow-hidden">
        {/* Notch */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-24 h-5 bg-black rounded-b-2xl z-10" />
        
        {/* Screen */}
        <div className="absolute inset-1 rounded-[2rem] overflow-hidden bg-gray-900">
          <div className="pt-6 h-full">
            {screens[currentScreen].content({ onAdvance: next })}
          </div>
        </div>

        {/* Home indicator */}
        <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-24 h-1 bg-gray-600 rounded-full" />
      </div>

      {/* Controls */}
      <div className="flex items-center gap-4 mt-4">
        <button
          onClick={prev}
          disabled={currentScreen === 0}
          className="p-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          <ChevronLeft className="w-5 h-5 text-gray-600" />
        </button>
        
        <div className="text-center">
          <div className="text-xs text-blue-600 font-medium">{screens[currentScreen].tag}</div>
          <div className="text-sm font-semibold text-gray-900">{screens[currentScreen].title}</div>
        </div>

        <button
          onClick={next}
          disabled={currentScreen === screens.length - 1}
          className="p-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          <ChevronRight className="w-5 h-5 text-gray-600" />
        </button>
      </div>

      <p className="text-xs text-gray-400 mt-2 text-center max-w-[16rem]">
        Toca los botones dentro de la pantalla o usa las flechas para navegar
      </p>

      {/* Dots */}
      <div className="flex items-center gap-2 mt-3">
        {screens.map((_, i) => (
          <button
            key={i}
            onClick={() => setCurrentScreen(i)}
            className={`w-2 h-2 rounded-full transition-all ${
              i === currentScreen ? 'bg-blue-600 w-4' : 'bg-gray-300 hover:bg-gray-400'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
