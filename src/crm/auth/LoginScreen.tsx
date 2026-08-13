import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../hooks/useAuth';
import { cn } from '../lib/utils';

export default function LoginScreen() {
  const { signIn, loading, error } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (error) setLocalError(error);
  }, [error]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');

    if (!email.trim() || !password.trim()) {
      setLocalError('Ingresa tu correo y contraseña.');
      return;
    }

    const result = await signIn(email.trim(), password);
    if (!result.ok) {
      setLocalError(result.error || 'Error al iniciar sesión.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-pastel-bg via-pastel-blue/20 to-pastel-bg flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-white/90 backdrop-blur-xl border border-pastel-blue/40 rounded-3xl p-8 shadow-xl shadow-pastel-blue/10"
      >
        <div className="flex justify-center mb-8">
          <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP" className="h-12 w-auto" />
        </div>
        <h2 className="text-2xl font-bold text-pastel-text text-center mb-1">
          Acceso Reclutadores
        </h2>
        <p className="text-pastel-muted text-sm text-center mb-8">
          Ingresa tus credenciales para continuar
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-pastel-text uppercase tracking-wider mb-2">
              Correo electrónico
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full h-12 px-4 rounded-xl bg-pastel-bg border border-pastel-blue/40 text-pastel-text placeholder-pastel-muted focus:outline-none focus:border-pastel-blue focus:ring-2 focus:ring-pastel-blue/20 transition-all"
              placeholder="tu@correo.com"
              autoComplete="email"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-pastel-text uppercase tracking-wider mb-2">
              Contraseña
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full h-12 px-4 rounded-xl bg-pastel-bg border border-pastel-blue/40 text-pastel-text placeholder-pastel-muted focus:outline-none focus:border-pastel-blue focus:ring-2 focus:ring-pastel-blue/20 transition-all"
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </div>

          {(localError) && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-pastel-rose/20 border border-pastel-rose/40 text-pastel-rose text-sm rounded-xl px-4 py-3"
            >
              {localError}
            </motion.div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={cn(
              'w-full h-12 rounded-xl font-bold text-white transition-all',
              'bg-gradient-to-r from-pastel-sky to-pastel-blue hover:from-pastel-cyan hover:to-pastel-sky',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              'shadow-lg shadow-pastel-blue/25'
            )}
          >
            {loading ? 'Conectando...' : 'Ingresar'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <a
            href="?register=byp_secret_2024"
            className="text-xs text-pastel-muted hover:text-pastel-blue transition-colors"
          >
            ¿No tienes cuenta? Regístrate
          </a>
        </div>
      </motion.div>
    </div>
  );
}