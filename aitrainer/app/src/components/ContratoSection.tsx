import { useEffect, useState } from "react";
import { ExternalLink, FileSignature } from "lucide-react";
import type { AppSession } from "../types";

const API_BASE = "/aitrainer/app/api";

interface ContratoInfo {
  tipo: string;
  url: string;
}

/**
 * Paso final del onboarding del agente: firmar el contrato. El enlace depende
 * del tipo de la organización de Minute con la que se creó su cuenta.
 */
export function ContratoSection({ session }: { session: AppSession }) {
  const [contrato, setContrato] = useState<ContratoInfo | null>(null);
  const [firmadoAt, setFirmadoAt] = useState<string | null>(null);
  const [cargado, setCargado] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetch(`${API_BASE}/contrato`, {
      headers: { Authorization: `Bearer ${session.idToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { contrato?: ContratoInfo | null; firmado_at?: string | null } | null) => {
        if (!vivo || !data) return;
        setContrato(data.contrato ?? null);
        setFirmadoAt(data.firmado_at ?? null);
      })
      .catch(() => {
        /* sin enlace de contrato: la sección no se muestra */
      })
      .finally(() => {
        if (vivo) setCargado(true);
      });
    return () => {
      vivo = false;
    };
  }, [session.idToken]);

  if (!cargado || !contrato) return null;

  return (
    <section className="glass p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
          <FileSignature className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Contrato de agente</p>
          <p className="text-xs opacity-70">
            {firmadoAt
              ? "Ya registraste tu firma. Puedes revisar tu contrato de nuevo."
              : "Falta firmar tu contrato para completar tu registro."}
          </p>
          <a
            href={contrato.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[var(--accent,#2563eb)] px-4 py-2 text-sm font-semibold text-white"
          >
            {firmadoAt ? "Ver contrato" : "Firmar contrato"} <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
