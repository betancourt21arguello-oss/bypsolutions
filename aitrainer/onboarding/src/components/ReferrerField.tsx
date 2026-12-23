import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Check, UserRound, X } from "lucide-react";
import type { Referrer } from "../flow/types";

// ============================================================
// Campo "¿Quién te refirió?": texto libre con autocompletado.
// - Al escribir sugiere personas del roster (por nombre o correo,
//   sin importar mayúsculas ni acentos).
// - Al elegir una sugerencia se guarda su correo (igual que antes
//   con el dropdown); si no coincide con nadie se guarda el texto.
// ============================================================

interface Props {
  value: string; // referidoPor guardado: correo del roster o texto libre
  onChange: (value: string) => void;
  referrers: Referrer[];
}

const MAX_SUGGESTIONS = 6;

function norm(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function findExact(referrers: Referrer[], text: string): Referrer | undefined {
  const q = norm(text);
  if (!q) return undefined;
  return referrers.find((r) => norm(r.email) === q || norm(r.nombre) === q);
}

function displayFor(referrers: Referrer[], value: string): string {
  return findExact(referrers, value)?.nombre ?? value;
}

export default function ReferrerField({ value, onChange, referrers }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const [text, setText] = useState(() => displayFor(referrers, value));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const editedRef = useRef(false);

  // La lista del roster llega después del primer render: si el valor guardado
  // es un correo, mostrar el nombre en cuanto esté disponible.
  useEffect(() => {
    if (!editedRef.current) setText(displayFor(referrers, value));
  }, [referrers, value]);

  const matched = findExact(referrers, text);

  const suggestions = useMemo(() => {
    const q = norm(text);
    if (!q) return [];
    const words = q.split(" ");
    return referrers
      .map((r) => {
        const name = norm(r.nombre);
        const email = norm(r.email);
        if (!words.every((w) => name.includes(w) || email.includes(w))) return null;
        const score = name.startsWith(q) ? 0 : name.split(" ").some((p) => p.startsWith(words[0])) ? 1 : email.startsWith(q) ? 2 : 3;
        return { r, score };
      })
      .filter((x): x is { r: Referrer; score: number } => x !== null)
      .sort((a, b) => a.score - b.score || a.r.nombre.localeCompare(b.r.nombre))
      .slice(0, MAX_SUGGESTIONS)
      .map((x) => x.r);
  }, [referrers, text]);

  const showList = open && suggestions.length > 0 && !(matched && suggestions.length === 1);

  function update(next: string) {
    editedRef.current = true;
    setText(next);
    setOpen(true);
    setActive(-1);
    const exact = findExact(referrers, next);
    onChange(exact ? exact.email : next.trim());
  }

  function pick(r: Referrer) {
    editedRef.current = true;
    setText(r.nombre);
    onChange(r.email);
    setOpen(false);
    setActive(-1);
  }

  function clear() {
    update("");
    inputRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (suggestions.length ? (i + 1) % suggestions.length : -1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (suggestions.length ? (i <= 0 ? suggestions.length - 1 : i - 1) : -1));
    } else if (e.key === "Enter") {
      if (showList && active >= 0 && suggestions[active]) {
        e.preventDefault();
        pick(suggestions[active]);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <div className="ob-field">
      <label className="ob-label" htmlFor={id}>¿Quién te refirió? <em>(opcional)</em></label>
      <div className="ob-combo">
        <span className="ob-combo-lead" aria-hidden><UserRound size={16} /></span>
        <input
          ref={inputRef}
          id={id}
          className="ob-input ob-combo-input"
          type="text"
          value={text}
          onChange={(e) => update(e.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => { setOpen(false); setActive(-1); }}
          onKeyDown={onKeyDown}
          placeholder="Escribe su nombre o correo"
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          maxLength={120}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        />
        {text && (
          <button type="button" className="ob-input-icon" onClick={clear} aria-label="Borrar referido">
            <X size={16} aria-hidden />
          </button>
        )}
        {showList && (
          <ul className="ob-combo-list" id={listId} role="listbox" aria-label="Personas sugeridas">
            {suggestions.map((r, i) => (
              <li
                key={r.email}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={`ob-combo-option${i === active ? " is-active" : ""}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(r)}
                onMouseEnter={() => setActive(i)}
              >
                <strong>{r.nombre}</strong>
                <small>{r.email}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
      {matched ? (
        <p className="ob-inline-ok ob-combo-status"><Check size={14} aria-hidden /> Referido por: {matched.email}</p>
      ) : text.trim() && !open ? (
        <p className="ob-hint">No está en la lista; guardaremos el nombre tal como lo escribiste.</p>
      ) : null}
    </div>
  );
}
