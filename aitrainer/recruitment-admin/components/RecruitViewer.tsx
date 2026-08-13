import { useState } from "react";
import { useRecruitViewer } from "@/hooks/useRecruitViewer";

export default function RecruitViewer() {
  const { recruits, loading, error, filters, setFilters, approveRecruit, rejectRecruit, refetch } = useRecruitViewer();
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);

  const filteredRecruits = recruits.filter((r) => {
    if (filters.status && r.status !== filters.status) return false;
    if (filters.recruiter && r.recruiter_id !== filters.recruiter) return false;
    if (filters.search) {
      const s = filters.search.toLowerCase();
      return r.full_name?.toLowerCase().includes(s) || r.email?.toLowerCase().includes(s);
    }
    return true;
  });

  const handleReject = async (recruitId: string) => {
    setRejectingId(recruitId);
    const result = await rejectRecruit(recruitId, rejectReason || "Rechazado por admin");
    setRejectingId(null);
    setRejectReason("");
    if (result.ok) {
      await refetch();
    }
  };

  const handleApprove = async (recruitId: string) => {
    const result = await approveRecruit(recruitId);
    if (result.ok) {
      await refetch();
    }
  };

  const detailRecruit = recruits.find((r) => r.id === detailId);

  return (
    <div className="space-y-6">
      <div className="bg-white/80 border border-pastel-blue/40 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-pastel-text">Todos los Recruits</h2>
        </div>
        {error && (
          <div className="mb-4 p-4 rounded-xl text-sm" style={{ background: "rgba(192,38,78,0.12)", border: "1px solid rgba(192,38,78,0.3)", color: "var(--bad)" }}>
            {error}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <input
            className="field max-w-[200px]"
            type="text"
            placeholder="Buscar..."
            value={filters.search}
            onChange={(e) => setFilters({ search: e.target.value })}
          />
          <select
            className="field max-w-[160px]"
            value={filters.status}
            onChange={(e) => setFilters({ status: e.target.value })}
          >
            <option value="">Todos los status</option>
            <option value="new">new</option>
            <option value="approved">approved</option>
            <option value="rejected">rejected</option>
            <option value="in_progress">in_progress</option>
          </select>
          <button onClick={refetch} className="btn btn-ghost text-xs">Actualizar</button>
        </div>
        {loading && (
          <div className="flex items-center justify-center py-8">
            <div className="w-8 h-8 border-4 border-pastel-blue border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        {!loading && filteredRecruits.length === 0 && (
          <p className="text-pastel-muted text-sm text-center py-8">No se encontraron recruits.</p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-pastel-muted text-[10px] uppercase tracking-wider">
                <th className="p-2">Nombre</th>
                <th className="p-2">Email</th>
                <th className="p-2">Device</th>
                <th className="p-2">Status</th>
                <th className="p-2">Score</th>
                <th className="p-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecruits.map((r) => (
                <tr key={r.id} className="border-t border-pastel-blue/20 hover:bg-pastel-sky/5">
                  <td className="p-2 text-pastel-text font-medium">{r.full_name}</td>
                  <td className="p-2 text-pastel-muted">{r.email}</td>
                  <td className="p-2 text-pastel-muted">{r.phone_model}</td>
                  <td className="p-2"><span className="chip">{r.status}</span></td>
                  <td className="p-2 text-pastel-muted">{r.score_test ?? "-"}</td>
                  <td className="p-2">
                    <div className="flex gap-2">
                      <button onClick={() => setDetailId(r.id)} className="btn btn-ghost text-xs">Ver</button>
                      {r.status === "new" && (
                        <button onClick={() => handleApprove(r.id)} className="btn btn-primary text-xs">Aprobar</button>
                      )}
                      {(r.status === "new" || r.status === "in_progress") && (
                        <button
                          onClick={() => setRejectingId(r.id)}
                          className="btn btn-ghost text-xs"
                          style={{ borderColor: "rgba(192,38,78,0.3)", color: "var(--bad)" }}
                        >
                          Rechazar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {rejectingId && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="glass rounded-2xl p-6 w-full max-w-md">
            <h3 className="text-lg font-bold text-pastel-text mb-4">Rechazar Recruit</h3>
            <textarea
              className="field mb-4"
              rows={3}
              placeholder="Razón del rechazo..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            <div className="flex gap-3">
              <button
                onClick={() => handleReject(rejectingId)}
                className="btn btn-primary"
                style={{ borderColor: "rgba(192,38,78,0.3)" }}
              >
                Confirmar Rechazo
              </button>
              <button
                onClick={() => { setRejectingId(null); setRejectReason(""); }}
                className="btn btn-ghost"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {detailId && detailRecruit && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="glass rounded-2xl p-6 w-full max-w-lg max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-pastel-text">Detalle del Recruit</h3>
              <button onClick={() => setDetailId(null)} className="btn btn-ghost text-xs">Cerrar</button>
            </div>
            <div className="space-y-2 text-sm">
              {Object.entries(detailRecruit).map(([key, value]) => (
                <div key={key} className="flex justify-between border-b border-pastel-blue/20 pb-1">
                  <span className="text-pastel-muted font-medium">{key}</span>
                  <span className="text-pastel-text">{value ?? "-"}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
