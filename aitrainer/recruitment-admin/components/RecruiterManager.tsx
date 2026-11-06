import { useState } from "react";
import { useRecruiterManager } from "@/hooks/useRecruiterManager";

export default function RecruiterManager() {
  const { recruiters, loading, error, createRecruiter, updateRecruiter, deleteRecruiter, refetch } = useRecruiterManager();
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ full_name: "", email: "", team_capacity: 20, role: "recruiter" });
  const [result, setResult] = useState<{ ok: boolean; error?: string } | null>(null);

  const resetForm = () => {
    setForm({ full_name: "", email: "", team_capacity: 20, role: "recruiter" });
    setShowCreate(false);
    setEditingId(null);
    setResult(null);
  };

  const handleCreate = async () => {
    setResult(null);
    if (!form.full_name.trim() || !form.email.trim()) {
      setResult({ ok: false, error: "Nombre y email son obligatorios." });
      return;
    }
    const r = await createRecruiter(form.full_name, form.email, form.team_capacity, form.role);
    setResult(r);
    if (r.ok) {
      resetForm();
      await refetch();
    }
  };

  const handleUpdate = async (id: string) => {
    setResult(null);
    const r = await updateRecruiter(id, form);
    setResult(r);
    if (r.ok) {
      resetForm();
      await refetch();
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("¿Eliminar este reclutador? Se validará que no tenga agentes o recruits activos.")) return;
    setResult(null);
    const r = await deleteRecruiter(id);
    setResult(r);
    if (r.ok) {
      await refetch();
    }
  };

  const startEdit = (r: any) => {
    setForm({
      full_name: r.full_name,
      email: r.email,
      team_capacity: r.team_capacity,
      role: r.role || "recruiter",
    });
    setEditingId(r.id);
    setShowCreate(false);
    setResult(null);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white/80 border border-pastel-blue/40 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-pastel-text">Reclutadores</h2>
          <button onClick={() => { resetForm(); setShowCreate(true); }} className="btn btn-primary text-xs">
            + Nuevo Reclutador
          </button>
        </div>
        {error && (
          <div className="mb-4 p-4 rounded-xl text-sm" style={{ background: "rgba(192,38,78,0.12)", border: "1px solid rgba(192,38,78,0.3)", color: "var(--bad)" }}>
            {error}
          </div>
        )}
        {result?.error && (
          <div className="mb-4 p-4 rounded-xl text-sm" style={{ background: "rgba(192,38,78,0.12)", border: "1px solid rgba(192,38,78,0.3)", color: "var(--bad)" }}>
            {result.error}
          </div>
        )}
        {result?.ok && (
          <div className="mb-4 p-4 rounded-xl text-sm" style={{ background: "rgba(22,163,107,0.12)", border: "1px solid rgba(22,163,107,0.3)", color: "var(--good)" }}>
            Operación exitosa.
          </div>
        )}

        {(showCreate || editingId) && (
          <div className="mb-6 p-4 rounded-xl border border-pastel-blue/30 bg-pastel-sky/5">
            <h3 className="text-sm font-bold text-pastel-text mb-3">
              {editingId ? "Editar Reclutador" : "Nuevo Reclutador"}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="label block mb-1">Nombre</label>
                <input
                  className="field"
                  value={form.full_name}
                  onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                />
              </div>
              <div>
                <label className="label block mb-1">Email</label>
                <input
                  className="field"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />
              </div>
              <div>
                <label className="label block mb-1">Capacidad Equipo</label>
                <input
                  className="field"
                  type="number"
                  min={1}
                  value={form.team_capacity}
                  onChange={(e) => setForm((f) => ({ ...f, team_capacity: Number(e.target.value) }))}
                />
              </div>
              <div>
                <label className="label block mb-1">Rol</label>
                <select
                  className="field"
                  value={form.role}
                  onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                >
                  <option value="recruiter">Recruiter</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
            <div className="flex gap-3 mt-4">
              <button
                onClick={editingId ? () => handleUpdate(editingId) : handleCreate}
                disabled={loading}
                className="btn btn-primary"
              >
                {loading ? "Guardando..." : editingId ? "Actualizar" : "Crear"}
              </button>
              <button onClick={resetForm} className="btn btn-ghost">Cancelar</button>
            </div>
          </div>
        )}

        {loading && !showCreate && !editingId && (
          <div className="flex items-center justify-center py-8">
            <div className="w-8 h-8 border-4 border-pastel-blue border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        {!loading && recruiters.length === 0 && (
          <p className="text-pastel-muted text-sm text-center py-8">No hay reclutadores registrados.</p>
        )}
        <div className="space-y-3">
          {recruiters.map((r) => (
            <div key={r.id} className="p-4 rounded-xl border border-pastel-blue/30 bg-white/60 flex items-center gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-pastel-text font-bold text-sm">{r.full_name}</p>
                <p className="text-pastel-muted text-xs">{r.email}</p>
                <div className="flex gap-2 mt-1">
                  <span className="chip">{r.role}</span>
                  <span className="chip">Capacidad: {r.team_capacity}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => startEdit(r)} className="btn btn-ghost text-xs">Editar</button>
                <button
                  onClick={() => handleDelete(r.id)}
                  className="btn btn-ghost text-xs"
                  style={{ borderColor: "rgba(192,38,78,0.3)", color: "var(--bad)" }}
                >
                  Eliminar
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
