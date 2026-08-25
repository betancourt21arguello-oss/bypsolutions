import { useState, useEffect } from "react";
import confetti from "canvas-confetti";
import { EquipoMember, Recruit } from "./types";
import {
  fetchMembersFromSupabase,
  fetchRecruitsFromSupabase,
} from "./supabase";
import { computeReferralStats } from "./utils/referrals";
import PodiumSpotlight from "./components/PodiumSpotlight";
import AgentProgressHero from "./components/AgentProgressHero";
import NextUnlockModule from "./components/NextUnlockModule";
import HallOfFame from "./components/HallOfFame";
import CellWar from "./components/CellWar";
import { ArrowLeft } from "lucide-react";
import { getIngresoTotal } from "./utils/neon";

/**
 * Lógica de rutas:
 *  - Sin ?agente=...    → vista general: Podio Top 3 + Salón de la Fama + Guerra de Células
 *  - Con ?agente=NOMBRE → vista individual del agente (AgentProgressHero + NextUnlockModule)
 * Las URLs de cada agente están listadas en aitrainer/podio/agent-urls.txt
 */
function readAgentFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search).get("agente");
  return q ? decodeURIComponent(q) : null;
}

export default function App() {
  const [members, setMembers] = useState<EquipoMember[]>([]);
  const [recruits, setRecruits] = useState<Recruit[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorEnv, setErrorEnv] = useState<string | null>(null);
  const [agentFromUrl, setAgentFromUrl] = useState<string | null>(() =>
    readAgentFromUrl()
  );

  const parseHours = (v: string | null) => parseFloat(v || "0") || 0;

  // Mantener agentFromUrl sincronizado con los cambios de URL (back/forward)
  useEffect(() => {
    const onPop = () => setAgentFromUrl(readAgentFromUrl());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setErrorEnv(null);

    try {
      const [liveMembers, liveRecruits] = await Promise.all([
        fetchMembersFromSupabase(),
        fetchRecruitsFromSupabase().catch(() => [] as Recruit[]),
      ]);

      const refStats = computeReferralStats(liveRecruits, liveMembers);

      const sorted = [...liveMembers].sort(
        (a, b) =>
          getIngresoTotal(parseHours(b.horas_aprobadas), b.nombre, refStats) -
          getIngresoTotal(parseHours(a.horas_aprobadas), a.nombre, refStats)
      );

      setMembers(sorted);
      setRecruits(liveRecruits);
    } catch (err: any) {
      console.error("Error conectando con Supabase:", err);
      setErrorEnv(
        err.message ||
          "Verifica VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en tu archivo .env"
      );
    } finally {
      setLoading(false);
    }
  };

  const celebrate = () => {
    confetti({
      particleCount: 75,
      spread: 75,
      origin: { y: 0.58 },
      colors: ["#F59E0B", "#0284C7", "#8B5CF6", "#10B981"],
    });
  };

  const referralStats = computeReferralStats(recruits, members);

  const openAgent = (name: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("agente", name);
    window.history.pushState({}, "", url.toString());
    setAgentFromUrl(name);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };

  const backToPodium = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("agente");
    window.history.pushState({}, "", url.toString());
    setAgentFromUrl(null);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };

  const targetAgent = agentFromUrl
    ? members.find((m) => m.nombre === agentFromUrl) || null
    : null;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F9FF] flex items-center justify-center">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-bounce" />
          <div className="w-2.5 h-2.5 rounded-full bg-violet-500 animate-bounce [animation-delay:0.15s]" />
          <div className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-bounce [animation-delay:0.3s]" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F9FF] text-slate-800 font-sans pb-16 selection:bg-blue-100">
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 -left-24 w-[420px] h-[420px] rounded-full bg-blue-200/25 blur-[100px]" />
        <div className="absolute top-1/3 -right-24 w-[360px] h-[360px] rounded-full bg-violet-200/20 blur-[100px]" />
        <div className="absolute bottom-0 left-1/4 w-[450px] h-[450px] rounded-full bg-sky-200/25 blur-[110px]" />
      </div>

      <header className="sticky top-0 z-40 bg-white border-b border-blue-100 shadow-xs">
        <div className="max-w-[560px] mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200 p-1 flex items-center justify-center shadow-xs">
              <img
                src="https://bypsolutionsbpo.com/img/logo.png"
                alt="Comunidad ByP"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h1 className="text-base font-black tracking-tight text-slate-900 leading-none">
                Comunidad ByP
              </h1>
              <span className="text-[10px] font-bold text-blue-600">
                Dashboard Gamificado
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="relative max-w-[560px] mx-auto px-4 pt-4 space-y-6">
        {errorEnv && (
          <div className="rounded-3xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
            <p className="font-bold">Faltan credenciales de Supabase en .env</p>
            <p className="text-amber-700 font-mono text-[11px] break-all">
              {errorEnv}
            </p>
          </div>
        )}

        {!errorEnv && members.length === 0 && (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center space-y-2 shadow-xs">
            <p className="text-sm font-black text-slate-800">
              No hay datos disponibles
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              No se pudo cargar el equipo desde Supabase. Puede ser un problema
              temporal de conexión o de permisos de lectura (RLS).
            </p>
            <button
              onClick={loadData}
              className="mt-1 px-4 py-2 rounded-full bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 active:scale-95 transition-all"
            >
              Reintentar
            </button>
          </div>
        )}

        {agentFromUrl ? (
          <>
            {targetAgent ? (
              <>
                <button
                  onClick={backToPodium}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-full px-3 py-1.5 transition-colors shadow-xs"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Volver al podio
                </button>
                <section>
                  <AgentProgressHero
                    member={targetAgent}
                    allMembers={members}
                    referralStats={referralStats}
                    onSelectMember={openAgent}
                    onCelebrate={celebrate}
                  />
                </section>
                <section>
                  <NextUnlockModule member={targetAgent} />
                </section>
              </>
            ) : (
              <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center space-y-2 shadow-xs">
                <p className="text-sm font-black text-slate-800">
                  Agente no encontrado
                </p>
                <p className="text-xs text-slate-500 leading-relaxed break-all">
                  No existe ningún miembro con el nombre "{agentFromUrl}" en el equipo.
                </p>
                <button
                  onClick={backToPodium}
                  className="mt-1 px-4 py-2 rounded-full bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 active:scale-95 transition-all"
                >
                  Volver al podio
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            {members.length > 0 && (
              <section>
                <PodiumSpotlight
                  members={members}
                  referralStats={referralStats}
                  onSelectAgent={openAgent}
                />
              </section>
            )}

            {members.length > 0 && (
              <section>
                <HallOfFame
                  members={members}
                  currentAgentName=""
                  referralStats={referralStats}
                  onSelectAgent={openAgent}
                />
              </section>
            )}

            {members.length > 0 && (
              <section>
                <CellWar members={members} />
              </section>
            )}
          </>
        )}

        <footer className="pt-2 pb-6 text-center">
          <p className="text-[10px] font-bold text-slate-400">
            Comunidad ByP • Robot Androide Gamificado • Conectado a Supabase
          </p>
        </footer>
      </div>
    </div>
  );
}
