// ============================================================
// Catálogo de tareas disponibles por entorno (sin tarifas)
// ============================================================

import { useEffect, useState } from "react";
import type { Task, Entorno } from "../flow/types";

export default function TaskCatalog({ type }: { type: Entorno }) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setTasks(null);
    setError(false);
    (async () => {
      try {
        const { tasks } = await import("../flow/sandbox");
        const all = await tasks.tasks(type);
        setTasks(all);
      } catch {
        try {
          const { realAPI } = await import("../flow/api");
          const all = await realAPI.tasks(type);
          setTasks(all);
        } catch (e) {
          console.error("tasks:", e);
          setError(true);
        }
      }
    })();
  }, [type]);

  if (error) return <p className="text-sm text-red-600">No se pudieron cargar las actividades. Intenta más tarde.</p>;
  if (!tasks) return null;

  return (
    <section className="mt-6 rounded-xl border p-4" style={{ borderColor: "rgba(0,0,0,0.08)" }}>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold text-slate-800">Actividades disponibles ({type === "residencial" ? "residencial" : "comercial"})</h3>
        <button onClick={() => setOpen(!open)} className="text-xs font-medium text-indigo-600 hover:underline">
          {open ? "Ocultar" : "Ver actividades disponibles"}
        </button>
      </div>
      {!open && (
        <p className="text-xs text-slate-500 mb-2">Estas son las tareas que podrías realizar. No se muestran tarifas aquí.</p>
      )}
      {open && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {tasks.map((t) => (
            <li key={t.id} className="rounded-lg border p-3" style={{ borderColor: "rgba(0,0,0,0.06)", background: "#fff" }}>
              <div className="flex items-start gap-2 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">{t.category}</span>
              </div>
              <h4 className="text-sm font-semibold text-slate-800 mb-1">{t.name}</h4>
              {t.description && <p className="text-[12px] text-slate-600 leading-tight">{t.description}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
