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
import ReferralMiniCards from "./components/ReferralMiniCards";
import { getIngresoTotal } from "./utils/neon";

export default function App() {
  const [members, setMembers] = useState<EquipoMember[]>([]);
  const [recruits, setRecruits] = useState<Recruit[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorEnv, setErrorEnv] = useState<string | null>(null);
  const [selectedAgentName, setSelectedAgentName] = useState<string>("");
  const [selectedSupervisor, setSelectedSupervisor] = useState<string>("all");

  const parseHours = (v: string | null) => parseFloat(v || "0") || 0;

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

      // Ordenar por INGRESO TOTAL (horas + bono referidos)
      const sorted = [...liveMembers].sort(
        (a, b) =>
          getIngresoTotal(parseHours(b.horas_aprobadas), b.nombre, refStats) -
          getIngresoTotal(parseHours(a.horas_aprobadas), a.nombre, refStats)
      );

      setMembers(sorted);
      setRecruits(liveRecruits);
      if (sorted.length > 0) {
        setSelectedAgentName((prev) => prev || sorted[0].nombre);
      }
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

  const simulate160 = () => {
    const shoot = (x: number) =>
      confetti({
        particleCount: 65,
        angle: x === 0 ? 60 : 120,
        spread: 65,
        origin: { x, y: 0.7 },
        colors: ["#F59E0B", "#FBBF24", "#F97316", "#0284C7"],
      });
    shoot(0);
    shoot(1);
    setTimeout(
      () =>
        confetti({
          particleCount: 95,
          spread: 100,
          origin: { y: 0.5 },
          colors: ["#F59E0B", "#FDE047"],
        }),
      350
    );
  };

  const referralStats = computeReferralStats(recruits, members);

  const activeAgent =
    members.find((m) => m.nombre === selectedAgentName) || members[0];

  // Pastillas filtro supervisor
  const supervisorsList = Array.from(
    new Set(
      members
        .map((m) => m.supervisor?.trim())
        .filter((sup): sup is string => Boolean(sup))
    )
  );

  const filteredMembers = members.filter(
    (m) =>
      selectedSupervisor === "all" ||
      (m.supervisor || "Comunidad ByP").trim() === selectedSupervisor
  );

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
      {/* Resplandor pastel ambiental claro */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 -left-24 w-[420px] h-[420px] rounded-full bg-blue-200/25 blur-[100px]" />
        <div className="absolute top-1/3 -right-24 w-[360px] h-[360px] rounded-full bg-violet-200/20 blur-[100px]" />
        <div className="absolute bottom-0 left-1/4 w-[450px] h-[450px] rounded-full bg-sky-200/25 blur-[110px]" />
      </div>

      {/* HEADER LOGO: FONDO BLANCO PURO (SIN BOTÓN SUPABASE) */}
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

      {/* CONTENEDOR MÓVIL CENTRADO (Mobile-First max-w 560px) */}
      <div className="relative max-w-[560px] mx-auto px-4 pt-4 space-y-6">
        {errorEnv && (
          <div className="rounded-3xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
            <p className="font-bold">Faltan credenciales de Supabase en .env</p>
            <p className="text-amber-700 font-mono text-[11px] break-all">
              {errorEnv}
            </p>
          </div>
        )}

        {/* ESTADO VACÍO EXPLÍCITO: si Supabase no devuelve filas (RLS/conexión),
            la página nunca debe quedar en blanco silenciosamente */}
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

        {/* 1. LO PRIMERO AL CARGAR: PODIO TOP 3 POR INGRESOS TOTALES (SIN TEXTO EXTRA) */}
        {members.length > 0 && (
          <section>
            <PodiumSpotlight
              members={members}
              referralStats={referralStats}
              onSelectAgent={setSelectedAgentName}
            />
          </section>
        )}

        {/* 2. LUEGO LOS DATOS INDIVIDUALES: RobotAvatar animado + Sincronización del Androide */}
        {activeAgent && (
          <section>
            <AgentProgressHero
              member={activeAgent}
              allMembers={members}
              referralStats={referralStats}
              onSelectMember={setSelectedAgentName}
              onCelebrate={celebrate}
            />
          </section>
        )}

        {/* 3. MI PRÓXIMO DESBLOQUEO (Comparador Hoy vs Potencial 160h + Simulación Confeti) */}
        {activeAgent && (
          <section>
            <NextUnlockModule member={activeAgent} onSimulate160={simulate160} />
          </section>
        )}

        {/* FILTRO RÁPIDO DE CÉLULAS/SUPERVISORES */}
        {supervisorsList.length > 0 && (
          <section className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
            <button
              onClick={() => setSelectedSupervisor("all")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all ${
                selectedSupervisor === "all"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:border-blue-200"
              }`}
            >
              Todos ({members.length})
            </button>
            {supervisorsList.map((sup) => (
              <button
                key={sup}
                onClick={() => setSelectedSupervisor(sup)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all ${
                  selectedSupervisor === sup
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-white text-slate-600 border border-slate-200 hover:border-blue-200"
                }`}
              >
                Célula {sup.split(" ")[0]}
              </button>
            ))}
          </section>
        )}

        {/* 4. SALÓN DE LA FAMA & MÉRITOS DEL #1 POR INGRESOS */}
        {filteredMembers.length > 0 && activeAgent && (
          <section>
            <HallOfFame
              members={filteredMembers}
              currentAgentName={activeAgent.nombre}
              referralStats={referralStats}
              onSelectAgent={setSelectedAgentName}
            />
          </section>
        )}

        {/* 5. GUERRA DE CÉLULAS (2 barras por equipo: % 101h+ y volumen total) */}
        {members.length > 0 && (
          <section>
            <CellWar members={members} />
          </section>
        )}

        {/* 6. REFERIDOS MINI-CARDS SIMPLIFICADAS */}
        {activeAgent && (
          <section>
            <ReferralMiniCards
              referralStats={referralStats}
              currentAgentName={activeAgent.nombre}
            />
          </section>
        )}

        {/* FOOTER */}
        <footer className="pt-2 pb-6 text-center">
          <p className="text-[10px] font-bold text-slate-400">
            Comunidad ByP • Robot Androide Gamificado • Conectado a Supabase
          </p>
        </footer>
      </div>
    </div>
  );
}
