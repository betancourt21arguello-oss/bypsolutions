import { useEffect, useState } from "react";
import { ChevronDown, ListChecks, RefreshCw } from "lucide-react";
import { ONBOARDING_API } from "../flow/mode";
import type { Task, Entorno } from "../flow/types";

export default function TaskCatalog({ type }: { type: Entorno }) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setTasks(null);
    setError(false);
    ONBOARDING_API.tasks(type)
      .then((all) => { if (alive) setTasks(all); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [type, attempt]);

  const title = type === "residencial" ? "residenciales" : "comerciales";

  return (
    <section className="tasks-box">
      <button
        type="button"
        className="tasks-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="tasks-toggle-icon"><ListChecks size={18} aria-hidden /></span>
        <span className="tasks-toggle-text">
          <strong>Actividades disponibles</strong>
          <small>
            {error
              ? "No se pudieron cargar"
              : tasks
                ? `${tasks.length} tareas ${title}`
                : "Cargando actividades…"}
          </small>
        </span>
        <ChevronDown size={18} aria-hidden className={`tasks-chevron ${open ? "is-open" : ""}`} />
      </button>

      {open && (
        <div className="tasks-body">
          {error && (
            <div className="tasks-error">
              <p>No pudimos cargar las actividades. Puedes continuar igual.</p>
              <button type="button" className="btn-ghost" onClick={() => setAttempt((n) => n + 1)}>
                <RefreshCw size={14} aria-hidden /> Reintentar
              </button>
            </div>
          )}

          {!error && !tasks && (
            <ul className="tasks-grid" aria-hidden>
              {[0, 1, 2].map((i) => (
                <li key={i} className="task-card task-card--skeleton">
                  <span className="sk sk-chip" />
                  <span className="sk sk-line" />
                  <span className="sk sk-line sk-line--short" />
                </li>
              ))}
            </ul>
          )}

          {!error && tasks && tasks.length === 0 && (
            <p className="tasks-empty">Aún no hay actividades publicadas para este entorno.</p>
          )}

          {!error && tasks && tasks.length > 0 && (
            <ul className="tasks-grid">
              {tasks.map((t) => (
                <li key={t.id} className="task-card">
                  {t.category && <span className="task-chip">{t.category}</span>}
                  <strong className="task-name">{t.name}</strong>
                  {t.description && <p className="task-desc">{t.description}</p>}
                </li>
              ))}
            </ul>
          )}

          <p className="tasks-note">
            Solo mostramos las actividades. La información de pagos se comparte por los canales oficiales.
          </p>
        </div>
      )}
    </section>
  );
}
