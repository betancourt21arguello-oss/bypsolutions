import { useState } from 'react';
import { AlertCircle, ArrowRight, Check, Loader2 } from 'lucide-react';
import type { Relacionar } from '../lib/relacionar';
import { mensajeDeError } from '../lib/utils';

function fecha(value: string) {
  return new Intl.DateTimeFormat('es', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Caracas',
  }).format(new Date(value));
}

/**
 * Cuentas de Minute creadas con sufijo desde /aitrainer/create-account. El
 * botón solo quita el caso de la lista: el vínculo ya se hizo al crear la cuenta.
 */
export function RelacionarPanel({ relacionar }: { relacionar: Relacionar }) {
  const { casos, cargando, error, marcar } = relacionar;
  const [guardando, setGuardando] = useState<string | null>(null);
  const [errorMarcar, setErrorMarcar] = useState('');

  const alMarcar = async (id: string) => {
    setGuardando(id);
    setErrorMarcar('');
    try {
      await marcar(id);
    } catch (e: unknown) {
      setErrorMarcar(mensajeDeError(e, 'No se pudo marcar el caso.'));
    } finally {
      setGuardando(null);
    }
  };

  const mensaje = errorMarcar || (error ? mensajeDeError(error, 'No se pudieron cargar los casos.') : '');

  return (
    <section className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
      {mensaje && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {mensaje}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-4">
          <h2 className="font-bold text-slate-900">Cuentas por relacionar</h2>
          <p className="text-xs text-slate-500">
            Creadas en /aitrainer/create-account. Al marcarlas salen de esta lista; no cambia nada más.
          </p>
        </div>

        {cargando ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando casos…
          </div>
        ) : casos.length === 0 ? (
          !mensaje && <div className="p-10 text-center text-sm text-slate-500">No hay cuentas pendientes por relacionar.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {casos.map((caso) => (
              <article key={caso.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="break-all text-slate-500">{caso.email_base}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-label="cuenta nueva" />
                    <span className="break-all font-bold text-slate-900">{caso.email_nuevo}</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {caso.org}
                    {caso.org_titulo ? ` (${caso.org_titulo})` : ''} · {fecha(caso.created_at)}
                  </p>
                  {caso.podio_agent ? (
                    <p className="mt-1 text-xs font-semibold text-emerald-700">Vinculada a {caso.podio_agent}</p>
                  ) : (
                    <p className="mt-1 text-xs font-semibold text-amber-700">
                      Sin vínculo: asigna el alias Podio de {caso.email_base} en Roster y esta cuenta se vincula sola.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void alMarcar(caso.id)}
                  disabled={guardando === caso.id}
                  aria-label={`Marcar ${caso.email_nuevo} como relacionado`}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-50"
                >
                  {guardando === caso.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Relacionado
                </button>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
