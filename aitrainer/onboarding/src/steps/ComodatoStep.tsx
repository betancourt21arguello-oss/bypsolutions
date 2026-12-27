import { useMemo, useState } from "react";
import { ArrowLeft, MapPin, History } from "lucide-react";
import ContractStep from "../components/ContractStep";
import { ZOOM_OFFICES } from "../../../apply/zoomOffices";
import { contractTextFor, ventanaComodato } from "../../../apply/headmountContract";
import type { LeadDraft, Oficina } from "../flow/types";

interface Props {
  draft: LeadDraft;
  patch: (p: Partial<LeadDraft>) => void;
  onDone: () => void;
  onBack: () => void;
}

async function sha256Hex(text: string): Promise<string> {
  try {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return `hash-${Date.now().toString(36)}-${text.length}`;
  }
}

export default function ComodatoStep({ draft, patch, onDone, onBack }: Props) {
  const [estadoSel, setEstadoSel] = useState(draft.office?.estado || "");
  const [oficinaSel, setOficinaSel] = useState(draft.office?.oficina || "");
  const [municipio, setMunicipio] = useState("");
  const [parroquia, setParroquia] = useState("");
  const [busySign, setBusySign] = useState(false);
  const [errorLocal, setErrorLocal] = useState("");

  const estados = useMemo(
    () => [...new Set(ZOOM_OFFICES.map((o) => o.estado))].sort((a, b) => a.localeCompare(b)),
    []
  );
  const oficinas = useMemo(
    () => ZOOM_OFFICES.filter((o) => !estadoSel || o.estado === estadoSel),
    [estadoSel]
  );
  const selected = useMemo(
    () => ZOOM_OFFICES.find((o) => o.nombre === oficinaSel) ?? null,
    [oficinaSel]
  );

  const office: Oficina | null = selected
    ? {
        oficina: selected.nombre,
        ciudad: selected.ciudad,
        estado: selected.estado,
        direccion: selected.direccion,
        telefono: selected.telefono,
      }
    : null;

  function onEstadoChange(v: string) {
    setEstadoSel(v);
    setOficinaSel("");
    setErrorLocal("");
  }

  const { inicio, fin } = ventanaComodato();
  const vars = {
    nombre: draft.nombre,
    cedula: `${draft.nacionalidad}-${draft.cedula}`,
    direccion: office ? `${office.direccion ?? ""}, ${office.ciudad}, ${office.estado}` : "",
    oficina: office?.oficina ?? "",
    inicio,
    fin,
  };

  async function firmar(signaturePng: string | null) {
    if (!signaturePng || !office) return;
    setErrorLocal("");
    setBusySign(true);
    try {
      const base = contractTextFor(vars);
      const hash = await sha256Hex(`${base}|${signaturePng.slice(-80)}|${Date.now()}`);
      const now = new Date().toISOString();
      patch({
        office: { ...office, municipio, parroquia } as Oficina,
        headmountChoice: "comodato",
        headmountPaid: false,
        headmountOrder: undefined,
        orderVerified: false,
        contratoHash: hash,
        contratoFirmadoAt: now,
      });
      onDone();
    } catch (e) {
      setErrorLocal(e instanceof Error ? e.message : "No pudimos registrar tu firma.");
    } finally {
      setBusySign(false);
    }
  }

  return (
    <div className="ob-step">
      <div className="ob-step-head">
        <span className="ob-step-icon"><MapPin size={20} aria-hidden /></span>
        <div>
          <h1>Contrato de comodato</h1>
          <p>Elige la oficina de retiro, lee el contrato y fírmalo.</p>
        </div>
      </div>

      <div className="ob-grid-2">
        <label className="ob-field">
          <span className="ob-label">Estado</span>
          <select className="ob-input" value={estadoSel} onChange={(e) => onEstadoChange(e.target.value)}>
            <option value="">Selecciona un estado</option>
            {estados.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        </label>

        <label className="ob-field">
          <span className="ob-label">Oficina de retiro</span>
          <select className="ob-input" value={oficinaSel} onChange={(e) => setOficinaSel(e.target.value)} disabled={!estadoSel}>
            <option value="">{estadoSel ? "Selecciona una oficina" : "Elige un estado primero"}</option>
            {oficinas.map((o) => (
              <option key={o.nombre} value={o.nombre}>{o.ciudad} — {o.nombre}</option>
            ))}
          </select>
        </label>
      </div>

      {selected && (
        <div className="office-card">
          <strong>{selected.nombre}</strong>
          <p>{selected.direccion}</p>
          <small>{selected.ciudad}, {selected.estado} · {selected.telefono}</small>
        </div>
      )}

      {selected && (
        <div className="ob-grid-2">
          <label className="ob-field">
            <span className="ob-label">Municipio <em>(opcional)</em></span>
            <input className="ob-input" value={municipio} onChange={(e) => setMunicipio(e.target.value)} placeholder="Ej. Chacao" />
          </label>
          <label className="ob-field">
            <span className="ob-label">Parroquia <em>(opcional)</em></span>
            <input className="ob-input" value={parroquia} onChange={(e) => setParroquia(e.target.value)} placeholder="Ej. El Cafetal" />
          </label>
        </div>
      )}

      {!selected && (
        <div className="ob-banner ob-banner--info">
          <History size={18} aria-hidden /> Selecciona tu oficina para ver el contrato.
        </div>
      )}

      {errorLocal && <p className="ob-inline-error">{errorLocal}</p>}

      {selected && (
        <ContractStep
          vars={vars}
          onSign={(png) => { void firmar(png); }}
          disabled={busySign}
        />
      )}

      <div className="ob-actions ob-actions--split">
        <button type="button" className="btn-ghost" onClick={onBack} disabled={busySign}>
          <ArrowLeft size={16} aria-hidden /> Volver
        </button>
        <span />
      </div>
    </div>
  );
}
