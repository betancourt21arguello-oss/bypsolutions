import { ArrowLeft, ArrowRight, Building2, Home } from "lucide-react";
import TaskCatalog from "../components/TaskCatalog";
import type { Entorno, LeadDraft } from "../flow/types";

interface Props {
  draft: LeadDraft;
  patch: (p: Partial<LeadDraft>) => void;
  onNext: () => void;
  onBack: () => void;
}

const OPTIONS: Array<{ id: Entorno; title: string; desc: string; Icon: typeof Home }> = [
  { id: "residencial", title: "Residencial", desc: "Visitas a hogares y zonas residenciales.", Icon: Home },
  { id: "comercial", title: "Comercial", desc: "Visitas a comercios, oficinas y locales.", Icon: Building2 },
];

export default function EntornoStep({ draft, patch, onNext, onBack }: Props) {
  return (
    <div className="ob-step">
      <div className="ob-step-head">
        <span className="ob-step-icon"><Home size={20} aria-hidden /></span>
        <div>
          <h1>Elige tu entorno</h1>
          <p>Selecciona dónde prefieres realizar tus actividades.</p>
        </div>
      </div>

      <div className="choice-list" role="radiogroup" aria-label="Entorno de trabajo">
        {OPTIONS.map(({ id, title, desc, Icon }) => {
          const active = draft.entorno === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              className={`choice-card ${active ? "is-active" : ""}`}
              onClick={() => patch({ entorno: id })}
            >
              <span className="choice-card-icon"><Icon size={20} aria-hidden /></span>
              <span className="choice-card-text">
                <strong>{title}</strong>
                <small>{desc}</small>
              </span>
              <span className={`choice-radio ${active ? "is-active" : ""}`} aria-hidden />
            </button>
          );
        })}
      </div>

      <TaskCatalog type={draft.entorno} />

      <p className="ob-hint">
        Solo es una vista informativa de las actividades disponibles. Podrás elegir tus tareas más adelante.
      </p>

      <div className="ob-actions ob-actions--split">
        <button type="button" className="btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden /> Volver
        </button>
        <button type="button" className="btn-primary" onClick={onNext}>
          Continuar <ArrowRight size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}
