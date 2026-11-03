import { useState, useCallback, useEffect } from 'react';
import { Mail, AlertCircle, CheckCircle, Loader2, ArrowLeft } from 'lucide-react';
import { findRecruitByEmail, createRecruitInitial, getEmpowerlinkRegistrationStatus, RecruitData, EmpowerlinkStatus } from '../../lib/supabaseClient.ts';

interface Props {
  nacionalidad: 'V' | 'E';
  cedula: string;
  onNext: (data: { email: string; recruit?: RecruitData; recruitId?: string }) => void;
  onBack: () => void;
  onError: (msg: string) => void;
}

export default function Step0Email({ nacionalidad, cedula, onNext, onBack, onError }: Props) {
  const [email, setEmail] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [result, setResult] = useState<{
    type: 'none' | 'checking' | 'success' | 'exists' | 'error' | 'mismatch';
    message: string;
    recruit?: RecruitData;
    empowerlinkStatus?: EmpowerlinkStatus;
  } | null>(null);

  // Leer parametros de referencia de la URL: ?referido=<uuid>&reclutador=<alias>
  const [referido, setReferido] = useState<string | null>(null);
  const [reclutador, setReclutador] = useState<string | null>(null);

  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const r = q.get('referido');
      const rec = q.get('reclutador');
      if (r) setReferido(r);
      if (rec) setReclutador(rec);
    } catch {
      // Ignorar si no se puede leer la URL
    }
  }, []);

  const validateEmail = useCallback(async () => {
    const emailTrimmed = email.trim().toLowerCase();
    if (!emailTrimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      onError('Ingrese un correo válido');
      return;
    }

    setIsValidating(true);
    setResult({ type: 'checking', message: 'Verificando correo...' });

    try {
      const recruit = await findRecruitByEmail(emailTrimmed);

      if (recruit) {
        const existingCedula = recruit.id_number?.split('-')[1] || '';
        const existingNac = recruit.id_number?.split('-')[0] as 'V' | 'E' | undefined;

        if (existingCedula === cedula && existingNac === nacionalidad) {
          const empowerlinkStatus = await getEmpowerlinkRegistrationStatus(recruit.id);
          setResult({
            type: 'exists',
            message: '? Este correo ya está registrado con su cédula.',
            recruit,
            empowerlinkStatus: empowerlinkStatus ?? undefined,
          });
          setTimeout(() => onNext({ email: emailTrimmed, recruit }), 600);
        } else {
          setResult({
            type: 'mismatch',
            message: 'Este correo está asociado a otra cédula. Contacte a su supervisor.',
            recruit,
          });
        }
      } else {
        const recruitId = await createRecruitInitial({
          nacionalidad,
          cedula,
          email: emailTrimmed,
          referido,
          reclutador,
        });

        if (recruitId) {
          setResult({
            type: 'success',
            message: '? Correo registrado. Continuando...',
          });
          setTimeout(() => onNext({ email: emailTrimmed, recruitId }), 600);
        } else {
          throw new Error('No se pudo crear el registro');
        }
      }
    } catch (err) {
      console.error('Error:', err);
      setResult({ type: 'error', message: 'Error al verificar el correo.' });
    } finally {
      setIsValidating(false);
    }
  }, [email, cedula, nacionalidad, onNext, onError, referido, reclutador]);

  const handleContinue = useCallback(() => {
    if (result?.type === 'exists' && result.recruit) {
      onNext({ email, recruit: result.recruit });
    }
  }, [result, onNext, email]);

  const canContinue = result?.type === 'exists' && result.recruit;

  return (
    <div className='glass rounded-2xl p-6 fade-in max-w-md mx-auto'>
      <button onClick={onBack} className='btn-ghost text-sm mb-4'>
        <ArrowLeft className='w-4 h-4' /> Volver
      </button>

      <div className='text-center mb-6'>
        <div className='w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center mx-auto mb-4'>
          <Mail className='w-8 h-8 text-rose-400' />
        </div>
        <h2 className='text-2xl font-bold'>Correo electrónico</h2>
        <p className='text-slate-400 mt-1'>
          Su cédula <span className='font-mono text-rose-300'>{nacionalidad}-{cedula}</span> no está registrada.
        </p>
        <p className='text-slate-500 text-sm mt-2'>Ingrese su correo para continuar</p>
      </div>

      <div className='space-y-4'>
        <div className='field-input-wrap'>
          <input
            type='email'
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder='tu@correo.com'
            className='field-input text-center text-lg'
            autoComplete='email'
            disabled={isValidating}
          />
          <Mail className='field-icon' />
        </div>

        <button
          onClick={validateEmail}
          disabled={isValidating || !email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)}
          className='btn-primary w-full'
        >
          {isValidating ? (
            <>
              <Loader2 className='w-5 h-5 animate-spin' />
              Verificando...
            </>
          ) : (
            'Verificar correo'
          )}
        </button>

        {result && (
          <div className='p-4 rounded-xl'>
            <div className='flex items-start gap-3'>
              {(result.type === 'error' || result.type === 'mismatch') && (
                <AlertCircle className='w-5 h-5 text-rose-400 mt-0.5' />
              )}
              {(result.type === 'success' || result.type === 'exists') && (
                <CheckCircle className='w-5 h-5 text-green-400 mt-0.5' />
              )}
              <p className='text-sm flex-1'>{result.message}</p>
            </div>

            {result.recruit && result.type === 'exists' && (
              <div className='mt-3 p-3 rounded-lg bg-white/5 border border-slate-700/50'>
                <p className='text-xs text-slate-400'>Datos existentes:</p>
                <p className='font-medium'>{result.recruit.full_name || 'Sin nombre'}</p>
                <p className='text-xs text-slate-400'>{result.recruit.email || 'Sin email'}</p>
                {result.empowerlinkStatus && (
                  <div className='mt-2 space-y-1'>
                    {result.empowerlinkStatus.accountCreatedAt && (
                      <p className='text-xs text-green-400'>? Cuenta EmpowerLink creada</p>
                    )}
                    {!result.empowerlinkStatus.accountCreatedAt && (
                      <p className='text-xs text-amber-400'>? Falta crear cuenta en EmpowerLink</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {canContinue && (
          <button onClick={handleContinue} className='btn-primary w-full text-sm py-2'>
            Continuar
          </button>
        )}
      </div>
    </div>
  );
}
