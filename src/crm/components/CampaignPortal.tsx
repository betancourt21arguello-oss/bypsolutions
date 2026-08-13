import { useState } from 'react';
import { motion } from 'framer-motion';
import { useCampaign } from '../hooks/useCampaign';
import { cn } from '../lib/utils';

export default function CampaignPortal() {
  const { setCampaign, loading } = useCampaign();
  const [campaignName, setCampaignName] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await setCampaign(campaignName);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al acceder a la campaña');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-slate-800/80 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-8 shadow-2xl"
      >
        <div className="flex justify-center mb-8">
          <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP" className="h-12 w-auto" />
        </div>
        <h2 className="text-2xl font-bold text-white text-center mb-1">
          Acceso Reclutadores
        </h2>
        <p className="text-slate-400 text-sm text-center mb-8">
          Ingresa el nombre de la campaña para continuar
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Nombre de la campaña</label>
            <input
              type="text"
              value={campaignName}
              onChange={e => setCampaignName(e.target.value)}
              className="w-full h-12 px-4 rounded-xl bg-slate-900/50 border border-slate-600 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
              placeholder="Ej: Campaña Verano 2026"
              required
            />
          </div>
          {error && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm rounded-xl px-4 py-3">
              {error}
            </motion.div>
          )}
          <button
            type="submit"
            disabled={loading}
            className={cn(
              'w-full h-12 rounded-xl font-bold text-white transition-all',
              'bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              'shadow-lg shadow-indigo-500/25'
            )}
          >
            {loading ? 'Cargando...' : 'Ingresar'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
