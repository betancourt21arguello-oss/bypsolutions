import { useState, useCallback } from 'react';
import { Search, AlertCircle, CheckCircle, Loader2, Shield } from 'lucide-react';
import { findRecruitByCedula, getEmpowerlinkRegistrationStatus, RecruitData, EmpowerlinkStatus } from '../../lib/supabaseClient.ts';
import { validateCedulaVE, formatCedulaVEData } from '../../lib/cedulaVE.ts';

interface Props {
  onNext: (data: { nacionalidad: 'V' | 'E'; cedula: string; recruit?: RecruitData; email?: string; cedulaVEData?: { fullName: string; estado: string; municipio: string; parroquia: string } }) => void;
  onGoToEmail: (cedula: string, nacionalidad: 'V' | 'E') => void;
  onError: (msg: string) => void;
  onBack?: () => void;
}

export default function Step0Cedula({ onNext, onGoToEmail, onError, onBack }: Props) {
  const [nacionalidad, setNacionalidad] = useState<'V' | 'E'>('V');
  const [cedula, setCedula] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<{
    type: 'none' | 'checking' | 'success' | 'error' | 'exists' | 'empowerlink-pending' | 'email-mismatch';
    message: string;
    recruit?: RecruitData;
    empowerlinkStatus?: EmpowerlinkStatus;
  } | null>(null);

  const cleanCedula = cedula.replace(/[^0-9]/g, '').slice(0, 8);

  const validate = useCallback(async () => {
    if (!cleanCedula || cleanCedula.length < 7) {
      onError('La cédula debe tener al menos 7 dígitos');
      return;
    }

    setIsValidating(true);
    setValidationResult({ type: 'checking', message: 'Verificando cédula...' });

    try {
      const recruit = await findRecruitByCedula(nacionalidad, cleanCedula);

      if (recruit) {
        const empowerlinkStatus = await getEmpowerlinkRegistrationStatus(recruit.id);

        if (empowerlinkStatus?.accountCreatedAt) {
          setValidationResult({
            type: 'error',
            message: 'Esta cédula ya completó el registro en EmpowerLink. Contacte a su supervisor.',
            recruit,
            empowerlinkStatus,
          });
          return;
        }

        setValidationResult({
          type: 'exists',
          message: '? Cédula encontrada. ' + (empowerlinkStatus?.emailSentAt ? 'Correo de confirmación enviado.' : 'Falta completar el registro en EmpowerLink.'),
          recruit,
          empowerlinkStatus: empowerlinkStatus ?? undefined,
        });
        return;
      }

      const cedulaVE = await validateCedulaVE(nacionalidad, cleanCedula);

      if (cedulaVE.success && cedulaVE.data) {
        const formatted = formatCedulaVEData(cedulaVE.data);
        setValidationResult({
          type: 'success',
          message: '? Cédula válida. ' + formatted.fullName,
        });
        onNext({ nacionalidad, cedula: cleanCedula, cedulaVEData: formatted });
      } else {
        setValidationResult({
          type: 'success',
          message: 'Cédula no encontrada en servicio externo. Puede continuar.',
        });
        onNext({ nacionalidad, cedula: cleanCedula });
      }
    } catch (err) {
      console.error('Error:', err);
      setValidationResult({ type: 'error', message: 'Error al verificar la cédula.' });
    } finally {
      setIsValidating(false);
    }
  }, [nacionalidad, cleanCedula, onNext, onError]);

  const handleContinue = useCallback(() => {
    if (validationResult?.type === 'exists' && validationResult.recruit) {
      if (validationResult.recruit.email) {
        onNext({ nacionalidad, cedula: cleanCedula, recruit: validationResult.recruit });
      } else {
        onGoToEmail(cleanCedula, nacionalidad);
      }
    } else if (validationResult?.type === 'success') {
      onGoToEmail(cleanCedula, nacionalidad);
    }
  }, [validationResult, onNext, onGoToEmail, nacionalidad, cleanCedula]);

  const isCedulaValid = cleanCedula.length >= 7;
  const canShowContinue = validationResult?.type === 'exists' || validationResult?.type === 'success';

  return (
    <div className='glass rounded-2xl p-6 fade-in max-w-md mx-auto'>
      {onBack && (
        <button onClick={onBack} className='btn-ghost text-sm mb-4'>
          ? Volver
        </button>
      )}
      <div className='text-center mb-6'>
        <div className='w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center mx-auto mb-4'>
          <Search className='w-8 h-8 text-rose-400' />
        </div>
        <h2 className='text-2xl font-bold'>Cédula de Identidad</h2>
        <p className='text-slate-400 mt-1'>Ingrese su documento para verificar su estado</p>
      </div>

      <div className='space-y-4'>
        <div className='flex gap-3'>
          <select
            value={nacionalidad}
            onChange={(e) => setNacionalidad(e.target.value as 'V' | 'E')}
            className='field-input w-20 text-center text-lg font-bold'
          >
            <option value='V'>V</option>
            <option value='E'>E</option>
          </select>
          <div className='field-input-wrap flex-1'>
            <input
              type='text'
              inputMode='numeric'
              value={cleanCedula}
              onChange={(e) => setCedula(e.target.value)}
              placeholder='12345678'
              className='field-input text-lg font-mono text-center'
              maxLength={8}
              disabled={isValidating}
            />
            <Search className='field-icon' style={{ right: '14px', left: 'auto' }} />
          </div>
        </div>

        <button
          onClick={validate}
          disabled={isValidating || !isCedulaValid}
          className='btn-primary w-full'
        >
          {isValidating ? (
            <>
              <Loader2 className='w-5 h-5 animate-spin' />
              Verificando...
            </>
          ) : (
            'Verificar cédula'
          )}
        </button>

        {validationResult && (
          <div className='p-4 rounded-xl'>
            <div className='flex items-start gap-3'>
              {validationResult.type === 'error' && <AlertCircle className='w-5 h-5 text-rose-400 mt-0.5' />}
              {validationResult.type === 'exists' && <CheckCircle className='w-5 h-5 text-blue-400 mt-0.5' />}
              {validationResult.type === 'success' && <CheckCircle className='w-5 h-5 text-green-400 mt-0.5' />}
              <p className='text-sm flex-1'>{validationResult.message}</p>
            </div>

            {validationResult.recruit && validationResult.type === 'exists' && (
              <div className='mt-3 p-3 rounded-lg bg-white/5 border border-slate-700/50'>
                <p className='text-xs text-slate-400'>Datos existentes:</p>
                <p className='font-medium'>{validationResult.recruit.full_name || 'Sin nombre'}</p>
                <p className='text-xs text-slate-400'>{validationResult.recruit.email || 'Sin email'}</p>
                {validationResult.empowerlinkStatus && (
                  <div className='mt-2 space-y-1'>
                    {validationResult.empowerlinkStatus.accountCreatedAt && (
                      <p className='text-xs text-green-400'>? Cuenta EmpowerLink creada</p>
                    )}
                    {!validationResult.empowerlinkStatus.accountCreatedAt && (
                      <p className='text-xs text-amber-400'>? Falta crear cuenta en EmpowerLink</p>
                    )}
                  </div>
                )}
              </div>
            )}

            {canShowContinue && (
              <button
                onClick={handleContinue}
                className='mt-3 w-full btn-primary text-sm py-2'
              >
                Continuar ?
              </button>
            )}
          </div>
        )}

        <div className='mt-6 text-center text-xs text-slate-500'>
          <Shield className='w-4 h-4 inline-block mr-1' />
          Sus datos están protegidos y encriptados
        </div>
      </div>
    </div>
  );
}
