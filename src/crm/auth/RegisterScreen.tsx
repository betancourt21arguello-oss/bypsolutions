import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../hooks/useAuth';
import SignatureCanvas from '../components/SignatureCanvas';
import { cn } from '../lib/utils';

const REGISTER_SECRET = 'open';

export default function RegisterScreen() {
  const { signUp, saveContract, loading, error } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState('');
  const [success, setSuccess] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);

  const hasAccess = () => {
    const params = new URLSearchParams(window.location.search);
    return params.get('register') === REGISTER_SECRET;
  };

  useEffect(() => {
    if (!hasAccess()) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  if (!hasAccess()) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setSuccess(false);

    if (!fullName.trim() || !email.trim() || !password.trim()) {
      setLocalError('Completa todos los campos.');
      return;
    }

    if (!acceptedTerms) {
      setLocalError('Debes aceptar los términos de la alianza comercial.');
      return;
    }

    if (!signature) {
      setLocalError('Debes firmar digitalmente para continuar.');
      return;
    }

    if (password !== confirmPassword) {
      setLocalError('Las contraseñas no coinciden.');
      return;
    }

    if (password.length < 6) {
      setLocalError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    const result = await signUp(fullName.trim(), email.trim(), password);
    if (result.ok) {
      await saveContract(signature);
      setSuccess(true);
      setFullName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setAcceptedTerms(false);
      setSignature(null);
      setTimeout(() => {
        window.history.replaceState({}, '', window.location.pathname);
      }, 2000);
    } else {
      setLocalError(result.error || 'Error al registrar.');
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-md bg-slate-800/80 backdrop-blur-xl border border-emerald-500/30 rounded-3xl p-8 shadow-2xl text-center"
        >
          <div className="text-5xl mb-4">✅</div>
          <h2 className="text-2xl font-bold text-white mb-2">Cuenta creada</h2>
          <p className="text-slate-400 text-sm">
            Tu cuenta ha sido registrada exitosamente. Ahora puedes iniciar sesión.
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-start justify-center p-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-slate-800/80 backdrop-blur-xl border border-slate-700/50 rounded-3xl shadow-2xl overflow-hidden"
      >
        <div className="p-6 pb-4 flex justify-center">
          <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP" className="h-10 w-auto" />
        </div>
        <div className="px-6 pb-2 text-center">
          <h2 className="text-xl font-bold text-white mb-1">
            Registro de Reclutadores
          </h2>
          <p className="text-slate-400 text-xs">
            Crea tu cuenta y firma la alianza comercial
          </p>
        </div>

        <div className="px-6 py-4">
          <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 max-h-48 overflow-y-auto mb-4">
            <p className="text-[11px] leading-relaxed text-slate-300 whitespace-pre-line">
              {`El presente documento establece los términos de la alianza comercial entre ByP Solutions y el Reclutador. Al aceptar, usted se vincula como colaborador independiente bajo las siguientes condiciones:

1. Objeto y Objetivo
El objetivo central del Reclutador es la atracción, filtrado y gestión de una célula activa de un mínimo de 20 agentes por mes (sin límite máximo) ("Entrenadores de IA"), asegurando obligatoriamente un mínimo promedio de 100 horas productivas mensuales por persona en su equipo. Si un agente causa baja, el Reclutador es responsable de reemplazarlo de inmediato para mantener la cuota y la media de rendimiento de la célula.

2. Estructura de Compensación (Pago Mes Vencido)
ByP Solutions realizará el pago íntegro de sus honorarios y bonificaciones. La compensación se estructura de la siguiente manera:

Salario Base: $200.00 USD mensuales fijos por concepto de gestión administrativa y supervisión de equipo.
Bono por Agente: $15.00 USD por cada agente de su cartera que complete el hito de 100 horas aprobadas en el mes.
Bono de Excelencia: $0.15 USD por cada hora productiva generada por su equipo que supere la meta grupal base de 100 horas por agente.
Bono de Célula Élite: $50.00 USD adicionales si el promedio de producción de toda su cartera es de 150 horas o más al cierre del mes.
3. Responsabilidades y Filtros
El Reclutador asume la plena responsabilidad de filtrar la calidad de entrada de su equipo:

Filtrado Técnico (Filtro Estricto): Asegurar que el 100% de los candidatos utilicen hardware compatible (iPhone 13+, Samsung S22+, Pixel 6+) y conexión a Internet de fibra óptica.
Gestión y Retención: Monitoreo diario de las horas de los agentes para garantizar el cumplimiento de la meta (aprox. 3.3 a 4 horas diarias por agente).
Integridad: Queda prohibida la introducción de identidades falsas, fraude, suplantación o manipulación de métricas. Cualquier intento de fraude será motivo de terminación inmediata de la alianza y retención de pagos pendientes.
4. Logística de Equipos
ByP Solutions facilitará los soportes de cabeza (headmounts) para los agentes. El Reclutador debe supervisar que, en caso de baja de un agente, el equipo sea recuperado y entregado al agente de reemplazo de manera diligente.

5. Acuerdo de Confidencialidad (NDA)
Toda la información referente a bases de datos, protocolos de IA, plataformas de subida, estrategias de ByP Solutions y detalles de la alianza con Empowerlink BPO es estrictamente confidencial. La divulgación no autorizada de estos procesos a terceros o su publicación en redes sociales constituye una violación grave del presente acuerdo, facultando a ByP Solutions a rescindir la alianza y ejercer las acciones legales correspondientes por daños y perjuicios.

6. Aceptación y Arranque
El Reclutador acepta que su ingreso es proporcional al rendimiento de su equipo y que el primer mes de gestión es una etapa de construcción de cartera (ramp-up), donde las metas y compensaciones se ajustarán según el crecimiento progresivo de su equipo activo.`}
            </p>
          </div>

          <label className="flex items-start gap-3 mb-4 cursor-pointer group">
            <div className="relative mt-0.5">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={e => setAcceptedTerms(e.target.checked)}
                className="peer sr-only"
              />
              <div className="w-5 h-5 rounded-md border-2 border-slate-600 peer-checked:border-indigo-500 peer-checked:bg-indigo-500 transition-all flex items-center justify-center">
                {acceptedTerms && (
                  <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </div>
            </div>
            <span className="text-xs text-slate-300 leading-relaxed group-hover:text-white transition-colors">
              Acepto los términos de esta alianza comercial, la estructura de pagos de ByP Solutions y las políticas de confidencialidad aquí descritas.
            </span>
          </label>

          <div className="mb-4">
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
              Firma Digital
            </label>
            <SignatureCanvas
              onSignatureChange={setSignature}
              width={400}
              height={160}
            />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                Nombre completo
              </label>
              <input
                type="text"
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-900/50 border border-slate-600 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                placeholder="Juan Pérez"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                Correo electrónico
              </label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-900/50 border border-slate-600 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                placeholder="tu@correo.com"
                autoComplete="email"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                Contraseña
              </label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-900/50 border border-slate-600 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                placeholder="Mínimo 6 caracteres"
                autoComplete="new-password"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                Confirmar contraseña
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-900/50 border border-slate-600 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                placeholder="Repite tu contraseña"
                autoComplete="new-password"
                required
              />
            </div>

            {(localError) && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs rounded-xl px-3 py-2"
              >
                {localError}
              </motion.div>
            )}

            {(error) && !localError && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs rounded-xl px-3 py-2"
              >
                {error}
              </motion.div>
            )}

            <button
              type="submit"
              disabled={loading}
              className={cn(
                'w-full h-11 rounded-xl font-bold text-white text-sm transition-all',
                'bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                'shadow-lg shadow-indigo-500/25'
              )}
            >
              {loading ? 'Creando cuenta...' : 'Firmar y Activar'}
            </button>
          </form>
        </div>

        <div className="px-6 py-4 text-center border-t border-slate-700/50">
          <a
            href={window.location.pathname}
            className="text-[11px] text-slate-500 hover:text-indigo-400 transition-colors"
          >
            ¿Ya tienes cuenta? Inicia sesión
          </a>
        </div>
      </motion.div>
    </div>
  );
}
