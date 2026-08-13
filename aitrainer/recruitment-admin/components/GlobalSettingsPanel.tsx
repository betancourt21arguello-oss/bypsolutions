import { useState } from "react";
import { useGlobalSettings } from "@/hooks/useGlobalSettings";
import { useMetrics } from "@/hooks/useMetrics";

export default function GlobalSettingsPanel() {
  const { settings, loading, error, updateTotalSpots, refetch } = useGlobalSettings();
  const { metrics } = useMetrics();
  const [editing, setEditing] = useState(false);
  const [newTotalSpots, setNewTotalSpots] = useState(settings?.total_spots ?? 100);
  const [saveResult, setSaveResult] = useState<{ ok: boolean; error?: string } | null>(null);

  const activeAgents = metrics?.active_agents ?? 0;
  const atRiskAgents = metrics?.at_risk_agents ?? 0;
  const minAllowed = activeAgents + atRiskAgents;

  const handleSave = async () => {
    setSaveResult(null);
    if (newTotalSpots < minAllowed) {
      const msg = `El total mínimo permitido es ${minAllowed} (activos + en riesgo).`;
      setSaveResult({ ok: false, error: msg });
      return;
    }
    const result = await updateTotalSpots(newTotalSpots);
    setSaveResult(result);
    if (result.ok) {
      setEditing(false);
      await refetch();
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white/80 border border-pastel-blue/40 rounded-2xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-pastel-text mb-4">Configuración Global</h2>
        {error && (
          <div className="mb-4 p-4 rounded-xl text-sm" style={{ background: "rgba(192,38,78,0.12)", border: "1px solid rgba(192,38,78,0.3)", color: "var(--bad)" }}>
            {error}
          </div>
        )}
        {saveResult?.error && (
          <div className="mb-4 p-4 rounded-xl text-sm" style={{ background: "rgba(192,38,78,0.12)", border: "1px solid rgba(192,38,78,0.3)", color: "var(--bad)" }}>
            {saveResult.error}
          </div>
        )}
        {saveResult?.ok && (
          <div className="mb-4 p-4 rounded-xl text-sm" style={{ background: "rgba(22,163,107,0.12)", border: "1px solid rgba(22,163,107,0.3)", color: "var(--good)" }}>
            Configuración actualizada correctamente.
          </div>
        )}
        <div className="space-y-4">
          <div>
            <label className="label block mb-1">Total de Plazas</label>
            {editing ? (
              <div className="flex items-center gap-3">
                <input
                  className="field max-w-[200px]"
                  type="number"
                  min={minAllowed}
                  value={newTotalSpots}
                  onChange={(e) => setNewTotalSpots(Number(e.target.value))}
                />
                <button
                  onClick={handleSave}
                  disabled={loading}
                  className="btn btn-primary"
                >
                  {loading ? "Guardando..." : "Guardar"}
                </button>
                <button
                  onClick={() => {
                    setEditing(false);
                    setNewTotalSpots(settings?.total_spots ?? 100);
                    setSaveResult(null);
                  }}
                  className="btn btn-ghost"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <span className="text-2xl font-black text-pastel-text">{settings?.total_spots ?? "-"}</span>
                <button
                  onClick={() => {
                    setNewTotalSpots(settings?.total_spots ?? 100);
                    setEditing(true);
                    setSaveResult(null);
                  }}
                  className="btn btn-ghost text-xs"
                >
                  Editar
                </button>
              </div>
            )}
          </div>
          <div className="text-xs text-pastel-muted">
            Agentes activos: {activeAgents} | En riesgo: {atRiskAgents} | Mínimo permitido: {minAllowed}
          </div>
        </div>
      </div>
    </div>
  );
}
