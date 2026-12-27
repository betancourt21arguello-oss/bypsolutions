import { useEffect, useState } from "react";
import type { AppSession, DailyCheckin } from "../types";
import { closeShift, fetchTodayShift, startShift } from "../api";

interface ShiftCardProps {
  session: AppSession;
  firstName: string;
  todayHours: number;
}

const PRESET_HOURS = [2, 4, 6, 8];

function formatTimeVe(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("es-VE", {
      timeZone: "America/Caracas",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

export function ShiftCard({ session, firstName, todayHours }: ShiftCardProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<DailyCheckin | null>(null);
  const [selectedHours, setSelectedHours] = useState<number>(6);
  const [customMode, setCustomMode] = useState(false);
  const [customInput, setCustomInput] = useState("6");
  const [editingMeta, setEditingMeta] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [logoutNote, setLogoutNote] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchTodayShift(session)
      .then((res) => {
        if (!alive) return;
        setRecord(res.record);
        const initial = res.record?.projected_hours || res.suggested_hours || 6;
        setSelectedHours(initial);
        setCustomInput(String(initial));
        setCustomMode(!PRESET_HOURS.includes(initial));
        setError(null);
      })
      .catch((err) => {
        if (!alive) return;
        console.warn("[ShiftCard]", err);
        setError(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [session.idToken]);

  const handleStart = async (hoursToUse?: number) => {
    const h = hoursToUse ?? (customMode ? Number(customInput) : selectedHours);
    if (!Number.isFinite(h) || h <= 0 || h > 24) {
      setError("Elige entre 0.5 y 24 horas.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await startShift(session, h);
      setRecord(saved);
      setSelectedHours(saved.projected_hours);
      setEditingMeta(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar tu entrada.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmLogout = async () => {
    setSaving(true);
    setError(null);
    try {
      const saved = await closeShift(session, {
        actual_hours: Number(todayHours.toFixed(2)),
        note: logoutNote.trim() || null,
      });
      setRecord(saved);
      setShowLogoutModal(false);
      setLogoutNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cerrar la jornada.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return null;
  }

  const projected = record?.projected_hours || selectedHours || 0;
  const realHours = record?.status === "closed" && record.actual_hours != null
    ? record.actual_hours
    : todayHours;
  const pct = projected > 0 ? Math.min(100, Math.round((realHours / projected) * 100)) : 0;

  // State A: No check-in today (or editing meta)
  if (!record || editingMeta) {
    return (
      <section className="shift-card shift-card--idle" aria-label="Control de jornada">
        <div className="shift-card__top">
          <div>
            <p className="shift-card__eyebrow">{editingMeta ? "Ajustar meta" : "Inicio de jornada"}</p>
            <h2 className="shift-card__title">
              {editingMeta
                ? "¿Cuál es tu nueva meta hoy?"
                : `Hola, ${firstName}. ¿Cuántas horas proyectas hoy?`}
            </h2>
          </div>
          {editingMeta && (
            <button
              type="button"
              className="shift-btn shift-btn--ghost"
              onClick={() => setEditingMeta(false)}
            >
              Cancelar
            </button>
          )}
        </div>

        <div className="shift-chips">
          {PRESET_HOURS.map((h) => {
            const active = !customMode && selectedHours === h;
            return (
              <button
                key={h}
                type="button"
                className={`shift-chip${active ? " is-active" : ""}`}
                onClick={() => {
                  setCustomMode(false);
                  setSelectedHours(h);
                  setCustomInput(String(h));
                }}
              >
                {h}h
              </button>
            );
          })}
          <button
            type="button"
            className={`shift-chip${customMode ? " is-active" : ""}`}
            onClick={() => setCustomMode(true)}
          >
            Otra
          </button>
          {customMode && (
            <input
              type="number"
              min="0.5"
              max="24"
              step="0.5"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              className="shift-custom-input"
              aria-label="Horas personalizadas"
            />
          )}
        </div>

        {error && <p className="shift-error">{error}</p>}

        <button
          type="button"
          className="shift-btn shift-btn--primary"
          disabled={saving}
          onClick={() => handleStart()}
        >
          {saving ? "Guardando..." : editingMeta ? "Guardar meta" : "Iniciar jornada"}
        </button>
      </section>
    );
  }

  // State D: Shift closed
  if (record.status === "closed") {
    return (
      <section className="shift-card shift-card--closed" aria-label="Jornada cerrada">
        <div className="shift-bar">
          <div className="shift-bar__info">
            <span className="shift-dot shift-dot--closed" aria-hidden="true" />
            <div>
              <p className="shift-bar__title">
                Jornada cerrada · <strong>{realHours.toFixed(1)}h / {projected.toFixed(1)}h</strong> ({pct}%)
              </p>
              <p className="shift-bar__meta">
                {formatTimeVe(record.login_at)} – {formatTimeVe(record.logout_at)}
                {record.note ? ` · “${record.note}”` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="shift-btn shift-btn--ghost"
            disabled={saving}
            onClick={() => handleStart(projected)}
          >
            Reabrir
          </button>
        </div>
      </section>
    );
  }

  // State B: Active shift
  return (
    <>
      <section className="shift-card shift-card--active" aria-label="Jornada en curso">
        <div className="shift-bar">
          <div className="shift-bar__info">
            <span className="shift-dot shift-dot--live" aria-hidden="true" />
            <div>
              <p className="shift-bar__title">
                En turno desde <strong>{formatTimeVe(record.login_at)}</strong>
              </p>
              <p className="shift-bar__meta">
                {realHours.toFixed(1)}h / {projected.toFixed(1)}h ({pct}%)
                <button
                  type="button"
                  className="shift-link-btn"
                  onClick={() => setEditingMeta(true)}
                >
                  Editar meta
                </button>
              </p>
            </div>
          </div>
          <button
            type="button"
            className="shift-btn shift-btn--eod"
            onClick={() => setShowLogoutModal(true)}
          >
            Cerrar día (EoD)
          </button>
        </div>
        <div className="shift-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="shift-progress__fill" style={{ width: `${pct}%` }} />
        </div>
      </section>

      {showLogoutModal && (
        <div className="shift-modal-backdrop" role="dialog" aria-modal="true" aria-label="Resumen de cierre EoD">
          <div className="shift-modal">
            <p className="shift-card__eyebrow">Resumen del día (EoD)</p>
            <h3 className="shift-modal__title">¿Confirmar cierre de jornada?</h3>

            <div className="shift-summary-grid">
              <div className="shift-summary-item">
                <span>Entrada</span>
                <strong>{formatTimeVe(record.login_at)}</strong>
              </div>
              <div className="shift-summary-item">
                <span>Salida</span>
                <strong>Ahora</strong>
              </div>
              <div className="shift-summary-item">
                <span>Proyectadas</span>
                <strong>{projected.toFixed(1)}h</strong>
              </div>
              <div className="shift-summary-item">
                <span>Registradas</span>
                <strong>{todayHours.toFixed(1)}h ({pct}%)</strong>
              </div>
            </div>

            <label className="shift-note-label">
              <span>Nota rápida (opcional)</span>
              <input
                type="text"
                maxLength={200}
                placeholder="Ej. sin luz 1h, app caída, etc."
                value={logoutNote}
                onChange={(e) => setLogoutNote(e.target.value)}
                className="shift-note-input"
              />
            </label>

            {error && <p className="shift-error">{error}</p>}

            <div className="shift-modal__actions">
              <button
                type="button"
                className="shift-btn shift-btn--ghost"
                disabled={saving}
                onClick={() => setShowLogoutModal(false)}
              >
                Seguir en turno
              </button>
              <button
                type="button"
                className="shift-btn shift-btn--primary"
                disabled={saving}
                onClick={handleConfirmLogout}
              >
                {saving ? "Cerrando..." : "Confirmar cierre"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
