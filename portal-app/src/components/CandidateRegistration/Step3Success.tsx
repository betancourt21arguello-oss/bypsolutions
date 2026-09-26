import { useState, useEffect } from 'react';
import { Copy, ExternalLink } from 'lucide-react';

interface Props {
  recruitId: string;
  onBack?: () => void;
}

export default function Step3Success({ recruitId: _recruitId, onBack }: Props) {
  const [saved, setSaved] = useState(false);
  const [empowerlinkUrl, _setEmpowerlinkUrl] = useState('https://app.empowerlinkbpo.com/validacion.html?org=EQUIPO-DANIELA');

  useEffect(() => {
    const timer = setTimeout(() => setSaved(true), 600);
    return () => clearTimeout(timer);
  }, []);

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(empowerlinkUrl);
    } catch {
      // Clipboard not available
    }
  };

  return (
    <div className='glass rounded-2xl p-8 text-center fade-in max-w-md mx-auto'>
      <div className='text-5xl mb-4'>?</div>
      <h2 className='text-xl font-bold mb-2'>¡Todo listo!</h2>
      <p className='text-sm mb-6 text-slate-400'>
        Tu solicitud quedó registrada. Ahora debes completar tu registro en EmpowerLink para crear tu cuenta.
      </p>

      <div className='mb-6 p-4 rounded-xl bg-rose-400/10 border border-rose-400/20 text-left'>
        <p className='text-sm font-medium mb-2'>Siguiente paso:</p>
        <p className='text-xs text-slate-400 mb-3'>
          Abre el siguiente enlace en tu navegador para crear tu cuenta de EmpowerLink:
        </p>
        <div className='flex items-center gap-2'>
          <input
            type='text'
            value={empowerlinkUrl}
            readOnly
            className='field-input text-xs flex-1'
          />
          <button
            onClick={copyToClipboard}
            className='btn-ghost text-xs px-3'
            title='Copiar enlace'
          >
            <Copy className='w-4 h-4' />
          </button>
        </div>
        <a
          href={empowerlinkUrl}
          target='_blank'
          rel='noreferrer'
          className='btn-primary mt-3 w-full text-sm'
        >
          Abrir EmpowerLink <ExternalLink className='w-4 h-4' />
        </a>
      </div>

      <div className='space-y-2 text-xs text-slate-500'>
        <p>?? <strong>Importante:</strong></p>
        <ul className='list-disc list-inside space-y-1'>
          <li>Guarda este enlace para acceder a tu cuenta</li>
          <li>Completa el formulario de registro en EmpowerLink</li>
          <li>Revisa tu correo para confirmar la cuenta</li>
          <li>Completa la capacitación, examen y firma</li>
        </ul>
      </div>

      {saved && (
        <p className='text-xs text-green-400 mt-4'>
          ? Tu solicitud ha sido registrada exitosamente
        </p>
      )}

      {onBack && (
        <button onClick={onBack} className='btn-ghost mt-4 text-xs'>
          Volver al formulario
        </button>
      )}
    </div>
  );
}
