import { useState } from "react";
import { usePoolManager } from "@/hooks/usePoolManager";
import { fetchRecruiters } from "@/lib/supabase";

export default function PoolManager() {
  const { pool, loading, error, assignToRecruiter, updateStatus, refetch } = usePoolManager();
  const [recruiters, setRecruiters] = useState<any[]>([]);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [selectedRecruiter, setSelectedRecruiter] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");

  const loadRecruiters = async () => {
    const { data, error: fetchError } = await fetchRecruiters();
    if (!fetchError && data) {
      setRecruiters(data);
    }
  };

  useState(() => {
    loadRecruiters();
  });

  const filteredPool = pool.filter((r) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      r.full_name?.toLowerCase().includes(s) ||
      r.email?.toLowerCase().includes(s) ||
      r.phone_model?.toLowerCase().includes(s)
    );
  });

  const handleAssign = async (recruitId: string) => {
    const recruiterId = selectedRecruiter[recruitId];
    if (!recruiterId) return;
    setAssigningId(recruitId);
    const result = await assignToRecruiter(recruitId, recruiterId);
    setAssigningId(null);
    if (result.ok) {
      await refetch();
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white/80 border border-pastel-blue/40 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-pastel-text">Pool de Leads</h2>
          <input
            className="field max-w-xs"
            type="text"
            placeholder="Buscar por nombre, email o device..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {error && (
          <div className="mb-4 p-4 rounded-xl text-sm" style={{ background: "rgba(192,38,78,0.12)", border: "1px solid rgba(192,38,78,0.3)", color: "var(--bad)" }}>
            {error}
          </div>
        )}
        {loading && (
          <div className="flex items-center justify-center py-8">
            <div className="w-8 h-8 border-4 border-pastel-blue border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        {!loading && filteredPool.length === 0 && (
          <p className="text-pastel-muted text-sm text-center py-8">No hay leads en el pool.</p>
        )}
        <div className="space-y-3">
          {filteredPool.map((recruit) => (
            <div key={recruit.id} className="p-4 rounded-xl border border-pastel-blue/30 bg-white/60 flex items-center gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-pastel-text font-bold text-sm truncate">{recruit.full_name}</p>
                <p className="text-pastel-muted text-xs">{recruit.email} · {recruit.phone_model}</p>
                <span className="chip mt-1">{recruit.status}</span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  className="field max-w-[180px]"
                  value={selectedRecruiter[recruit.id] || ""}
                  onChange={(e) => setSelectedRecruiter((prev) => ({ ...prev, [recruit.id]: e.target.value }))}
                >
                  <option value="">Asignar a...</option>
                  {recruiters.map((r) => (
                    <option key={r.id} value={r.id}>{r.full_name}</option>
                  ))}
                </select>
                <button
                  onClick={() => handleAssign(recruit.id)}
                  disabled={!selectedRecruiter[recruit.id] || assigningId === recruit.id}
                  className="btn btn-primary text-xs"
                >
                  {assigningId === recruit.id ? "..." : "Asignar"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
