import { useState, useCallback } from 'react';
import logoUrl from '../../assets/logo.png';
import Step0Cedula from './Step0Cedula';
import Step0Email from './Step0Email';
import Step1Device from './Step1Device';
import Step2PersonalData from './Step2PersonalData';
import Step3Success from './Step3Success';

type Step = 'cedula' | 'email' | 'device' | 'personal' | 'success';

interface RecruitData {
  id: string;
  full_name: string | null;
  id_number: string | null;
  email: string | null;
  whatsapp: string | null;
  birth_date: string | null;
  address: string | null;
  estado: string | null;
  municipio: string | null;
  parroquia: string | null;
  zoom_office: string | null;
  empowerlink_consent_accepted: boolean | null;
  empowerlink_commitment_accepted: boolean | null;
  empowerlink_registration_status: string | null;
  empowerlink_account_created_at: string | null;
  empowerlink_email_sent_at: string | null;
  empowerlink_registration_started_at: string | null;
  empowerlink_registration_attempts: number | null;
  empowerlink_registration_error: string | null;
  empowerlink_registration_org: string | null;
}

export default function CandidateRegistration({ onBackToLogin }: { onBackToLogin?: () => void } = {}) {
  const [step, setStep] = useState<Step>('cedula');
  const [error, setError] = useState<string | null>(null);
  const [cedulaData, setCedulaData] = useState<{ nacionalidad: 'V' | 'E'; cedula: string; recruit?: RecruitData; email?: string } | null>(null);
  const [personalDataId, setPersonalDataId] = useState<string | null>(null);

  const handleCedulaNext = useCallback((data: { nacionalidad: 'V' | 'E'; cedula: string; recruit?: RecruitData; email?: string; cedulaVEData?: { fullName: string; estado: string; municipio: string; parroquia: string } }) => {
    setCedulaData(data);
    if (data.recruit) {
      if (data.recruit.email) {
        setStep('personal');
        setPersonalDataId(data.recruit.id);
      } else {
        setStep('email');
      }
    } else {
      setStep('email');
    }
  }, []);

  const handleEmailNext = useCallback((data: { email: string; recruit?: RecruitData; recruitId?: string }) => {
    setCedulaData((prev) => (prev ? { ...prev, email: data.email } : prev));
    if (data.recruit) {
      setStep('personal');
      setPersonalDataId(data.recruit.id);
    } else if (data.recruitId) {
      // El RPC devuelve el id del pendiente (o del recluta existente). Hay que
      // conservarlo: sin el, el paso de datos personales no puede guardar y el
      // candidato reintenta el formulario, generando referidos duplicados.
      setPersonalDataId(data.recruitId);
      setStep('device');
    } else if (cedulaData) {
      setStep('device');
    }
  }, [cedulaData]);

  const handleDeviceNext = useCallback((_data: { brand: string; detectedModel: string; platform: string; source: string; verification: string }) => {
    setStep('personal');
  }, []);

  const handlePersonalComplete = useCallback((recruitId: string) => {
    setPersonalDataId(recruitId);
    setStep('success');
  }, []);

  return (
    <div className='min-h-screen bg-slate-50 py-8 px-4'>
      <div className='max-w-md mx-auto'>
        {onBackToLogin && (
          <button onClick={onBackToLogin} className='mb-4 text-sm text-slate-500 hover:text-slate-700'>
            ? Volver al inicio de sesión
          </button>
        )}
        <div className='text-center mb-8'>
          <img src={logoUrl} alt='ByP Solutions' className='mx-auto h-14 w-auto mb-4' />
          <h1 className='text-3xl font-bold text-slate-900'>ByP Solutions</h1>
          <p className='text-slate-500 mt-2'>Registro de Candidatos</p>
          <div className='mt-4 flex items-center justify-center gap-2'>
            {(['cedula', 'email', 'device', 'personal'] as Step[]).map((s, i) => {
              const stepsOrder: Step[] = ['cedula', 'email', 'device', 'personal', 'success'];
              const isActive = stepsOrder.indexOf(step) >= stepsOrder.indexOf(s);
              const isCurrent = step === s;
              return (
                <div key={s} className={`flex items-center gap-2 ${isCurrent ? 'bg-blue-50' : ''}`}>
                  <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${isActive ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'}`}>{i + 1}</span>
                  <span className='hidden sm:inline text-xs'>{s === 'cedula' ? 'Cédula' : s === 'email' ? 'Email' : s === 'device' ? 'Dispositivo' : 'Datos'}</span>
                </div>
              );
            })}
          </div>
        </div>

        {error && (
          <div className='mb-6 p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-sm' role='alert'>
            {error}
          </div>
        )}

        {step === 'cedula' && <Step0Cedula onNext={handleCedulaNext} onGoToEmail={() => setStep('email')} onError={setError} />}
        {step === 'email' && cedulaData && <Step0Email 
          nacionalidad={cedulaData.nacionalidad} 
          cedula={cedulaData.cedula} 
          onNext={handleEmailNext} 
          onBack={() => setStep('cedula')} 
          onError={setError} 
        />}
        {step === 'device' && cedulaData && <Step1Device 
          onNext={handleDeviceNext} 
          onError={setError}
          onBack={() => setStep('email')}
        />}
        {step === 'personal' && personalDataId && cedulaData && <Step2PersonalData 
          recruitId={personalDataId} 
          cedula={cedulaData.cedula}
          nacionalidad={cedulaData.nacionalidad}
          email={cedulaData.recruit?.email || cedulaData.email || ''}
          onComplete={handlePersonalComplete}
          onError={setError}
          onBack={() => setStep('device')}
        />}
        {step === 'success' && personalDataId && <Step3Success recruitId={personalDataId} onBack={() => setStep('personal')} />}
      </div>
    </div>
  );
}
