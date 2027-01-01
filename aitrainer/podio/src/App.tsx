import { useState, useEffect, Suspense, lazy, useMemo } from "react";
import {
  EquipoMember,
  Recruit,
  AjusteManual,
  PodioDiaRow,
  PodioEquipoFuenteDailyRow,
  PodioMesRow,
  PodioTierMesRow,
  MemberTier,
} from "./types";
import {
  fetchMembersFromSupabase,
  fetchExternalPodioRoster,
  fetchRecruitsFromSupabase,
  fetchDailyPodio,
  fetchPodioMes,
  fetchPodioSemanal,
  fetchCalidadFromSupabase,
  cleanupReferrals,
  fetchAjustesManualesFromSupabase,
  fetchAjustesManualesMes,
  fetchPodioTierMes,
  fetchTier2DailyPodio,
  fetchTtaiDailyPodio,
  fetchFieldmotionDailyPodio,
  fetchTtapiContributorsFromSupabase,
  fetchTtapiRejectedFromSupabase,
  fetchPagoOverridesFromSupabase,
} from "./supabase";
import { computeReferralStats, coincideReferidor } from "./utils/referrals";
import PodiumSpotlight from "./components/PodiumSpotlight";
import AgentProgressHero from "./components/AgentProgressHero";
import NextUnlockModule from "./components/NextUnlockModule";
import ServiceWorkerUpdate from "./components/ServiceWorkerUpdate";
const HallOfFame = lazy(() => import("./components/HallOfFame"));
const CellWar = lazy(() => import("./components/CellWar"));
const ReferralLeaderboard = lazy(() => import("./components/ReferralLeaderboard"));
const AchievementGrid = lazy(() => import("./components/AchievementGrid"));
const RachaResumen = lazy(() => import("./components/RachaResumen"));
const HistorialRachasGrid = lazy(() => import("./components/HistorialRachasGrid"));
const RobotAvatar = lazy(() => import("./components/RobotAvatar"));
const ReferralMiniCards = lazy(() => import("./components/ReferralMiniCards"));
const SupervisorLeaderboard = lazy(() => import("./components/SupervisorLeaderboard"));
const DuelArena = lazy(() => import("./components/DuelArena"));
const InvoicePortal = lazy(() => import("./components/InvoicePortal"));
import { ArrowLeft, CheckCircle, Clock, Users, Search, X } from "lucide-react";
import { getIngresoTotal, getHorasMes, getSupervisorStats } from "./utils/neon";
import { formatCurrency } from "./utils/compensation";
import { nombreVisible, coincideNombre, inicialesNombre } from "./utils/nombre";
import { construirRachaDailyMap, construirDiasMesMap } from "./utils/rachaDaily";
import { mesActivo, mesOverride, mesesDisponibles, tokenMes, etiquetaMes } from "./utils/periodo";
import { mesCaracas } from "./utils/conciliacion";
import { normalizarNombre, deduplicateMembers } from "./utils/racha";
import { mergeTierMembers, getEmailsAdicionales, esTier2Forzado } from "./utils/tiers";
import { attachTtapiFromData } from "./utils/ttapi";
import { FUENTE_VACIA, mapearFuenteDaily } from "./utils/fuentesHoras";
import {
  cierreMes,
  resolverEstadoMes,
  ventanaMeses,
  type CierreMes,
  type EstadoTier,
} from "./utils/tierEstado";
import {
  TARIFA_BASE,
  TARIFA_EXCEDENTE,
  TARIFA_RACHA,
  TARIFA_T2_1,
  TARIFA_T2_2,
  TARIFA_T2_3,
  TARIFA_T2_4,
} from "./utils/tarifas";
import { supabase } from "./supabase";
import { CalidadFicha } from "./types";

// Invoice Portal Skeleton
function InvoicePortalSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-4 animate-pulse">
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2">
        {[...Array(7)].map((_, i) => (
          <div key={i} className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
            <div className="h-3 w-3/4 bg-slate-200 rounded mb-2" />
            <div className="h-6 w-1/2 bg-slate-200 rounded" />
          </div>
        ))}
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <div className="h-6 w-1/4 bg-slate-200 rounded mb-3" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="space-y-1">
              <div className="h-3 w-1/3 bg-slate-200 rounded" />
              <div className="h-8 w-full bg-slate-200 rounded" />
            </div>
          ))}
        </div>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {[...Array(16)].map((_, i) => (
                  <th key={i} className="px-3 py-2">
                    <div className="h-4 w-3/4 bg-slate-200 rounded" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...Array(8)].map((_, row) => (
                <tr key={row}>
                  {[...Array(16)].map((_, col) => (
                    <td key={col} className="px-3 py-2">
                      <div className={`h-3 w-${col < 3 ? "3/4" : "1/2"} bg-slate-200 rounded`} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/**
 * Lógica de rutas:
 *  - Sin ?agente=...    → vista general: Podio Top 3 + Salón de la Fama + Guerra de Células
 *  - Con ?agente=NOMBRE → vista individual del agente (AgentProgressHero + NextUnlockModule)
 * Las URLs de cada agente están listadas en aitrainer/podio/agent-urls.txt
 */
function readAgentFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("agente");
  if (!raw) return null;
  // Tolera el enlace de archivo pegado con un segundo `?`, p. ej.
  // `?agente=Richard+...?noviembre2026`: el token del mes se separa del nombre
  // para que el agente se resuelva igual.
  return decodeURIComponent(raw.split("?")[0]);
}

function readViewFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("view");
}

/**
 * Los registros que son "Asesor Comercial" NO participan en el podio: no
 * aparecen en el podio, salón de la fama, guerra de células ni en los
 * referidos, y su URL individual muestra "Agente no encontrado".
 *
 * En equipo_empowerlink el rol viaja dentro del nombre, con dos convenciones
 * reales verificadas en producción:
 *   - placeholder:      "Asesor Comercial 001", "Asesor Comercial 002", ...
 *   - nombre real + rol: "Alejandro Davila Comercial"
 * Por eso se detecta la palabra "comercial" como token independiente: cubre
 * ambas formas sin coincidir con nombres que la contengan dentro de otra
 * palabra (p. ej. "Comercialización").
 */
function isAsesorComercial(nombre: string | null | undefined): boolean {
  if (!nombre) return false;
  return /\bcomercial\b/.test(nombre.trim().toLowerCase());
}

export default function App() {
  const [members, setMembers] = useState<EquipoMember[]>([]);
  const supervisors = useMemo(() => getSupervisorStats(members), [members]);
  const [recruits, setRecruits] = useState<Recruit[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorEnv, setErrorEnv] = useState<string | null>(null);
  const [agentFromUrl, setAgentFromUrl] = useState<string | null>(() =>
    readAgentFromUrl()
  );
  const [viewFromUrl, setViewFromUrl] = useState<string | null>(() =>
    readViewFromUrl()
  );
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareUrlLoading, setShareUrlLoading] = useState(false);
  const [showHistorial, setShowHistorial] = useState(false);
  const [achievementGridShown, setAchievementGridShown] = useState(false);
  const [showSupervisorLeaderboard, setShowSupervisorLeaderboard] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [supabaseDown, setSupabaseDown] = useState(false);

  // Mantener agentFromUrl sincronizado con los cambios de URL (back/forward)
  useEffect(() => {
    const onPop = () => {
      setAgentFromUrl(readAgentFromUrl());
      setViewFromUrl(readViewFromUrl());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setErrorEnv(null);
    setSupabaseDown(false);

    try {
      const recruitsPromise = cleanupReferrals()
        .then(() => fetchRecruitsFromSupabase())
        .catch((err) => {
          setSupabaseDown(true);
          console.warn("[podio] reclutados no disponibles:", err);
          return [] as Recruit[];
        });

      // -------------------------------------------------------------------------
      // TIER EFECTIVO DEL MES (cambio automático de tarifa)
      // -------------------------------------------------------------------------
      // El tier del roster es estático; para saber el tier del mes activo se
      // necesitan las horas de los meses cerrados. Se carga la ventana
      // [M-3, M-2, M-1] (ver utils/tierEstado.ts): con ella se reconstruye el
      // estado aunque la BD todavía no tenga la fila de podio_tier_mes.
      const mesAct = mesActivo().mes;
      const ventana = ventanaMeses(mesAct); // ['M-3','M-2','M-1'] ascendente
      const [mesM3, mesM2, mesM1] = ventana;
      // Las filas diarias TTAI deben alcanzar hasta el inicio de la ventana:
      // la RPC acepta cualquier p_dias (mín. 1); se tope a 400 por prudencia.
      const diasTier2 = Math.min(
        400,
        Math.max(
          90,
          Math.ceil((Date.now() - Date.parse(`${mesM3}-01T12:00:00Z`)) / 86400000) + 7
        )
      );

      const [
        liveMembers,
        externalRoster,
        liveRecruits,
        dailyRows,
        mesRows,
        semanalRows,
        calidadRows,
        ajustesRows,
        tier2DailyRows,
        ttaiDailyRows,
        fieldmotionDailyRows,
        ttaiContributors,
        ttaiRejected,
        pagoOverrides,
        mesRowsM1,
        mesRowsM2,
        mesRowsM3,
        ajustesM1,
        ajustesM2,
        ajustesM3,
        tierMesRows,
      ] = await Promise.all([
        fetchMembersFromSupabase(),
        fetchExternalPodioRoster(),
        recruitsPromise,
        fetchDailyPodio(mesOverride() ? 180 : undefined),
        fetchPodioMes(mesAct),
        fetchPodioSemanal(),
        fetchCalidadFromSupabase().catch((_err) => {
          setSupabaseDown(true);
          return [] as CalidadFicha[];
        }),
        fetchAjustesManualesFromSupabase().catch((_err) => {
          setSupabaseDown(true);
          return [] as AjusteManual[];
        }),
        fetchTier2DailyPodio(diasTier2).catch((_err) => {
          console.warn("[podio] Tier 2 daily no disponible:", _err);
          return [] as PodioDiaRow[];
        }),
        fetchTtaiDailyPodio(diasTier2).catch((_err) => {
          console.warn("[podio] equipo_ttai daily no disponible:", _err);
          return [] as PodioEquipoFuenteDailyRow[];
        }),
        fetchFieldmotionDailyPodio(diasTier2).catch((_err) => {
          console.warn("[podio] equipo_fieldmotion daily no disponible:", _err);
          return [] as PodioEquipoFuenteDailyRow[];
        }),
        fetchTtapiContributorsFromSupabase().catch((_err) => {
          console.warn("[podio] roster TTAI no disponible:", _err);
          return new Map();
        }),
        fetchTtapiRejectedFromSupabase().catch((_err) => {
          console.warn("[podio] clips rechazados TTAI no disponibles:", _err);
          return new Map();
        }),
        fetchPagoOverridesFromSupabase().catch((_err) => {
          console.warn("[podio] overrides de pago no disponibles:", _err);
          return new Map();
        }),
        // Meses cerrados de la ventana del tier efectivo.
        fetchPodioMes(mesM1).catch(() => [] as PodioMesRow[]),
        fetchPodioMes(mesM2).catch(() => [] as PodioMesRow[]),
        fetchPodioMes(mesM3).catch(() => [] as PodioMesRow[]),
        fetchAjustesManualesMes(mesM1).catch(() => [] as AjusteManual[]),
        fetchAjustesManualesMes(mesM2).catch(() => [] as AjusteManual[]),
        fetchAjustesManualesMes(mesM3).catch(() => [] as AjusteManual[]),
        // Tier efectivo ya calculado en la BD (migración 20261211000000). [] si no existe.
        fetchPodioTierMes(mesM3, mesAct).catch(() => [] as PodioTierMesRow[]),
      ]);

      // Une Tier 1 y Tier 2 en UNA ficha por persona: si alguien aparece en
      // ambos, se conserva el historial/racha Tier 1 pero prevalece el badge
      // Tier 2 y la paga se calcula con las horas de equipo_tier2.
      const externalMembers: EquipoMember[] = externalRoster.map((row) => ({
        nombre: row.nombre,
        email: row.email,
        emails: row.emails,
        horas_aprobadas: "0",
        no_aprobadas: "0",
        supervisor: null,
        flag: null,
        tier: 2,
        tierBase: 2,
        miembro_key: `external:${normalizarNombre(row.nombre)}`,
      }));
      const unified = mergeTierMembers([...liveMembers, ...externalMembers]);
      // Deduplicar por nombre normalizado/email para fusionar alias en la BD
      // (ej. "Maite chacon" + "Maite Lorena Chacon Macias" → una sola ficha).
      const deduplicated = deduplicateMembers(unified);

      // INVARIANTE ANTI-DOBLE-CONTEO: un correo Tier 2 pertenece a UN solo
      // miembro. Los alias de getEmailsAdicionales solo se agregan si ese
      // correo no es el principal de otra ficha ni fue reclamado ya por otro
      // alias. Antes, correos de otras personas (p. ej. las cuentas TTAI de
      // Tayron) se sumaban en dos fichas distintas: la suya y la del dueño real.
      const correoPrincipalDe = new Map<string, string>();
      for (const m of deduplicated) {
        const email = String(m.email || "").trim().toLowerCase();
        if (email) correoPrincipalDe.set(email, m.nombre);
      }
      const correosReclamados = new Set<string>(correoPrincipalDe.keys());
      const unifiedWithEmails = deduplicated.map((m) => {
        const propios = new Set<string>();
        const principal = String(m.email || "").trim().toLowerCase();
        if (principal) propios.add(principal);
        const extra: string[] = [];
        const candidatosEmails = [
          ...getEmailsAdicionales(m.nombre),
          ...(Array.isArray(m.emails) ? m.emails : []),
        ];
        for (const raw of candidatosEmails) {
          const email = String(raw || "").trim().toLowerCase();
          if (!email || propios.has(email)) continue;
          const dueno = correoPrincipalDe.get(email);
          // El correo es el principal de otra ficha: sumarlo aquí duplicaría
          // las mismas horas para dos usuarios.
          if (dueno && dueno !== m.nombre) continue;
          if (correosReclamados.has(email)) continue;
          propios.add(email);
          correosReclamados.add(email);
          extra.push(email);
        }
        return extra.length > 0 ? { ...m, emails: extra } : m;
      });
      // TTAI ya viene de Supabase (roster + clips rechazados). El navegador no
      // llama la API: la Edge Function tier2-partner sincroniza cada hora.
      const unifiedWithTtapi = attachTtapiFromData(
        unifiedWithEmails,
        ttaiContributors,
        ttaiRejected,
        tier2DailyRows
      );

      // Indice email → nombre del podio para cruzar las filas diarias Tier 2.
      // Se incluyen TODOS los correos del miembro (principal + emails[]), no
      // solo el principal: las horas Tier 2 entran por identidad de correo.
      const emailToName = new Map<string, string>();
      for (const m of unifiedWithTtapi) {
        const emails = new Set<string>();
        if (m.email) emails.add(String(m.email).trim().toLowerCase());
        for (const e of m.emails ?? []) {
          const limpio = String(e || "").trim().toLowerCase();
          if (limpio) emails.add(limpio);
        }
        for (const email of emails) {
          emailToName.set(email, m.nombre);
        }
      }

      // Las filas Tier 2 SOLO se atribuyen por correo conocido del roster del
      // miembro. NO se hace fallback por nombre: un correo huérfano (identidad
      // duplicada o legacy de Train Them AI) terminaría aportando las mismas
      // horas a la misma persona y se sumarían dos veces en el mes.
      //
      // Regla: un (correo, fecha) se procesa UNA sola vez. Los correos que no
      // pertenecen al miembro no se suman a nadie; si son una cuenta legítima,
      // se agregan explícitamente en getEmailsAdicionales (utils/tiers.ts).
      const tier2DailyMapped: PodioDiaRow[] = [];
      const t2DiaVistos = new Set<string>();
      const t2SinRoster = new Set<string>();
      for (const r of tier2DailyRows) {
        const emailKey = String(r.email || "").trim().toLowerCase();
        if (!emailKey) continue;
        const podioName = emailToName.get(emailKey);
        if (!podioName) {
          // Correo sin roster: no se atribuye a nadie. Si trae horas, se avisa
          // para que se agregue como alias explícito solo si es una cuenta
          // legítima (nunca por coincidencia de nombre).
          if (r.horas_del_dia > 0 && !t2SinRoster.has(emailKey)) {
            t2SinRoster.add(emailKey);
            console.warn(
              `[podio] Tier 2 sin roster: ${emailKey} (${r.nombre}). Horas no atribuidas para evitar duplicados.`
            );
          }
          continue;
        }
        const claveDia = `${emailKey}|${r.fecha}`;
        if (t2DiaVistos.has(claveDia)) continue;
        t2DiaVistos.add(claveDia);
        tier2DailyMapped.push({ ...r, nombre: podioName });
      }

      // Mapeo diario de equipo_ttai (TTAI New Codes) y equipo_fieldmotion
      // (MCP FieldMotion) al nombre canónico del podio. Prioriza `nombre`
      // resuelto en BD (cubre fichas sin email), luego email exacto y luego
      // alias Gmail (+tag) único. Solo las horas aprobadas entran a dailyRows.
      const ttaiMapped = mapearFuenteDaily(
        unifiedWithTtapi,
        ttaiDailyRows,
        "equipo_ttai"
      );
      const fmMapped = mapearFuenteDaily(
        unifiedWithTtapi,
        fieldmotionDailyRows,
        "equipo_fieldmotion"
      );

      // Mezcla EmpowerLink (daily_podio) + Tier 2 legacy + TTAI New Codes + FieldMotion.
      const allDailyRows = [
        ...dailyRows,
        ...tier2DailyMapped,
        ...ttaiMapped.dailyRows,
        ...fmMapped.dailyRows,
      ];

      // Horas de Tier 1 del mes corriente por agente (desde dailyRows, filas
      // de fetchDailyPodio = equipo_empowerlink). Se usan para pagar a
      // TARIFA_BASE ($2.0/h) en un desglose separado para miembros fusionados
      // Tier 1 + Tier 2.
      // Mes activo (Caracas). Por defecto el corriente; el enlace oculto
      // `?noviembre2026` (u otro mes) lo sobreescribe para ver el archivo.
      const mesCorrente = mesActivo().mes;

      const horasTier1Map = new Map<string, number>();
      for (const r of dailyRows) {
        if (!r.fecha.startsWith(mesCorrente)) continue;
        // Todas las filas de daily_podio del mes corriente cuentan como
        // horasTier1 (equipo_empowerlink / scrapper). El campo `fuente`
        // indica el origen (empowerlink_ranking, empowerlink_rpc, tier_1, etc.)
        // pero no el tier del miembro, así que no se filtra por fuente aquí.
        const clave = normalizarNombre(r.nombre);
        horasTier1Map.set(clave, (horasTier1Map.get(clave) ?? 0) + r.horas_del_dia);
      }

      // Horas APROBADAS de Tier 2 DENTRO del mes (suma de los deltas diarios de
      // equipo_tier2_daily). Antes se usaba `ttapi.accepted_hours`, un acumulado
      // histórico que NO se reinicia al cambiar de mes: al empezar diciembre
      // mostraba las ~46h de noviembre de Richard. Con los deltas diarios el mes
      // arranca en 0 y crece solo con lo aprobado dentro del mes.
      const horasTier2ApiMap = new Map<string, number>();
      for (const r of tier2DailyMapped) {
        if (!String(r.fecha).startsWith(mesCorrente)) continue;
        const aprobadas = Number(r.horas_aprobadas_dia ?? r.horas_del_dia) || 0;
        const clave = normalizarNombre(r.nombre);
        horasTier2ApiMap.set(clave, (horasTier2ApiMap.get(clave) ?? 0) + aprobadas);
      }

      // Los placeholders "Asesor Comercial NNN" no aparecen en el podio.
      const podioMembers = unifiedWithTtapi.filter(
        (m) => !isAsesorComercial(m.nombre)
      );
      const podioRecruits = liveRecruits.filter(
        (r) => !isAsesorComercial(r.full_name)
      );

      const refStats = computeReferralStats(podioRecruits, podioMembers);

      // Índice de calidad por nombre (crudo y normalizado) para cruzar con
      // empowerlink_calidad (aviso_cliente, categoria, etc.).
      const calidadMap = new Map<string, CalidadFicha>();
      for (const c of calidadRows || []) {
        if (!c.nombre) continue;
        calidadMap.set(c.nombre, c);
        calidadMap.set(normalizarNombre(c.nombre), c);
      }

      // AJUSTE MANUAL del mes actual por agente (mas reciente por fecha si hay
      // varios para el mismo nombre). Indexado por nombre normalizado para
      // cruzar con equipo_empowerlink.nombre (misma clave que ?agente=).
      const ajustesMap = new Map<string, AjusteManual>();
      for (const a of ajustesRows || []) {
        if (!a.nombre) continue;
        const clave = normalizarNombre(a.nombre);
        const existente = ajustesMap.get(clave);
        if (!existente || a.ajuste_manual_fecha >= existente.ajuste_manual_fecha) {
          ajustesMap.set(clave, a);
        }
      }

      // RACHA SEMANAL (25h, domingo 8:01 pm → domingo 8:00 pm) y meta del mes.
      // Se calcula desde la foto semanal oficial (podio_semanal) y, para las
      // semanas que aún no están ahí, desde las horas REALES por día de
      // daily_podio. Se adjunta `racha` a cada fila para que todas las vistas la
      // lean sin recalcular ni volver a pedir datos.
      const rachaMap = construirRachaDailyMap(
        podioMembers,
        allDailyRows,
        mesRows,
        semanalRows,
        calidadMap
      );
      // Libro mayor del mes por día, con Tier 1 y Tier 2 separados. El panel EoD
      // lo usa para conciliar EmpowerLink + Tier 2 + ajuste manual + EoD sin
      // sumar dos veces las mismas horas (ver utils/conciliacion.ts).
      const diasMesMap = construirDiasMesMap(podioMembers, allDailyRows, mesCorrente);
      const ttaiMesMap = ttaiMapped.totalesPorMes.get(mesCorrente);
      const fmMesMap = fmMapped.totalesPorMes.get(mesCorrente);

      const conRacha = podioMembers.map((m) => {
        const clave = normalizarNombre(m.nombre);
        const racha = rachaMap.get(m.nombre) ?? null;
        const horasTier2Api = horasTier2ApiMap.get(clave) ?? 0;
        const ttaiMes = ttaiMesMap?.get(clave) ?? FUENTE_VACIA;
        const fmMes = fmMesMap?.get(clave) ?? FUENTE_VACIA;
        // Solo el mes en curso: sin fila de get_podio_mes el mes vale 0.
        // No se usa horas_aprobadas (acumulado histórico de equipo_empowerlink).
        const empowerlinkAprobadas = racha?.mesConDatos
          ? (racha.horasMesAprobadas ?? 0)
          : 0;
        return {
          ...m,
          racha,
          ajusteManual: ajustesMap.get(clave) ?? null,
          pagoOverride: pagoOverrides.get(clave) ?? null,
          horasTier1: horasTier1Map.get(clave) ?? 0,
          horasTier2Api,
          horasTtai: ttaiMes.aprobadas,
          horasFieldmotion: fmMes.aprobadas,
          horasFuentes: {
            empowerlink: empowerlinkAprobadas,
            ttai: {
              aprobadas: ttaiMes.aprobadas,
              pendientes: ttaiMes.pendientes,
              rechazadas: ttaiMes.rechazadas,
              registros: ttaiMes.registros,
            },
            fieldmotion: {
              aprobadas: fmMes.aprobadas,
              pendientes: fmMes.pendientes,
              rechazadas: fmMes.rechazadas,
              registros: fmMes.registros,
            },
            tier2Api: horasTier2Api,
          },
          diasMes: diasMesMap.get(m.nombre) ?? [],
        };
      });

      // -------------------------------------------------------------------------
      // TIER EFECTIVO DEL MES: cierre de cada mes de la ventana + fila de la BD
      // -------------------------------------------------------------------------
      const idxMesPorNombre = (rows: PodioMesRow[]) => {
        const map = new Map<string, PodioMesRow>();
        for (const r of rows || []) {
          if (!r?.nombre) continue;
          map.set(normalizarNombre(r.nombre), r);
        }
        return map;
      };
      const idxAjustesPorNombre = (rows: AjusteManual[]) => {
        const map = new Map<string, AjusteManual>();
        for (const a of rows || []) {
          if (!a?.nombre) continue;
          const clave = normalizarNombre(a.nombre);
          const existente = map.get(clave);
          if (!existente || a.ajuste_manual_fecha >= existente.ajuste_manual_fecha) {
            map.set(clave, a);
          }
        }
        return map;
      };

      // Aprobadas de fuentes externas por (mes, persona): equipo_tier2_daily +
      // equipo_ttai + equipo_fieldmotion (espejo de public.podio_cierre_mes).
      const ttaiPorMes = new Map<string, Map<string, { filas: number; horas: number }>>();
      const acumularExternaMes = (mes: string, clave: string, filas: number, horas: number) => {
        if (!mes || !clave) return;
        let porNombre = ttaiPorMes.get(mes);
        if (!porNombre) {
          porNombre = new Map();
          ttaiPorMes.set(mes, porNombre);
        }
        const previo = porNombre.get(clave) ?? { filas: 0, horas: 0 };
        previo.filas += filas;
        previo.horas += horas;
        porNombre.set(clave, previo);
      };
      for (const r of tier2DailyMapped) {
        acumularExternaMes(
          String(r.fecha || "").slice(0, 7),
          normalizarNombre(r.nombre),
          1,
          Number(r.horas_aprobadas_dia ?? r.horas_del_dia) || 0
        );
      }
      for (const mapaFuente of [ttaiMapped.totalesPorMes, fmMapped.totalesPorMes]) {
        for (const [mes, porNombre] of mapaFuente.entries()) {
          for (const [clave, resumen] of porNombre.entries()) {
            acumularExternaMes(mes, clave, resumen.filas, resumen.aprobadas);
          }
        }
      }

      const filasMesPorMes = new Map<string, Map<string, PodioMesRow>>([
        [mesM1, idxMesPorNombre(mesRowsM1)],
        [mesM2, idxMesPorNombre(mesRowsM2)],
        [mesM3, idxMesPorNombre(mesRowsM3)],
      ]);
      const ajustesPorMes = new Map<string, Map<string, AjusteManual>>([
        [mesM1, idxAjustesPorNombre(ajustesM1)],
        [mesM2, idxAjustesPorNombre(ajustesM2)],
        [mesM3, idxAjustesPorNombre(ajustesM3)],
      ]);

      // Cierre (horas + si hubo datos) de cada mes de la ventana por persona.
      const cierresPorMes = new Map<string, Map<string, CierreMes>>();
      for (const mes of ventana) {
        const porNombre = new Map<string, CierreMes>();
        const filasMes = filasMesPorMes.get(mes) ?? new Map<string, PodioMesRow>();
        const ajustesMes = ajustesPorMes.get(mes) ?? new Map<string, AjusteManual>();
        const ttaiMes =
          ttaiPorMes.get(mes) ?? new Map<string, { filas: number; horas: number }>();
        const claves = new Set<string>([
          ...filasMes.keys(),
          ...ajustesMes.keys(),
          ...ttaiMes.keys(),
        ]);
        for (const clave of claves) {
          const fila = filasMes.get(clave);
          const tt = ttaiMes.get(clave);
          const aj = ajustesMes.get(clave);
          const ajusteEnDolares = aj != null && (aj.ajuste_manual_dolares ?? 0) > 0;
          porNombre.set(
            clave,
            // ttaiPorMes ya acumula tier2Daily + equipo_ttai + equipo_fieldmotion;
            // no pasar fieldmotionFilas/fieldmotionHoras para evitar doble conteo.
            cierreMes({
              hayFilaMes: fila != null,
              horasAprobadasMes: fila?.horas_aprobadas_mes ?? null,
              ttaiFilas: tt?.filas ?? 0,
              ttaiHoras: tt?.horas ?? 0,
              hayAjuste: aj != null,
              ajusteHoras:
                aj != null && !ajusteEnDolares ? (aj.ajuste_manual_monto ?? 0) : 0,
            })
          );
        }
        cierresPorMes.set(mes, porNombre);
      }

      // Filas ya calculadas en la BD (public.podio_tier_mes) por (mes, persona).
      const tierDbPorMes = new Map<string, Map<string, EstadoTier>>();
      for (const fila of tierMesRows || []) {
        const mes = String(fila?.mes || "");
        if (!mes || !fila?.nombre) continue;
        let porNombre = tierDbPorMes.get(mes);
        if (!porNombre) {
          porNombre = new Map();
          tierDbPorMes.set(mes, porNombre);
        }
        porNombre.set(normalizarNombre(fila.nombre), {
          tier: (fila.tier === 2 ? 2 : fila.tier === 0 ? 0 : 1) as MemberTier,
          rango: fila.rango === "pro" || fila.rango === "elite" ? fila.rango : "base",
        });
      }

      // Se resuelve el tier de cada ficha: la BD manda (es la misma que usa la
      // nómina); sin fila se camina la ventana local. tierBase conserva el
      // tier del roster para la fuente de HORAS y los datos de contacto.
      const conTier = conRacha.map((m) => {
        const roster = (m.tier ?? 1) as MemberTier;
        const clave = normalizarNombre(m.nombre);
        const filasDb = new Map<string, EstadoTier>();
        const filaActiva = tierDbPorMes.get(mesAct)?.get(clave);
        if (filaActiva) filasDb.set(mesAct, filaActiva);
        for (const mes of ventana) {
          const fila = tierDbPorMes.get(mes)?.get(clave);
          if (fila) filasDb.set(mes, fila);
        }
        const cierres = ventana.map(
          (mes) =>
            cierresPorMes.get(mes)?.get(clave) ?? ({ conDatos: false, horas: 0 } as CierreMes)
        );
        const estado = resolverEstadoMes({
          mesActivo: mesAct,
          rosterTier: roster,
          filasDb,
          cierres,
          ventana,
        });
        // Personas forzadas Tier 2 (esTier2Forzado): la asignación de BD manda
        // y NUNCA degradan a Tier 1 por horas — espejo del parche de
        // podio_calcular_tier_mes en la migración 20261212000000. Sin este
        // override la fila de diciembre de Luis Díaz (cierre < 101h) mostraba
        // Tier 1 pese a estar en parTier2.
        const tierFinal = esTier2Forzado(m.nombre) && estado.tier === 1 ? 2 : estado.tier;
        const rangoFinal = tierFinal !== estado.tier ? "base" : estado.rango;
        return { ...m, tierBase: roster, tier: tierFinal, tierRango: rangoFinal };
      });

      const sorted = [...conTier].sort(
        (a, b) => getIngresoTotal(b, refStats) - getIngresoTotal(a, refStats)
      );

      setMembers(sorted);
      setRecruits(podioRecruits);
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

  const referralStats = computeReferralStats(recruits, members);

  // Horas aprobadas totales del equipo que se muestra en el podio: la misma
  // lista filtrada (sin Asesores Comerciales) que alimenta el ranking.
  // Se suman con getHorasMes() para que el total también sea del MES CORRIENTE
  // (horas_aprobadas − prev_month) y cuadre con lo que muestra cada ficha.
  const totalEquipoHoras =
    Math.round(
      members.reduce((sum, m) => sum + getHorasMes(m), 0) * 10
    ) / 10;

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

  // La llave del roster es el nombre CRUDO, pero la URL puede venir con el
  // nombre visible ("?agente=Elionira Juárez"): se aceptan las dos formas.
  // Tambien se normaliza el nombre recibido, para que variantes registrales
  // ("MARIA DEL VALLE VILLEGAS RAMIREZ") caigan en la misma ficha.
  const nombreUrl = agentFromUrl ? nombreVisible(agentFromUrl) : "";
  const targetAgent = agentFromUrl
    ? members.find((m) => m.nombre === agentFromUrl) ||
      members.find((m) => nombreVisible(m.nombre) === nombreUrl) ||
      members.find((m) => normalizarNombre(m.nombre) === normalizarNombre(agentFromUrl)) ||
      null
    : null;

  // Si la URL llego con un alias o con el nombre registral, se reescribe a la
  // URL canonica (nombre visible) sin recargar ni dejar historial duplicado.
  useEffect(() => {
    if (!targetAgent) return;
    const canonico = nombreVisible(targetAgent.nombre);
    if (!canonico || agentFromUrl === canonico) return;
    const url = new URL(window.location.href);
    url.searchParams.set("agente", canonico);
    window.history.replaceState({}, "", url.toString());
    setAgentFromUrl(canonico);
  }, [targetAgent, agentFromUrl]);

  // Obtener link de referido en runtime via RPC (fallback al JSON estatico)
  useEffect(() => {
    if (!targetAgent) { setShareUrl(null); return; }
    setShareUrlLoading(true);
    const loadUrl = async () => {
      try {
        if (!supabase) throw new Error("no supabase");
        const { data, error } = await supabase.rpc("get_apply_url", { p_member_name: targetAgent.nombre });
        if (error || !data?.[0]?.apply_url) throw new Error("rpc no result");
        setShareUrl(data[0].apply_url);
      } catch {
        try {
          const mod = await import("./data/applyUrls.json");
          const map = mod.default as Record<string, string>;
          setShareUrl(map[targetAgent.nombre] ?? null);
        } catch {
          setShareUrl(null);
        }
      } finally {
        setShareUrlLoading(false);
      }
    };
    loadUrl();
  }, [targetAgent]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F9FF]">
        <header className="bg-white border-b border-blue-100 shadow-xs">
          <div className="max-w-[560px] mx-auto px-4 py-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200 p-1 flex items-center justify-center shadow-xs">
              <img src="./logo.webp" alt="Comunidad ByP" width={40} height={40} className="w-full h-full object-contain" />
            </div>
            <div>
              <h1 className="text-base font-black tracking-tight text-slate-900 leading-none">Comunidad ByP</h1>
              <span className="text-[10px] font-bold text-blue-600">Dashboard Gamificado</span>
            </div>
          </div>
        </header>
        <div className="min-h-[calc(100vh-64px)] flex flex-col items-center justify-center gap-3">
          <div className="flex items-center gap-2" aria-hidden="true">
            <div className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-bounce" />
            <div className="w-2.5 h-2.5 rounded-full bg-violet-500 animate-bounce [animation-delay:0.15s]" />
            <div className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-bounce [animation-delay:0.3s]" />
          </div>
          <p role="status" className="text-xs font-medium text-slate-500">Sincronizando productividad…</p>
        </div>
        <ServiceWorkerUpdate />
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
        <div className="max-w-[560px] mx-auto px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200 p-1 flex items-center justify-center shadow-xs">
                <img
                  src="./logo.webp"
                  alt="Comunidad ByP"
                  width={40}
                  height={40}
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
            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              <button
                onClick={() => setShowHistorial((p) => !p)}
                className={`text-[9px] font-bold px-2 py-1 rounded-full border transition-colors ${
                  showHistorial
                    ? "bg-amber-100 border-amber-200 text-amber-800"
                    : "bg-slate-100 border-slate-200 text-slate-600"
                }`}
              >
                {showHistorial ? "Ocultar historial" : "Historial"}
              </button>

              <button
                onClick={() => setAchievementGridShown((p) => !p)}
                className={`text-[9px] font-bold px-2 py-1 rounded-full border transition-colors ${
                  achievementGridShown
                    ? "bg-blue-100 border-blue-200 text-blue-800"
                    : "bg-slate-100 border-slate-200 text-slate-600"
                }`}
              >
                {achievementGridShown ? "Ocultar logros" : "Logros"}
              </button>

              <button
                onClick={() => setShowSupervisorLeaderboard((p) => !p)}
                className={`text-[9px] font-bold px-2 py-1 rounded-full border transition-colors ${
                  showSupervisorLeaderboard
                    ? "bg-purple-100 border-purple-200 text-purple-800"
                    : "bg-slate-100 border-slate-200 text-slate-600"
                }`}
              >
                {showSupervisorLeaderboard ? "Ocultar líderes" : "Líderes"}
              </button>
            </div>
          </div>
          {!agentFromUrl && (
            <div className="flex items-center gap-2 mb-2">
              <label htmlFor="selector-mes" className="text-[10px] font-bold text-slate-500 shrink-0">
                Mes:
              </label>
              <select
                id="selector-mes"
                value={mesOverride() ?? mesActivo().mes}
                onChange={(e) => {
                  const actual = mesCaracas().mes;
                  const elegido = e.target.value;
                  // Cambio de mes = recarga con el token del mes (?noviembre2026).
                  // El mes corriente vuelve a la URL base, que se calcula sola.
                  window.location.href =
                    elegido === actual
                      ? window.location.pathname
                      : `${window.location.pathname}?${tokenMes(elegido)}`;
                }}
                className="flex-1 bg-slate-50 border border-slate-200 rounded-full px-3 py-1 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-300/40"
              >
                {mesesDisponibles().map((mes) => (
                  <option key={mes} value={mes}>
                    {etiquetaMes(mes)}
                    {mes === mesCaracas().mes ? " (actual)" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
          {!agentFromUrl && (
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar agente..."
                className="w-full bg-slate-50 border border-slate-200 rounded-full pl-8 pr-8 py-1.5 text-xs font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-300/40 focus:border-blue-300 transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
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

        {supabaseDown && (
          <div className="rounded-3xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
            <p className="font-bold">Supabase no responde temporalmente</p>
            <p className="text-amber-700 text-[11px]">
              Los datos pueden estar incompletos. Vuelve a intentarlo cuando se restablezca la conexión.
            </p>
            <button
              onClick={loadData}
              className="mt-1 px-4 py-2 rounded-full bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 active:scale-95 transition-all"
            >
              Reintentar
            </button>
          </div>
        )}

        {!errorEnv && members.length === 0 && !supabaseDown && (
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

        {viewFromUrl === "invoice" ? (
          <Suspense fallback={<InvoicePortalSkeleton />}>
            <InvoicePortal />
          </Suspense>
        ) : agentFromUrl ? (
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
                    key={targetAgent.nombre}
                    member={targetAgent}
                    referralStats={referralStats}
                  />
                </section>
                <section>
                  <NextUnlockModule member={targetAgent} />
                </section>
{/* REFERIDOS DE ESTE AGENTE */}
                <section>
                  <div className="rounded-3xl bg-white border border-blue-100 p-5 shadow-[0_4px_24px_-10px_rgba(2,132,199,0.1)] space-y-4">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2.5 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600">
                        <Users className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-slate-900">Mis Referidos</h3>
                        <p className="text-[11px] text-slate-500 font-medium">
                          $0.20/h por cada referido con 51h+ este mes
                        </p>
                      </div>
                    </div>

                    {/* COMPARTE ESTE LINK PARA REFERIR */}
                    {(() => {
                      if (shareUrlLoading) {
                        return (
                          <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 via-sky-50 to-blue-50 p-3.5 space-y-2 animate-pulse">
                            <div className="h-3 w-48 bg-blue-200/60 rounded-full" />
                            <div className="h-8 w-full bg-blue-200/40 rounded-lg" />
                          </div>
                        );
                      }
                      const myUrl = shareUrl;
                      if (!myUrl) return null;
                      return (
                        <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 via-sky-50 to-blue-50 p-3.5 space-y-2">
                          <p className="text-[10px] font-black uppercase tracking-widest text-blue-700 flex items-center gap-1.5">
                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                            </svg>
                            Comparte este link para referir
                          </p>
                          <p className="text-[11px] text-slate-600 leading-snug font-medium">
                            Refiere y gana: por cada usuario que se registre con tu link,
                            ganas $0.20 por hora de cada referido que alcance 51h en el mes.
                            Si un referido hace menos de 51h, no genera comisión.
                          </p>
                          <div className="flex items-center gap-2">
                            <input
                              readOnly
                              value={myUrl}
                              onFocus={(e) => e.target.select()}
                              className="w-full min-w-0 bg-white border border-blue-200 rounded-lg px-2.5 py-1.5 text-[10px] font-mono text-slate-700 focus:outline-none"
                            />
                            <button
                              onClick={() => {
                                navigator.clipboard?.writeText(myUrl).catch(() => {});
                              }}
                              className="shrink-0 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-[10px] font-black hover:bg-blue-700 active:scale-95 transition-all"
                            >
                              Copiar
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                    {(() => {
                      const nombreAgentNorm = normalizarNombre(targetAgent.nombre);
                      const myStat = referralStats.find((s) =>
                        coincideReferidor(s.referrerName, nombreAgentNorm)
                      );
                      if (!myStat || myStat.referidos.length === 0) {
                        return (
                          <div className="py-4 text-center">
                            <p className="text-xs text-slate-400 italic">
                              Este agente no ha referido a nadie aún.
                            </p>
                          </div>
                        );
                      }
                      return (
                        <div className="space-y-2">
                          {myStat.referidos.map((recruit) => {
                            const hrs = recruit.horas_aprobadas_mock || 0;
                            const califica = hrs >= 51;
                            const comision = califica ? hrs * 0.2 : 0;
                            const parts = nombreVisible(recruit.full_name).split(/\s+/).filter(Boolean);
                            const shortName = parts.length <= 1 ? (parts[0] ?? "") : parts[0] + " " + parts[1].charAt(0);
                            return (
                              <div key={recruit.id} className={"flex items-center justify-between rounded-2xl px-4 py-3 border transition-all " + (califica ? "bg-emerald-50/80 border-emerald-200" : "bg-white border-slate-100")}>
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className={"w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 " + (califica ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500")}>
                                    {shortName.charAt(0).toUpperCase()}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-slate-800 truncate">{shortName}</div>
                                    <div className="flex items-center gap-1.5 mt-0.5">
                                      <div className="h-1.5 w-16 rounded-full bg-slate-100 overflow-hidden">
                                        <div className={"h-full rounded-full transition-all " + (califica ? "bg-emerald-500" : "bg-blue-400")} style={{ width: Math.min(100, hrs) + "%" }} />
                                      </div>
                                      <span className="text-[10px] font-mono font-bold text-slate-500">{hrs.toFixed(0)}h</span>
                                    </div>
                                  </div>
                                </div>
                                <div className="shrink-0">
                                  {califica ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 border border-emerald-200 text-emerald-700 text-[9px] font-black">
                                      <CheckCircle className="w-3 h-3" /> +${comision.toFixed(2)}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-400 text-[9px] font-bold">
                                      <Clock className="w-3 h-3" />{Math.max(0, 51 - hrs).toFixed(0)}h
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                          <div className="pt-1 text-center">
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-500 bg-slate-50 rounded-full px-3 py-1.5 border border-slate-200">
                              +{formatCurrency(myStat.bonusTotal)} · {myStat.referidosCalificados} de {myStat.totalReferidos} calificados
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </section>
              </>
            ) : (
              <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center space-y-2 shadow-xs">
                <p className="text-sm font-black text-slate-800">
                  Agente no encontrado
                </p>
                <p className="text-xs text-slate-500 leading-relaxed break-all">
                  No existe ningún miembro con el nombre "{nombreVisible(agentFromUrl)}" en el equipo.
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
            {searchQuery && (
              <section>
                <div className="rounded-3xl bg-white border border-blue-100 p-4 shadow-[0_4px_24px_-10px_rgba(2,132,199,0.1)] space-y-3">
                  <div className="flex items-center gap-2">
                    <Search className="w-4 h-4 text-blue-600" />
                    <h3 className="text-sm font-black text-slate-900">
                      Resultados de búsqueda
                    </h3>
                    <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                      {members.filter(m => coincideNombre(searchQuery, m.nombre)).length}
                    </span>
                  </div>
                  {members.filter(m => coincideNombre(searchQuery, m.nombre)).length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-4">
                      No se encontraron agentes con "{searchQuery}"
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {members.filter(m => coincideNombre(searchQuery, m.nombre)).slice(0, 10).map((member) => (
                        <button
                          key={member.nombre}
                          onClick={() => {
                            openAgent(member.nombre);
                            setSearchQuery("");
                          }}
                          className="w-full flex items-center justify-between rounded-2xl px-3 py-2.5 bg-slate-50 hover:bg-blue-50 border border-slate-100 hover:border-blue-200 transition-all text-left"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center font-black text-white text-xs shrink-0">
                              {inicialesNombre(member.nombre)}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-800 truncate">
                                {nombreVisible(member.nombre)}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {member.supervisor || "Comunidad ByP"}
                              </div>
                            </div>
                          </div>
                          <ArrowLeft className="w-3.5 h-3.5 text-slate-400 rotate-180 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {members.length > 0 && !searchQuery && (
              <section>
                <Suspense
                  fallback={
                    <div className="p-4 text-center text-slate-500 text-[10px] animate-fade-in">
                      Cargando…
                    </div>
                  }
                >
                  <PodiumSpotlight
                    members={searchQuery ? members.filter(m => coincideNombre(searchQuery, m.nombre)) : members}
                    referralStats={referralStats}
                    onSelectAgent={openAgent}
                  />
                </Suspense>
              </section>
            )}

            {members.length > 0 && (
              <section>
                <Suspense
                  fallback={
                    <div className="p-4 text-center text-slate-500 text-[10px] animate-fade-in">
                      Cargando…
                    </div>
                  }
                >
                  <RachaResumen members={searchQuery ? members.filter(m => coincideNombre(searchQuery, m.nombre)) : members} />
                </Suspense>
              </section>
            )}

            {showHistorial && members.length > 0 && (
              <section>
                <Suspense
                  fallback={
                    <div className="p-4 text-center text-slate-500 text-[10px] animate-fade-in">
                      Cargando…
                    </div>
                  }
                >
                  <HistorialRachasGrid members={searchQuery ? members.filter(m => coincideNombre(searchQuery, m.nombre)) : members} />
                </Suspense>
              </section>
            )}

            {members.length > 0 && (
              <section>
                <Suspense
                  fallback={
                    <div className="p-4 text-center text-slate-500 text-[10px] animate-fade-in">
                      Cargando…
                    </div>
                  }
                >
                  <HallOfFame
                    members={searchQuery ? members.filter(m => coincideNombre(searchQuery, m.nombre)) : members}
                    currentAgentName=""
                    referralStats={referralStats}
                    onSelectAgent={openAgent}
                  />
                </Suspense>
              </section>
            )}

            {members.length > 0 && !searchQuery && (
              <section>
                <Suspense
                  fallback={
                    <div className="p-4 text-center text-slate-500 text-[10px] animate-fade-in">
                      Cargando…
                    </div>
                  }
                >
                  <CellWar members={members} />
                </Suspense>
              </section>
            )}

            {recruits.length > 0 && referralStats.length > 0 && !searchQuery && (
              <section>
                <Suspense
                  fallback={
                    <div className="p-4 text-center text-slate-500 text-[10px] animate-fade-in">
                      Cargando…
                    </div>
                  }
                >
                  <ReferralLeaderboard
                    referralStats={referralStats}
                    allRecruits={recruits}
                  />
                </Suspense>
              </section>
            )}

            {members.length > 0 && referralStats.length > 0 && !searchQuery && (
              <section>
                <Suspense
                  fallback={
                    <div className="p-4 text-center text-slate-500 text-[10px] animate-fade-in">
                      Cargando…
                    </div>
                  }
                >
                  <ReferralMiniCards
                    referralStats={referralStats}
                    currentAgentName=""
                  />
                </Suspense>
              </section>
            )}

            {recruits.length > 0 && !searchQuery && (
              <section>
                <Suspense
                  fallback={
                    <div className="p-4 text-center text-slate-500 text-[10px] animate-fade-in">
                      Cargando…
                    </div>
                  }
                >
                  <RobotAvatar
                    horas={totalEquipoHoras}
                    enRacha={false}
                  />
                </Suspense>
              </section>
            )}

            {showHistorial && members.length > 0 && (
              <section>
                <Suspense
                  fallback={
                    <div className="p-4 text-center text-slate-500 text-[10px] animate-fade-in">
                      Cargando…
                    </div>
                  }
                >
                  <DuelArena members={members} />
                </Suspense>
              </section>
            )}

            {achievementGridShown && (
              <section>
                <Suspense
                  fallback={
                    <div className="p-4 text-center text-slate-500 text-[10px] animate-fade-in">
                      Cargando…
                    </div>
                  }
                >
                  <AchievementGrid
                    members={members}
                    supervisors={supervisors}
                  />
                </Suspense>
              </section>
            )}

            {showSupervisorLeaderboard && members.length > 0 && (
              <section>
                <Suspense
                  fallback={
                    <div className="p-4 text-center text-slate-500 text-[10px] animate-fade-in">
                      Cargando…
                    </div>
                  }
                >
                  <SupervisorLeaderboard
                    members={members}
                  />
                </Suspense>
              </section>
            )}
          </>
        )}

        <footer className="pt-2 pb-6 text-center space-y-1">
          <p className="text-[10px] font-bold text-slate-400">
            Comunidad ByP • Robot Androide Gamificado • Conectado a Supabase
          </p>
          <p className="text-[10px] font-black text-slate-500">
            Tier 0 · ${TARIFA_BASE.toFixed(2)}/h plano.
          </p>
          <p className="text-[10px] font-black text-slate-500">
            Tier 1 · racha semanal de 25h (cierra domingo 8:00 pm) · $
            {TARIFA_BASE.toFixed(2)}/h hasta 100h del mes · $
            {TARIFA_RACHA.toFixed(2)}/h al alcanzar 100h · $
            {TARIFA_EXCEDENTE.toFixed(2)}/h por hora extra.
          </p>
          <p className="text-[10px] font-black text-slate-500">
            Tier 2 · ${TARIFA_T2_1.toFixed(2)}/h de 1 a 50h · ${TARIFA_T2_2.toFixed(2)}/h de 51 a 80h · $
            {TARIFA_T2_3.toFixed(2)}/h de 81 a 100h · ${TARIFA_T2_4.toFixed(2)}/h desde 101h
            (tarifa única sobre el total del mes).
          </p>
          <p className="text-[11px] font-black text-slate-500 mt-1">
            Total equipo: {totalEquipoHoras}h
          </p>
        </footer>

        <ServiceWorkerUpdate />
      </div>
    </div>
  );
}
