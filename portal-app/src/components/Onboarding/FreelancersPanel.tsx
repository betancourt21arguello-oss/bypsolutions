import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  asignarSupervisor,
  fetchFreelancers,
  fetchSupervisores,
  whatsappUrl,
  type FreelancerLead,
  type Supervisor,
} from '../../lib/comodatoPool';
import { showToast } from '../../lib/empowerlinkActions';

function fechaCorta(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Freelancers con headmount propio. No entran al pool: el admin los asigna
 * manualmente a un supervisor, que los ve en su onboarding.
 */
export function FreelancersPanel() {
  const [freelancers, setFreelancers] = useState<FreelancerLead[]>([]);
  const [supervisores, setSupervisores] = useState<Supervisor[]>([]);
  const [elegido, setElegido] = useState<Record<string, string>>({});
  const [cargando, setCargando] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    try {
      const [f, s] = await Promise.all([fetchFreelancers(), fetchSupervisores()]);
      setFreelancers(f);
      setSupervisores(s);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los freelancers');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function asignar(f: FreelancerLead) {
    const supervisorId = elegido[f.id];
    if (!supervisorId) return;
    setBusyId(f.id);
    try {
      await asignarSupervisor(f.id, supervisorId);
      showToast(`${f.nombre} asignado`, 'success');
      await cargar();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo asignar', 'error');
    } finally {
      setBusyId(null);
    }
  }

  const etiquetaSupervisor = (id: string | null) =>
    supervisores.find((s) => s.id === id)?.etiqueta ?? 'Sin asignar';

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">Freelancers con headmount propio</h2>
          <p className="text-sm text-slate-500">
            No entran al pool. Asigna a cada uno a un supervisor para que lo active desde su onboarding.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void cargar()}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" /> Actualizar
        </button>
      </div>

      {error && <p className="rounded-lg border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

      {cargando ? (
        <p className="text-sm text-slate-500">Cargando freelancers.</p>
      ) : freelancers.length === 0 ? (
        <p className="text-sm text-slate-500">No hay freelancers con headmount propio.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Agente</th>
                <th className="px-4 py-3">Entorno</th>
                <th className="px-4 py-3">Registro</th>
                <th className="px-4 py-3">Supervisor actual</th>
                <th className="px-4 py-3">Asignar a</th>
              </tr>
            </thead>
            <tbody>
              {freelancers.map((f) => (
                <tr key={f.id} className="border-b border-slate-100 last:border-0">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-800">{f.nombre}</p>
                    <p className="text-xs text-slate-500">C.I. {f.cedula}</p>
                    <a href={whatsappUrl(f.telefono)} target="_blank" rel="noopener noreferrer" className="text-xs text-emerald-700 hover:underline">
                      WhatsApp · {f.telefono}
                    </a>
                  </td>
                  <td className="px-4 py-3 capitalize text-slate-600">{f.entorno}</td>
                  <td className="px-4 py-3 text-slate-600">{fechaCorta(f.creado_at)}</td>
                  <td className="px-4 py-3 text-slate-600">{etiquetaSupervisor(f.supervisor_id)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <select
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                        value={elegido[f.id] ?? f.supervisor_id ?? ''}
                        onChange={(e) => setElegido((prev) => ({ ...prev, [f.id]: e.target.value }))}
                        disabled={busyId === f.id}
                      >
                        <option value="">Elige un supervisor</option>
                        {supervisores.map((s) => (
                          <option key={s.id} value={s.id}>{s.etiqueta}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void asignar(f)}
                        disabled={!elegido[f.id] || busyId === f.id}
                        className="rounded-lg bg-slate-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
                      >
                        {busyId === f.id ? 'Asignando.' : 'Asignar'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
