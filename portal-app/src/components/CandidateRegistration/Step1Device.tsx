import { useState } from 'react';
import { Smartphone, ArrowLeft, Loader2 } from 'lucide-react';
import { detectEquipo, verificarSeleccion, mensajeBloqueo, type DeviceDetection, type PhoneChoice, type EquipoVeredicto } from '../../device-check.ts';

interface Props {
  onNext: (data: { brand: string; detectedModel: string; platform: string; source: string; verification: string }) => void;
  onError: (msg: string) => void;
  onBack: () => void;
}

export default function Step1Device({ onNext, onError, onBack }: Props) {
  const [accepted, setAccepted] = useState(false);
  const [deviceBrand, setDeviceBrand] = useState<PhoneChoice | ''>('');
  const [deviceDetection, setDeviceDetection] = useState<{ detection: DeviceDetection; verdict: EquipoVeredicto } | null>(null);
  const [deviceChecking, setDeviceChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDeviceChoice = async (choice: PhoneChoice) => {
    setDeviceChecking(true);
    setError(null);
    const detection = await detectEquipo();
    const verdict = verificarSeleccion(choice, detection);
    setDeviceDetection({ detection, verdict });

    if (verdict.veredicto !== 'ok') {
      setError(mensajeBloqueo(choice, verdict));
      setDeviceChecking(false);
      return;
    }

    setDeviceBrand(choice);
    setDeviceChecking(false);
  };

  const handleContinue = () => {
    if (!accepted) {
      onError('Debe confirmar que usa el dispositivo de trabajo');
      return;
    }
    if (!deviceBrand) {
      onError('Seleccione el tipo de dispositivo');
      return;
    }
    if (deviceDetection?.verdict.verificacion === 'bloqueado') {
      onError('Este dispositivo no cumple con los requisitos mínimos');
      return;
    }

    onNext({
      brand: deviceBrand,
      detectedModel: deviceDetection?.detection.modelo || '',
      platform: deviceDetection?.detection.plataforma || '',
      source: deviceDetection?.detection.fuente || '',
      verification: deviceDetection?.verdict.verificacion || 'no_verificable',
    });
  };

  return (
    <div className='glass rounded-2xl p-6 fade-in max-w-md mx-auto'>
      <button onClick={onBack} className='btn-ghost text-sm mb-4'>
        <ArrowLeft className='w-4 h-4' /> Volver
      </button>

      <div className='text-center mb-6'>
        <div className='w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center mx-auto mb-4'>
          <Smartphone className='w-8 h-8 text-rose-400' />
        </div>
        <h2 className='text-2xl font-bold'>Aviso de Dispositivo</h2>
        <p className='text-slate-400 mt-1'>
          Este formulario debe completarse desde el dispositivo que usará para trabajar
        </p>
      </div>

      <div className='space-y-3'>
        <label className='flex items-start gap-3 p-4 rounded-xl cursor-pointer transition-colors border border-slate-700/50'>
          <input
            type='checkbox'
            checked={accepted}
            onChange={(e) => {
              setAccepted(e.target.checked);
              if (!e.target.checked) setError('Debe completar este formulario desde el dispositivo que usará para trabajar');
            }}
            className='mt-1 h-5 w-5 accent-rose-500'
          />
          <span className='text-sm font-medium'>
            Sí, estoy utilizando el dispositivo que planeo utilizar en mi jornada de trabajo.
          </span>
        </label>
      </div>

      {accepted && (
        <div className='mt-5 space-y-4 fade-in'>
          {!deviceBrand && (
            <div className='grid gap-3 sm:grid-cols-3'>
              {([
                ['iphone', 'iPhone 12+', '??'],
                ['samsung', 'Galaxy S21+', '??'],
                ['pixel', 'Google Pixel 6+', '??'],
              ] as const).map(([choice, label, icon]) => (
                <button
                  key={choice}
                  type='button'
                  disabled={deviceChecking}
                  onClick={() => handleDeviceChoice(choice as PhoneChoice)}
                  className='card-select text-center py-4 text-sm font-semibold disabled:opacity-60'
                >
                  <span className='block text-2xl'>{icon}</span>
                  <span className='mt-1 block'>{label}</span>
                </button>
              ))}
            </div>
          )}
          {deviceChecking && (
            <p className='text-center text-sm text-slate-400'>Verificando su equipo…</p>
          )}
          {deviceBrand && (
            <p className='text-center text-sm font-semibold text-green-400'>
              Equipo verificado: {deviceDetection?.detection.modelo || 'detectado'}
            </p>
          )}
        </div>
      )}

      {error && (
        <div className='mt-4 p-4 rounded-xl text-sm bg-rose-500/10 border border-rose-500/30 text-rose-300'>
          {error}
        </div>
      )}

      <button
        onClick={handleContinue}
        disabled={!accepted || !deviceBrand || deviceChecking}
        className='btn-primary w-full mt-6'
      >
        {deviceChecking ? (
          <>
            <Loader2 className='w-5 h-5 animate-spin' />
            Verificando...
          </>
        ) : (
          'Continuar ?'
        )}
      </button>
    </div>
  );
}
