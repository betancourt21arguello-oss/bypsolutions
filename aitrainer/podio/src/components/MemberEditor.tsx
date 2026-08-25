import { useState, useEffect } from "react";
import { X, Plus, Edit2, Trash2, Check, User, Shield, Award, Flag } from "lucide-react";
import { EquipoMember } from "../types";

interface MemberEditorProps {
  isOpen: boolean;
  onClose: () => void;
  member: EquipoMember | null; // If null, we are adding a new member
  onSave: (member: EquipoMember) => Promise<void>;
  onDelete?: (nombre: string) => Promise<void>;
  existingSupervisors: string[];
}

export default function MemberEditor({
  isOpen,
  onClose,
  member,
  onSave,
  onDelete,
  existingSupervisors
}: MemberEditorProps) {
  const [nombre, setNombre] = useState("");
  const [horasAprobadas, setHorasAprobadas] = useState("0");
  const [noAprobadas, setNoAprobadas] = useState("0");
  const [supervisor, setSupervisor] = useState("");
  const [flag, setFlag] = useState("⚡");
  const [suppervisotId, setSuppervisotId] = useState("");
  
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync state when member changes
  useEffect(() => {
    if (member) {
      setNombre(member.nombre);
      setHorasAprobadas(member.horas_aprobadas || "0");
      setNoAprobadas(member.no_aprobadas || "0");
      setSupervisor(member.supervisor || "");
      setFlag(member.flag || "⚡");
      setSuppervisotId(member.suppervisot_id || "");
    } else {
      setNombre("");
      setHorasAprobadas("0");
      setNoAprobadas("0");
      setSupervisor(existingSupervisors[0] || "Sofia Varela");
      setFlag("⚡");
      setSuppervisotId("");
    }
    setError(null);
  }, [member, isOpen, existingSupervisors]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) {
      setError("El nombre es requerido.");
      return;
    }

    setSaving(true);
    setError(null);

    // Generate a pseudo-uuid or clean id if suppervisot_id is empty
    let cleanSupervisorId = suppervisotId;
    if (!cleanSupervisorId) {
      // Create a deterministic or standard format supervisor id
      cleanSupervisorId = "sup-" + Math.floor(Math.random() * 1000).toString().padStart(3, "0");
    }

    const payload: EquipoMember = {
      nombre: nombre.trim(),
      horas_aprobadas: horasAprobadas || "0",
      no_aprobadas: noAprobadas || "0",
      supervisor: supervisor.trim() || null,
      flag: flag.trim() || "⚡",
      suppervisot_id: cleanSupervisorId,
      updated_at: new Date().toISOString()
    };

    try {
      await onSave(payload);
      onClose();
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Ocurrió un error al guardar el miembro.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!member || !onDelete) return;
    if (!confirm(`¿Estás seguro de que deseas eliminar a ${member.nombre} del equipo?`)) return;

    setDeleting(true);
    setError(null);

    try {
      await onDelete(member.nombre);
      onClose();
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Ocurrió un error al eliminar.");
    } finally {
      setDeleting(false);
    }
  };

  const handleSelectFlag = (emoji: string) => {
    setFlag(emoji);
  };

  const quickFlags = ["⚡", "🏆", "🌟", "🔥", "🎯", "🚀", "👑", "🇲🇽", "🇪🇸", "🇨🇷", "🇯🇵", "🇫🇷", "🇮🇪", "🇺🇸", "🇨🇴", "🇦🇷", "🇨🇱", "🇵🇪"];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/75 backdrop-blur-sm animate-fade-in p-4">
      {/* Click outside to close */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Drawer */}
      <div className="relative w-full max-w-md h-full max-h-[92vh] md:max-h-screen overflow-y-auto rounded-2xl md:rounded-r-none md:rounded-l-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl text-zinc-100 flex flex-col justify-between animate-slide-in">
        
        {/* Glow Decor */}
        <div className="absolute -top-12 -right-12 h-36 w-36 rounded-full bg-violet-600/10 blur-2xl pointer-events-none" />

        <div>
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-zinc-900 mb-6">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-violet-950/50 border border-violet-800/40 rounded-lg text-violet-400">
                {member ? <Edit2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </div>
              <div>
                <h3 className="text-base font-bold tracking-tight">
                  {member ? "Editar Miembro de Equipo" : "Agregar Nuevo Miembro"}
                </h3>
                <p className="text-[11px] text-zinc-500">
                  {member ? "Modifica los registros de productividad" : "Registra a un nuevo integrante del equipo"}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-zinc-900 text-zinc-400 hover:text-zinc-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Error Message */}
            {error && (
              <div className="p-3 bg-red-950/20 border border-red-900/30 text-red-400 text-xs rounded-xl">
                {error}
              </div>
            )}

            {/* Name */}
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-1 flex items-center gap-1 font-mono">
                <User className="w-3 h-3 text-violet-400" /> Nombre Completo
              </label>
              <input
                type="text"
                placeholder="Ej. Sofia Varela"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                disabled={!!member} // Nombre is the Primary Key, locked when editing
                className="w-full bg-zinc-900/50 border border-zinc-800 rounded-xl px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-650 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-all disabled:opacity-50 disabled:bg-zinc-900/10"
              />
              {member && (
                <span className="text-[10px] text-zinc-500 mt-1 block font-mono">
                  * El nombre sirve como identificador único y no se puede editar.
                </span>
              )}
            </div>

            {/* Approved Hours & Non-Approved Hours */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-1 flex items-center gap-1 font-mono">
                  <Award className="w-3 h-3 text-emerald-400" /> Horas Aprobadas
                </label>
                <input
                  type="text"
                  placeholder="Ej. 120.5"
                  value={horasAprobadas}
                  onChange={(e) => setHorasAprobadas(e.target.value)}
                  className="w-full bg-zinc-900/50 border border-zinc-800 rounded-xl px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-650 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-all font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-1 flex items-center gap-1 font-mono">
                  <X className="w-3 h-3 text-red-400" /> No Aprobadas
                </label>
                <input
                  type="text"
                  placeholder="Ej. 4.0"
                  value={noAprobadas}
                  onChange={(e) => setNoAprobadas(e.target.value)}
                  className="w-full bg-zinc-900/50 border border-zinc-800 rounded-xl px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-650 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-all font-mono"
                />
              </div>
            </div>

            {/* Supervisor Name */}
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-1 flex items-center gap-1 font-mono">
                <Shield className="w-3 h-3 text-violet-400" /> Supervisor a Cargo
              </label>
              <input
                type="text"
                list="supervisores-sugeridos"
                placeholder="Ej. Carlos Ruiz"
                value={supervisor}
                onChange={(e) => setSupervisor(e.target.value)}
                className="w-full bg-zinc-900/50 border border-zinc-800 rounded-xl px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-650 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-all"
              />
              <datalist id="supervisores-sugeridos">
                {existingSupervisors.map((sup) => (
                  <option key={sup} value={sup} />
                ))}
              </datalist>
            </div>

            {/* Suppervisot ID */}
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-1 flex items-center gap-1 font-mono">
                🔒 ID Supervisor (UUID o Código)
              </label>
              <input
                type="text"
                placeholder="Ej. 123e4567-e89b-12d3-a456-426614174000"
                value={suppervisotId}
                onChange={(e) => setSuppervisotId(e.target.value)}
                className="w-full bg-zinc-900/50 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-650 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-all font-mono"
              />
              <span className="text-[9px] text-zinc-550 mt-1 block leading-tight font-mono">
                Correspondiente a <code className="text-zinc-400">suppervisot_id</code>. Si se deja vacío, se generará uno automáticamente.
              </span>
            </div>

            {/* Flag / Badge Emoji Picker */}
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-1.5 flex items-center gap-1 font-mono">
                <Flag className="w-3 h-3 text-violet-400" /> Emoji Distintivo / Bandera
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="⚡"
                  value={flag}
                  onChange={(e) => setFlag(e.target.value)}
                  className="w-12 text-center bg-zinc-900/50 border border-zinc-800 rounded-xl px-1 py-2 text-lg text-zinc-100 focus:outline-none focus:border-violet-500"
                  maxLength={4}
                />
                <div className="flex-1 flex flex-wrap gap-1 items-center bg-zinc-900/30 border border-zinc-900 p-2 rounded-xl max-h-20 overflow-y-auto">
                  {quickFlags.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleSelectFlag(emoji)}
                      className={`w-6 h-6 rounded flex items-center justify-center text-sm hover:bg-zinc-800 transition-all active:scale-90 ${
                        flag === emoji ? "bg-violet-950 border border-violet-700/50 scale-105" : ""
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button type="submit" className="hidden" />
          </form>
        </div>

        {/* Action Buttons */}
        <div className="pt-6 border-t border-zinc-900 mt-6 flex flex-col gap-2.5">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-xl border border-zinc-850 hover:bg-zinc-900 text-zinc-400 hover:text-zinc-200 text-sm font-semibold transition-all active:scale-95"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving}
              className="flex-1 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:bg-violet-800 text-white text-sm font-bold transition-all shadow-lg shadow-violet-600/10 flex items-center justify-center gap-1.5 active:scale-95"
            >
              {saving ? (
                <span className="w-4 h-4 border-2 border-zinc-200 border-t-transparent rounded-full animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              {member ? "Guardar" : "Crear"}
            </button>
          </div>

          {member && onDelete && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="w-full px-4 py-2 rounded-xl border border-red-950/30 bg-red-950/10 hover:bg-red-900/20 text-red-400 hover:text-red-300 text-xs font-semibold transition-all flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deleting ? "Eliminando..." : "Eliminar de equipo_empowerlink"}
            </button>
          )}
        </div>

      </div>
    </div>
  );
}
