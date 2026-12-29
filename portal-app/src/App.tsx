import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import logoUrl from './assets/logo.png';
import CandidateRegistration from './components/CandidateRegistration/CandidateRegistrationFlow';
import { createPortal } from 'react-dom';
import { useSupabaseAuth, supabase } from './hooks/useSupabaseAuth';
import { AdminDashboard, type AdminTab } from './components/AdminDashboard';
import { useCalidadEmpowerlink } from './hooks/useCalidadEmpowerlink';
import { useBonusReferidos } from './hooks/useBonusReferidos';
import ComercioDetallePortal, { type ComercioDetalle } from './components/ComercioDetallePortal';
import ReferralBonusDashboard from './components/ReferralBonusDashboard';
import {
  type Periodo,
  periodoActual,
  esPeriodoActual,
  listaPeriodos,
  rangoPeriodo,
  labelPeriodo,
  clavePeriodo,
  parseClavePeriodo,
} from './lib/periodo';
import { InstallPWA } from './components/InstallPWA';
import {
  showToast,
  type ActionState,
} from './lib/empowerlinkActions';
import { materials, type MaterialItem } from './data/materials';
import {
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Users,
  TrendingUp,
  Clock,
  LayoutDashboard,
  FileText,
  Sun,
  Moon,
  Link2,
  Image,
  Video,
  ClipboardList,
  Smartphone,
  ExternalLink,
  ChevronDown,
  HelpCircle,
  MessageSquare,
  Phone,
  Download,
  Trash2,
  Globe,
  Flame,
  TrendingDown,
  Search,
  X,
  Pause,
  Play,
  SlidersHorizontal,
  RotateCcw,
  AlertCircle,
  Check,
  Ban,
  UserCheck,
  Loader2,
  Copy,
  Eye,
  Wallet,
  Truck,
} from 'lucide-react';
import { BorderBeam } from './components/magicui/border-beam';
import { AnimatedGridPattern } from './components/magicui/animated-grid-pattern';
import {
  construirRachaMap,
  tieneRacha,
  normalizarNombre,
  parseHoras,
  META_DIARIA_HORAS,
  DIAS_HISTORIAL_RACHA,
  type RachaInfo,
  type SnapshotRow,
} from './lib/racha';
import { useLoginHoy } from './hooks/useLoginHoy';
import { useActividadMinute } from './hooks/useActividadMinute';
import { estadoVisible } from './lib/actividad';
import {
  fetchRecruitsSinAprobar,
  aprobarReferido,
  rechazarReferido,
  fetchPendientesTtai,
  aprobarTtai,
  rechazarTtai,
  type RecruitSinAprobar,
  type PendienteTtai,
} from './lib/supabaseClient';
import {
  construirLoginHoy,
  cruzarHeadmount,
  tieneLoginHoy,
  sinLogin as filtrarSinLogin,
  sinMeta as filtrarSinMeta,
  noEncontrados,
  type LoginHoyMiembro,
} from './lib/loginHoy';
import { usePagos } from './hooks/usePagos';
import {
  construirPagosMap,
  sinFilaPago,
  type EstadoPago,
} from './lib/pagos';
import MaterialesGuias from './components/MaterialesGuias';
import OnboardingSection from './components/Onboarding/OnboardingSection';
import ComodatoPool from './components/Onboarding/ComodatoPool';
import EnviosSection from './components/Envios/EnviosSection';
import { usePendientesEnvios } from './lib/envios';
import InformeDiarioWrapper from './components/InformeDiarioWrapper';
import { SupervisorCheckins } from './components/SupervisorCheckins';
import { AgentProfileModal } from './components/AgentProfileModal';
import { nombreVisible, inicialesNombre, coincideNombre } from './lib/nombre';
import { useActivacionAuto } from './hooks/useActivacionAuto';
import { resumenActivacion, type ActivacionMiembro } from './lib/activacionAuto';
// import { useTTAIEquipoTier2, type TTAIMember } from './lib/ttai'; // OLD Tier 2 API disabled, new tier 2 uses same logic as tier 1


const BUILD_VERSION = '2026-11-09-v3.9.1';
const APP_VERSION = '3.9';

console.log(`[Portal App] Build: ${BUILD_VERSION}`);
console.log(`app version ${APP_VERSION}`);

type Section = 'dashboard' | 'pool' | 'leaderboard' | 'global' | 'materials' | 'informediario' | 'onboarding' | 'envios' | 'admin';

interface NavItem {
  id: Section;
  label: string;
  icon: React.ElementType;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Panel', icon: LayoutDashboard },
  { id: 'pool', label: 'Pool', icon: Users },
  { id: 'envios', label: 'Envíos', icon: Truck },
  { id: 'materials', label: 'Materiales', icon: FileText },
];

// Onboarding ya NO es una pagina aparte: vive dentro de Panel (arriba de
// "Mi equipo") para supervisor y admin. La ruta /portal-app/onboarding sigue
// funcionando por compatibilidad (seccion onboarding mas abajo).
function getNavItems(_role: 'supervisor' | 'reclutador' | 'admin' | null): NavItem[] {
  return [...NAV_ITEMS];
}

/** Subrutas que abren una sección (cada una necesita su index.html, ver Vite). */
function seccionDeLaRuta(): Section | null {
  // La base es /portal-app/, así que /portal-app/envios -> envios
  const ruta = /^\/portal-app\/(admin|onboarding|envios)\/?$/.exec(window.location.pathname);
  return ruta ? (ruta[1] as Section) : null;
}

/**
 * Menú EXCLUSIVO del panel de administración: cuando section === 'admin' el
 * sidebar (y el bottom-nav móvil) muestran SOLO estas tres entradas — el menú
 * lateral pedido en /portal-app/admin. "Volver" sale al NAV normal.
 */
interface AdminNavItem {
  id: AdminTab;
  label: string;
  icon: React.ElementType;
}

const ADMIN_NAV: AdminNavItem[] = [
  { id: 'agentes', label: 'Agentes', icon: Users },
  { id: 'roster', label: 'Roster', icon: Link2 },
  { id: 'vercomo', label: 'Ver como', icon: Eye },
  { id: 'finanzas', label: 'Finanzas', icon: Wallet },
  { id: 'freelancers', label: 'Freelancers', icon: UserCheck },
];

function getAdminNavItems(role: 'supervisor' | 'reclutador' | 'admin' | null): AdminNavItem[] {
  return role === 'admin' ? ADMIN_NAV : ADMIN_NAV.filter((item) => item.id !== 'roster' && item.id !== 'freelancers');
}

// Envíos del formulario de aitrainer que aparecen en el Pool del portal.
// "formulario-aitrainer" tiene columnas distintas a aileads, por eso su propio tipo.
interface FormularioAitrainerLead {
  id: string;
  nombre: string | null;
  whatsapp: string | null;
  email?: string | null;
  id_number?: string | null;
  dispositivo: string | null;
  disponibilidad_100h: string | null;
  confirmo_venezuela: boolean | null;
  confirmo_fibra: boolean | null;
  confirmo_calidad: boolean | null;
  confirmo_sin_caras: boolean | null;
  confirmo_headmount: boolean | null;
  fit_score: number | null;
  entrega_headmount: string | null;
  respuestas_quiz: unknown | null;
  claimed_by: string | null;
  claimed_at: string | null;
  created_at: string | null;
  disqualified: boolean | null;
  disqualified_at: string | null;
  disqualified_by: string | null;
  disqualified_by_email: string | null;
  disqualification_reason: string | null;
  /** Vinculo con el registro de apply (trigger de vinculo quiz<->apply). */
  recruit_id?: string | null;
  /** Embed de recruits cuando se trajo con recruit:recruit_id(...). */
  recruit?: { id: string; full_name: string | null; status: string | null } | null;
  /** true si la persona ya aplicó (recruit_id o match normalizado con recruits/sinaprobar). */
  aplicado?: boolean;
}

/** Redondea un string opcional de horas a 2 decimales, ej: "20,35" -> "20.35" */
function formatHours(val: string | null): string {
  const num = parseHoras(val);
  return num.toFixed(2);
}

/** Detecta fallos de red (sin respuesta del servidor) y devuelve un mensaje accionable. */
function friendlyNetworkMessage(e: any, fallback: string): string {
  const raw = e?.message || '';
  const isNetwork =
    raw === 'Failed to fetch' ||
    raw === 'NetworkError' ||
    raw === 'Network request failed' ||
    raw === 'fetch failed' ||
    raw === 'TypeError: Failed to fetch' ||
    /Failed to fetch|Network(Error| request failed)|fetch failed/i.test(raw) ||
    /ERR_PROXY_CONNECTION_FAILED|ERR_CONNECTION|NETWORK_ERROR|ECONNRESET|ENOTFOUND/i.test(raw);
  if (isNetwork) {
    return 'No se pudo conectar con el servidor (error de red). Verifica tu conexión a internet, proxy o VPN e intenta de nuevo.';
  }
  return raw || fallback;
}

const PODIO_BASE = 'https://bypsolutionsbpo.com/aitrainer/podio/';

function podioUrl(name: string): string {
  return `${PODIO_BASE}?agente=${encodeURIComponent(name)}`;
}

// A member's `flag` is considered "blocking" (renders as Pendiente / red alert)
// only when it is a non-empty value that is NOT one of the informational
// notes: "datos bancarios" or "0". An empty flag, "0", or "datos bancarios"
// means the member is fine and should show as Aprobado (green).
function isBlockingFlag(flag: string | null): boolean {
  if (!flag || !flag.trim()) return false;
  const normalized = flag.trim().toLowerCase();
  if (normalized === 'datos bancarios') return false;
  if (normalized === '0') return false;
  return true;
}

// Los miembros cuyo nombre es un placeholder "Asesor Comercial" (p. ej.
// "Asesor Comercial 001") no forman parte de "Mi equipo": se listan aparte
// en su propia sección "Asesores Comerciales activos" y solo con su número.
function isAsesorComercial(nombre: string | null | undefined): boolean {
  return !!nombre && nombre.trim().toLowerCase().startsWith('asesor comercial');
}

interface Leader {
  id: string;
  name: string;
  shortName: string;
  score: number;
  teamSize: number;
  over100: number;
  over150: number;
  positionChange: number;
}

function useLeaderboard(period: string = 'global') {
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLeaderboard = async () => {
      try {
        const { data, error } = await supabase.rpc('get_ranking', { p_period: period });

        if (error) throw error;

        const leaders = (data || []).map((r: any) => {
          const full = r.recruiter_name || '';
          const parts = full.trim().split(/\s+/);
          const short = parts.length >= 2 ? `${parts[0]} ${parts[1]}` : full;
          return {
            id: r.recruiter_id,
            name: full,
            shortName: short,
            score: Number(r.score) || 0,
            teamSize: Number(r.team_size) || 0,
            over100: Number(r.over_100) || 0,
            over150: Number(r.over_150) || 0,
            positionChange: Number(r.position_change) || 0,
          };
        });

        setLeaders(leaders);
      } catch (err: any) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchLeaderboard();
  }, [period]);

  return { leaders, loading };
}

/**
 * Snapshots diarios del equipo (public.equipo_snapshot) vía la RPC SECURITY
 * DEFINER get_podio_snapshots (concedida a anon/authenticated), usados para
 * reconstruir la racha de cada agente (25h/semana, ver src/lib/racha.ts).
 * Si la RPC falla o no existe se devuelve [] sin romper la página: los KPIs
 * de racha muestran "—" en lugar de datos erróneos.
 */
function useSnapshots(dias: number = DIAS_HISTORIAL_RACHA) {
  const [snapshots, setSnapshots] = useState<SnapshotRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    const load = async () => {
      try {
        const { data, error } = await supabase.rpc('get_podio_snapshots', { p_dias: dias });
        if (cancel) return;
        if (error) {
          console.warn('[portal] get_podio_snapshots no disponible:', error.message);
          setSnapshots([]);
        } else {
          setSnapshots((data || []) as SnapshotRow[]);
        }
      } catch (e: any) {
        console.warn('[portal] no se pudieron cargar los snapshots de racha:', friendlyNetworkMessage(e, 'error de red'));
        if (!cancel) setSnapshots([]);
      } finally {
        if (!cancel) setLoading(false);
      }
    };
    load();
    return () => { cancel = true; };
  }, [dias]);

  return { snapshots, loading };
}

type AccionInactivacion = 'debe_devolver' | 'no_reingresar' | 'reingreso_recomendado' | 'devuelto' | 'inhabilitar' | 'agregar_guia';

interface EquipoMember {
  nombre: string;
  horas_aprobadas: string | null;
  no_aprobadas: string | null;
  supervisor: string | null;
  flag: string | null;
  participante_id: string | null;
  tiene_headmount: boolean;
  estado: EstadoAgente | null;
  inactivados: boolean;
  estado_devolucion_headmount: string | null;
  guia_devolucion_headmount: string | null;
  reingreso_recomendado: boolean | null;
  comentario_reingreso: string | null;
  motivo_inactivacion: string | null;
  /** true para filas que vienen de equipo_tier2 (solo lectura en Global). */
  es_tier2?: boolean;
  /**
   * Nivel mensual asignado por rpc_asignar_niveles_mensual():
   * oro = Tier 2, plata = Tier 1 (default), bronce = Tier 0.
   */
  nivel?: 'oro' | 'plata' | 'bronce' | null;
}

/**
 * Los miembros Tier 2 llegan por get_equipo() con `participante_id` sintético
 * "t2:<uuid>". El uuid es la llave de equipo_tier2 (y de minute_credentials).
 */
function tier2EquipoId(member: Pick<EquipoMember, 'participante_id'>): string | null {
  const id = member.participante_id;
  if (!id || !id.startsWith('t2:')) return null;
  const uuid = id.slice(3);
  return uuid || null;
}

/**
 * Tier mostrado en "Mi equipo".
 *   bronce -> Tier 0 · oro -> Tier 2 · plata -> Tier 1.
 * Las filas vinculadas a equipo_tier2 (participante_id "t2:") tambien cuentan
 * como Tier 2, igual que el merge Tier 1 + Tier 2 del podio. Sin nivel se
 * asume plata (Tier 1), el default de la BD.
 */
function esTier2Forzado(nombre: string): boolean {
  const n = normalizarNombre(nombre);
  return (
    n.includes("florimelda") ||
    (n.includes("luis") && n.includes("diaz")) ||
    n.includes("fihama") ||
    (n.includes("maria") && n.includes("villegas")) ||
    (n.includes("dennych") && n.includes("pino")) ||
    (n.includes("liliana") && n.includes("castro")) ||
    (n.includes("oscar") && n.includes("flores") && n.includes("henriquez")) ||
    (n.includes("yoscary") && n.includes("mata")) ||
    (n.includes("tayron") && n.includes("alvarez") && n.includes("mata")) ||
    (n.includes("maite") && n.includes("chacon") && (n.includes("lorena") || n.includes("macias")))
  );
}

function tierNumeroDe(
  member: Pick<EquipoMember, 'nivel' | 'participante_id' | 'nombre'>,
): 0 | 1 | 2 {
  const nivel = String(member.nivel || '').toLowerCase();
  if (nivel === 'bronce') return 0;
  if (nivel === 'oro') return 2;
  if (tier2EquipoId(member)) return 2;
  if (esTier2Forzado(member.nombre || '')) return 2;
  return 1;
}

const STOP_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'el', 'un', 'una']);

function tokensSignificativos(nombre: string): string[] {
  return normalizarNombre(nombre)
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

/**
 * Parejas de tokens que identifican a la misma persona entre el nombre completo
 * y el nombre corto del roster Tier 2. Mismas parejas que el podio (fuente de
 * verdad) para no mostrar dos fichas de la misma persona.
 */
function parTier2(nombre: string): string | null {
  const n = normalizarNombre(nombre);
  const pares: [string, string][] = [
    ['dennych', 'pino'],
    ['liliana', 'castro'],
    ['fihama', 'villarroel'],
    ['luis', 'diaz'],
    ['maria', 'villegas'],
    ['maite', 'chacon'],
  ];
  for (const [a, b] of pares) {
    if (n.includes(a) && n.includes(b)) return `${a}:${b}`;
  }
  return null;
}

function esMismaPersona(a: string, b: string): boolean {
  if (normalizarNombre(a) === normalizarNombre(b)) return true;
  const pa = parTier2(a);
  const pb = parTier2(b);
  if (pa && pa === pb) return true;
  const ta = tokensSignificativos(a);
  const tb = tokensSignificativos(b);
  if (ta.length < 2 || tb.length < 2) return false;
  const comunes = ta.filter((t) => tb.includes(t)).length;
  return comunes >= 3 && comunes >= Math.min(ta.length, tb.length) * 0.5;
}

function deduplicarMiembros<T extends Pick<EquipoMember, 'nombre' | 'supervisor' | 'participante_id' | 'horas_aprobadas'>>(rows: T[]): T[] {
  const resultado: T[] = [];

  for (const row of rows) {
    let reemplazado = false;
    for (let i = 0; i < resultado.length; i++) {
      if (esMismaPersona(row.nombre, resultado[i].nombre)) {
        const existenteEsT2 = resultado[i].participante_id?.startsWith('t2:');
        const rowEsT2 = row.participante_id?.startsWith('t2:');
        const horasExistente = parseHoras(resultado[i].horas_aprobadas);
        const horasRow = parseHoras(row.horas_aprobadas);
        if (rowEsT2 && !existenteEsT2) {
          // Conserva las horas ya registradas cuando la ficha Tier 2 viene a 0.
          resultado[i] = horasRow >= horasExistente ? row : { ...row, horas_aprobadas: resultado[i].horas_aprobadas };
        } else if (!rowEsT2 && existenteEsT2) {
          if (horasRow > horasExistente) {
            resultado[i] = { ...resultado[i], horas_aprobadas: row.horas_aprobadas };
          }
        } else if (rowEsT2 === existenteEsT2 && !resultado[i].supervisor && row.supervisor) {
          resultado[i] = row;
        }
        reemplazado = true;
        break;
      }
    }
    if (!reemplazado) {
      resultado.push(row);
    }
  }

  return resultado;
}

function useEquipoEmpowerlink(recruiterId: string | undefined) {
  const [team, setTeam] = useState<EquipoMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reloadTeam = useCallback(async () => {
    if (!recruiterId) {
      setTeam([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const { data, error } = await supabase.rpc('get_equipo', { p_supervisor_id: recruiterId });
      if (error) throw error;
      setTeam(deduplicarMiembros(((data || []) as EquipoMember[]).filter((m) => !/barbara.*mata.*lanza|carolina.*mata.*lanza/i.test(String(m.nombre || "")))));
    } catch (err: any) {
      setError(err.message || 'Error al cargar equipo');
    } finally {
      setLoading(false);
    }
  }, [recruiterId]);

  useEffect(() => {
    void reloadTeam();
  }, [reloadTeam]);

  const regularTeam = team.filter((m) => !isAsesorComercial(m.nombre));
  const activeRegularTeam = regularTeam.filter((m) => !m.inactivados);

  // Calculate totals (rounded to 2 decimals) — solo el equipo regular.
  const totalHorasAprobadas = Number(regularTeam.reduce((sum, member) => {
    const val = parseHoras(member.horas_aprobadas);
    return sum + (Number.isFinite(val) ? val : 0);
  }, 0).toFixed(2));

  const totalHorasNoAprobadas = Number(regularTeam.reduce((sum, member) => {
    const val = parseHoras(member.no_aprobadas);
    return sum + (Number.isFinite(val) ? val : 0);
  }, 0).toFixed(2));

  // Members who have NOT reached 100 approved hours
  const sin100Horas = activeRegularTeam.filter((member) => {
    const val = parseHoras(member.horas_aprobadas);
    return !Number.isFinite(val) || val < 100;
  });

  // Members who HAVE reached 100 approved hours
  const con100Horas = activeRegularTeam.filter((member) => {
    const val = parseHoras(member.horas_aprobadas);
    return Number.isFinite(val) && val >= 100;
  });

  return {
    team,
    regularTeam,
    activeRegularTeam,
    reloadTeam,
    loading,
    error,
    totalHorasAprobadas,
    totalHorasNoAprobadas,
    sin100Horas,
    con100Horas,
  };
}

interface AsesorComercialAsignado {
  nombre_comercio: string;
  supervisor_nombre: string;
  horas_del_dia: number | null;
  total_horas: number | null;
  promedio_14d: number | null;
  mejor_dia_horas: number | null;
  mejor_dia_fecha: string | null;
  dias_con_produccion: number | null;
  empresa_id: string | null;
  fecha: string | null;
  /** Minutos de ajuste manual del mes actual (zona Caracas). Default 0. */
  ajuste_manual_minutos: number | null;
  // --- Campos nuevos (migracion 20261024000002). Opcionales para que el
  // portal siga funcionando si la RPC vieja responde.
  empresa?: string | null;
  business_name?: string | null;
  owner_name?: string | null;
  referrer?: string | null;
  agente_id?: string | null;
  /** Horas del MES del asesor (deducidas). Base del pago. */
  horas_mes?: number | null;
  /** Horas del MES de toda la empresa (todos sus asesores suman). */
  empresa_total_horas?: number | null;
  empresa_agentes?: number | null;
  umbral_horas?: number | null;
  tarifa_bono?: number | null;
  bono_califica?: boolean | null;
  /** Bono ya calculado por la RPC (por EMPRESA: se repite en cada asesor). */
  bono_usd?: number | null;
  detalle_empresa?: { nombre: string; horas_mes: number }[] | null;
}

/**
 * Adapta una fila de la RPC al shape del portal de detalles. Los campos que la
 * RPC nueva agrega son opcionales: si la version vieja responde, el modal
 * muestra lo que haya y deja el resto en 0 en vez de romper.
 */
function aDetalleComercio(m: AsesorComercialAsignado): ComercioDetalle {
  const horasMes = Number(m.horas_mes ?? m.total_horas ?? 0) || 0;
  return {
    nombre: m.nombre_comercio,
    empresa: m.empresa ?? null,
    businessName: m.business_name ?? null,
    ownerName: m.owner_name ?? null,
    horasMes,
    totalHoras: Number(m.total_horas) || 0,
    promedio14d: Number(m.promedio_14d) || 0,
    mejorDiaHoras: Number(m.mejor_dia_horas) || 0,
    mejorDiaFecha: m.mejor_dia_fecha ?? null,
    diasConProduccion: Number(m.dias_con_produccion) || 0,
    empresaTotalHoras: Number(m.empresa_total_horas ?? horasMes) || 0,
    empresaAgentes: Number(m.empresa_agentes) || 1,
    ajusteManualMinutos: Number(m.ajuste_manual_minutos) || 0,
    supervisorNombre: m.supervisor_nombre ?? null,
    referrer: m.referrer ?? null,
    umbralHoras: Number(m.umbral_horas ?? 51) || 51,
    bonoCalifica: Boolean(m.bono_califica),
    bonoUsd: Number(m.bono_usd) || 0,
    detalleEmpresa: Array.isArray(m.detalle_empresa) ? m.detalle_empresa : [],
  };
}

/**
 * Lee los comercios asignados a un supervisor vía la RPC SECURITY DEFINER
 * get_podio_comercios_asignados (migracion ...0073). Devuelve solo los comercios
 * cuyo supervisor_id coincide con el reclutador autenticado (user.id). Sin
 * supervisor asignado no aparece para nadie.
 */
function useAsesoresComercialesAsignados(recruiterId: string | undefined) {
  const [data, setData] = useState<AsesorComercialAsignado[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancel = false;
    const load = async () => {
      if (!supabase) {
        setError('Supabase no inicializado');
        setLoading(false);
        return;
      }
      if (!recruiterId || !recruiterId.trim()) {
        setLoading(false);
        return;
      }
      try {
        const { data: rpcData, error } = await supabase.rpc(
          'get_podio_comercios_asignados',
          { p_supervisor_id: recruiterId.trim() }
        );
        if (cancel) return;
        if (error) throw error;
        setData((rpcData || []) as AsesorComercialAsignado[]);
      } catch (err: any) {
        setError(err.message || 'Error al cargar asesores comerciales');
        if (!cancel) setData([]);
      } finally {
        if (!cancel) setLoading(false);
      }
    };

    load();
    return () => {
      cancel = true;
    };
  }, [recruiterId]);

  return { data, loading, error };
}

interface HorasPeriodo {
  /** Clave YYYY-MM del periodo al que pertenece la respuesta. */
  clave: string;
  /** Residencial por agente (snapshots del mes, sin reset ambiguo). */
  residencial: { nombre: string; horas: number }[];
  /** Comercial de cierre. Vacío para el mes en curso (se usa el dato vivo). */
  comercial: Map<string, { empresaId: string | null; horas: number; empresaHoras: number }>;
  comercialCerrado: boolean;
}

/**
 * Horas del mes por RPC get_horas_mes. Residencial se carga siempre (mes en
 * curso incluido). El comercial histórico solo aplica a meses cerrados.
 * `data` es null mientras carga, si hay error, o si la respuesta es de otro mes.
 */
function useHorasPeriodo(recruiterId: string | undefined, periodo: Periodo) {
  const actual = esPeriodoActual(periodo);
  const clave = clavePeriodo(periodo);
  const [data, setData] = useState<HorasPeriodo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancel = false;
    setData(null);
    setError('');
    if (!recruiterId || !recruiterId.trim()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    (async () => {
      try {
        const { data: rows, error } = await supabase.rpc('get_horas_mes', {
          p_supervisor_id: recruiterId.trim(),
          p_anio: periodo.year,
          p_mes: periodo.month,
        });
        if (cancel) return;
        if (error) throw error;
        const residencial: HorasPeriodo['residencial'] = [];
        const comercial: HorasPeriodo['comercial'] = new Map();
        for (const r of (rows || []) as any[]) {
          if (r.tipo === 'residencial') {
            if (isAsesorComercial(r.nombre)) continue;
            residencial.push({ nombre: r.nombre, horas: Number(r.horas) || 0 });
          } else if (r.tipo === 'comercial' && !actual) {
            comercial.set(r.nombre, {
              empresaId: r.empresa_id ?? null,
              horas: Number(r.horas) || 0,
              empresaHoras: Number(r.empresa_horas) || 0,
            });
          }
        }
        setData({ clave, residencial, comercial, comercialCerrado: !actual });
      } catch (err: any) {
        if (!cancel) setError(err.message || 'Error al cargar horas del mes');
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [recruiterId, periodo.year, periodo.month]);

  const vigente = data && data.clave === clave ? data : null;
  return { data: vigente, loading, error, actual };
}

/** Sustituye el comercial vivo por el de cierre cuando el mes ya cerró. */
function aplicarHorasPeriodo(
  asesores: AsesorComercialAsignado[],
  historico: HorasPeriodo | null
): AsesorComercialAsignado[] {
  if (!historico || !historico.comercialCerrado) return asesores;
  return asesores.map((a) => {
    const h = historico.comercial.get(a.nombre_comercio);
    const empresaHoras = h?.empresaHoras ?? 0;
    const umbral = Number(a.umbral_horas ?? 51) || 51;
    const tarifa = Number(a.tarifa_bono ?? 0.7) || 0.7;
    const califica = empresaHoras > umbral;
    return {
      ...a,
      horas_mes: h?.horas ?? 0,
      empresa_total_horas: empresaHoras,
      bono_califica: califica,
      bono_usd: califica ? Math.round(empresaHoras * tarifa * 100) / 100 : 0,
    };
  });
}

function useComisionesRPC(recruiterId: string | undefined, periodo: Periodo) {
  const [residencial, setResidencial] = useState({ horas: 0, monto: 0 });
  const [comercial, setComercial] = useState({ horas: 0, monto: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancel = false;
    if (!recruiterId || !recruiterId.trim()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    (async () => {
      try {
        const { data: rows, error: rpcError } = await supabase.rpc('get_comisiones_supervisor', {
          p_supervisor_id: recruiterId.trim(),
          p_anio: periodo.year,
          p_mes: periodo.month,
        });
        if (cancel) return;
        if (rpcError) throw rpcError;
        let resH = 0, resM = 0, comH = 0, comM = 0;
        for (const r of (rows || []) as any[]) {
          if (r.linea === 'residencial') {
            resH = Number(r.horas_total) || 0;
            resM = Number(r.pago) || 0;
          } else if (r.linea === 'comercial') {
            comH = Number(r.horas_total) || 0;
            comM = Number(r.pago) || 0;
          }
        }
        setResidencial({ horas: resH, monto: resM });
        setComercial({ horas: comH, monto: comM });
      } catch (err: any) {
        if (!cancel) setError(err.message || 'Error al cargar comisiones');
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => { cancel = true; };
  }, [recruiterId, periodo.year, periodo.month]);

  return { residencial, comercial, loading, error };
}

type EstadoAgente = 'inactivo' | 'debe entregar headmount' | 'en proceso' | 'activo';

const ESTADO_LABEL: Record<EstadoAgente, string> = {
  'inactivo': 'Inactivo',
  'debe entregar headmount': 'Debe entregar headmount',
  'en proceso': 'En proceso',
  'activo': 'Activo',
};

// null  → Aceptado (miembro en el equipo pero sin activación formal)
// 'activo' → Activo (activado formalmente)
// otros  → su label en ESTADO_LABEL
function estadoLabel(estado: string | null | undefined): string {
  if (estado == null) return 'Aceptado';
  if (estado === 'activo') return 'Activo';
  return ESTADO_LABEL[estado as EstadoAgente] ?? estado;
}

// Un agente se considera "Activo" formalmente si su estado es 'activo'.
// (Aceptado = null en DB, pero distinto de Activo.)
function isActivo(estado: string | null | undefined): boolean {
  return estado === 'activo';
}

// Un agente se considera "Aceptado" si su estado es null.
// (Nota: la vista Global usa isActivo + estadoLabel; "Aceptado" es estado null.)

interface EquipoMemberGlobal extends EquipoMember {
  suppervisot_id: string | null;
  fuente: string | null;
  whatsapp: string | null;
  created_at: string | null;
  updated_at: string | null;
  tiene_headmount: boolean;
  justificacion: string | null;
  justificacion_at: string | null;
  justificacion_by: string | null;
  estado: EstadoAgente | null;
}

function isAsesorComercialEmpresa(m: EquipoMemberGlobal): boolean {
  return m.fuente === 'Empresa' || isAsesorComercial(m.nombre);
}

function useEquipoGlobal() {
  const [team, setTeam] = useState<EquipoMemberGlobal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('get_equipo_global');
      if (error) throw error;
      setTeam(deduplicarMiembros(((data || []) as EquipoMemberGlobal[]).filter((m) => !/barbara.*mata.*lanza|carolina.*mata.*lanza/i.test(String(m.nombre || "")))));
    } catch (e: any) {
      setError(friendlyNetworkMessage(e, 'Error al cargar equipo global'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { team, loading, error, reload };
}

export default function App() {
  const { isAuthenticated, user, role, loading, login, logout } = useSupabaseAuth();
  const [section, setSection] = useState<Section>('dashboard');
  // Sub-menú del panel admin (Agentes / Ver como / Finanzas) — vive en el
  // sidebar izquierdo cuando section === 'admin'.
  const [adminTab, setAdminTab] = useState<AdminTab>('agentes');
  const [loginError, setLoginError] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [showRegistration, setShowRegistration] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Permitir acceso directo a /admin, /onboarding o /envios vía URL
  useEffect(() => {
    const destino = seccionDeLaRuta();
    if (destino) setSection(destino);
    if (destino === 'admin') setAdminTab('agentes');
  }, []);

  // Contador de envíos pendientes en el menú.
  const enviosPendientes = usePendientesEnvios(!!isAuthenticated && (role === 'supervisor' || role === 'admin'));

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  const handleLogin = async (email: string, password: string) => {
    setLoginError('');
    try {
      await login(email, password);
      setSection(seccionDeLaRuta() ?? 'dashboard');
    } catch (err: any) {
      setLoginError(err.message || 'Error de inicio de sesión');
      throw err;
    }
  };

  const handleResetPassword = async (email: string) => {
    setLoginError('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw error;
      setResetSent(true);
    } catch (err: any) {
      setLoginError(err.message || 'Error al enviar correo de recuperación');
      throw err;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-10 h-10 border-4 border-rose-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      <InstallPWA />
      {showRegistration ? (
        <CandidateRegistration onBackToLogin={() => setShowRegistration(false)} />
      ) : !isAuthenticated ? (
        <LoginSection
          onLogin={handleLogin}
          error={loginError}
          onResetPassword={handleResetPassword}
          resetSent={resetSent}
          setResetSent={setResetSent}
          onShowRegistration={() => setShowRegistration(true)}
        />
      ) : (role === 'supervisor' || role === 'admin') ? (
        /* ── SUPERVISOR/ADMIN: dashboard completo ── */
        <div className="app-shell grid grid-cols-1 lg:grid-cols-[auto_1fr] min-h-screen">
          <header className={`sidebar hidden lg:flex flex-col transition-all duration-200 overflow-x-hidden ${
              sidebarCollapsed ? 'w-20' : 'w-64'
            }`}>
            <div className="flex items-center justify-between px-4 h-14 border-b border-slate-100">
              {!sidebarCollapsed && (
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center overflow-hidden">
                    <img src={logoUrl} alt="ByP Solutions" className="w-6 h-6 object-contain" />
                  </div>
                  <span className="font-bold text-base" style={{ color: 'var(--text)' }}>Recruiters Portal</span>
                </div>
              )}
              <button
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="p-2 rounded-lg hover:bg-slate-50 text-slate-600 transition-colors"
                aria-label={sidebarCollapsed ? 'Expandir menú' : 'Colapsar menú'}
              >
                {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            </div>
          <nav className="nav flex-1 overflow-y-auto">
            {(section === 'admin' ? getAdminNavItems(role) : getNavItems(role)).map((item) => {
              const Icon = item.icon;
              // En /admin el menú es SOLO de admin: la pestaña activa es adminTab.
              const activo =
                section === 'admin' ? adminTab === item.id : section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() =>
                    section === 'admin'
                      ? setAdminTab(item.id as AdminTab)
                      : setSection(item.id as Section)
                  }
                  className={`relative w-full flex items-center ${sidebarCollapsed ? 'justify-center' : 'gap-3 px-4'} py-3 rounded-xl text-sm font-medium transition-colors ${
                    activo ? 'on' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                  {item.id === 'envios' && enviosPendientes > 0 && (
                    <span className={`nav-badge ${sidebarCollapsed ? 'nav-badge-corner' : 'ml-auto'}`} aria-label={`${enviosPendientes} pendientes`}>
                      {enviosPendientes}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
            <div className="border-t border-slate-100 space-y-3 p-4">
              <SidebarLeaderboard />
              <div className="flex gap-2">
                <button
                  onClick={toggleTheme}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                  aria-label="Cambiar tema"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  {!sidebarCollapsed && <span>{theme === 'dark' ? 'Claro' : 'Oscuro'}</span>}
                </button>
                <button
                  onClick={logout}
                  className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'gap-2 px-4'} py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors`}
                >
                  {sidebarCollapsed ? <span className="text-lg">🚪</span> : <span>Cerrar sesión</span>}
                </button>
              </div>
            </div>
          </header>

          <main className="relative min-h-screen">
            {/* Mobile Topbar */}
            <header className="topbar lg:hidden">
              <div className="brand">
                <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center overflow-hidden">
                  <img src={logoUrl} alt="ByP Solutions" className="w-6 h-6 object-contain" />
                </div>
                <b>ByP Solutions</b>
              </div>
              <div className="acts">
                <button
                  onClick={toggleTheme}
                  className="icon-btn"
                  aria-label="Cambiar tema"
                >
                  {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                </button>
                <button
                  onClick={logout}
                  className="icon-btn"
                  aria-label="Cerrar sesión"
                >
                  <ChevronRight className="w-5 h-5 rotate-180" />
                </button>
              </div>
            </header>

            <div className="max-w-5xl mx-auto px-4 py-6">
              {section === 'dashboard' && <DashboardSection user={user} role={role} onOpenLeaderboard={() => setSection('leaderboard')} onOpenInformeDiario={() => setSection('informediario')} onOpenEnvios={() => setSection('envios')} />}
              {section === 'envios' && (role === 'supervisor' || role === 'admin') && <EnviosSection esAdmin={role === 'admin'} />}
              {section === 'pool' && <PoolSection />}
              {section === 'leaderboard' && <LeaderboardSection />}
              {section === 'global' && (role === 'supervisor' || role === 'admin') && <GlobalSection user={user} />}
              {section === 'materials' && <MaterialsSection />}
              {section === 'informediario' && <InformeDiarioWrapper />}
              {section === 'onboarding' && (role === 'supervisor' || role === 'admin') && (
                <OnboardingSection supervisorId={user.id} onVerEnvios={() => setSection('envios')} />
              )}
              {section === 'admin' && (role === 'supervisor' || role === 'admin') && (
                <AdminDashboard
                  tab={adminTab}
                  onBack={() => setSection('dashboard')}
                  theme={theme}
                  toggleTheme={toggleTheme}
                />
              )}
            </div>
          </main>

<nav className="bottom-nav lg:hidden">
            {(section === 'admin' ? getAdminNavItems(role) : getNavItems(role)).map((item) => {
              const Icon = item.icon;
              const activo =
                section === 'admin' ? adminTab === item.id : section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() =>
                    section === 'admin'
                      ? setAdminTab(item.id as AdminTab)
                      : setSection(item.id as Section)
                  }
                  className={`relative ${activo ? 'on' : ''}`}
                >
                  <Icon className="w-5 w-5" />
                  <span className="text-[11px]">{item.label}</span>
                  {item.id === 'envios' && enviosPendientes > 0 && (
                    <span className="nav-badge nav-badge-corner" aria-label={`${enviosPendientes} pendientes`}>
                      {enviosPendientes}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      ) : (
        /* ── RECLUTADOR: dashboard limitado ── */
        <RecruiterDashboard user={user} onLogout={logout} theme={theme} toggleTheme={toggleTheme} />
      )}
    </div>
  );
}

function LoginSection({ onLogin, error, onResetPassword, resetSent, setResetSent, onShowRegistration }: {
  onLogin: (email: string, password: string) => void;
  error: string;
  onResetPassword: (email: string) => void;
  resetSent: boolean;
  setResetSent: (value: boolean) => void;
  onShowRegistration?: () => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onLogin(email, password);
    } catch {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onResetPassword(email);
    } catch {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen">
      <div className="aurora" aria-hidden="true" />
      
      <div className="flex flex-col md:grid md:grid-cols-2 relative z-10 min-h-screen">
        <div className="flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md animate-fade-in">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center mb-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white flex items-center justify-center overflow-hidden">
                <img src={logoUrl} alt="ByP Solutions" className="w-12 h-12 sm:w-16 sm:h-16 object-contain" />
              </div>
            </div>
            <h1 className="text-3xl font-bold text-slate-900 mb-2 tracking-tight">Bienvenido</h1>
            <p className="text-slate-500">Inicia sesión en el <span className="grad-text" style={{fontWeight: 600}}>Portal de Reclutadores</span></p>
          </div>

          <div className="login-card glass">
            {error && (
              <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 mb-6 flex items-start gap-3">
                <svg className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-sm text-rose-700">{error}</p>
              </div>
            )}

            {resetSent && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-6 flex items-start gap-3">
                <svg className="w-5 h-5 text-slate-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <p className="text-sm text-slate-700">Revisa tu correo para restablecer tu contraseña</p>
              </div>
            )}

            {!isResetting ? (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="field-label">Correo electrónico</label>
                  <div className="field-input-wrap">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="field-input"
                      placeholder="tu@email.com"
                      required
                    />
                    <svg className="field-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <rect x="3" y="5" width="18" height="14" rx="3" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="m3 7 9 6 9-6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </div>
                </div>

                <div>
                  <label className="field-label">Contraseña</label>
                  <div className="field-input-wrap">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="field-input"
                      placeholder="••••••••"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="field-icon-btn"
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showPassword ? (
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.292 4.292M3 3l18 18" />
                        </svg>
                      ) : (
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.543 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 focus:ring-offset-0" />
                    <span className="text-slate-500">Recordarme</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsResetting(true)}
                    className="text-rose-700 hover:text-rose-800 font-medium"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Iniciando...
                    </>
                  ) : (
                    <>
                      Iniciar sesión
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h14" />
                        <path d="m13 6 6 6-6 6" />
                      </svg>
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotPassword} className="space-y-5">
                <div>
                  <label className="field-label">Correo electrónico</label>
                  <div className="field-input-wrap">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="field-input"
                      placeholder="tu@email.com"
                      required
                    />
                    <svg className="field-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <rect x="3" y="5" width="18" height="14" rx="3" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="m3 7 9 6 9-6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </div>
                  <p className="text-xs text-slate-500 mt-2">Te enviaremos un enlace para restablecer tu contraseña.</p>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Enviando...
                    </>
                  ) : (
                    <>
                      Enviar enlace de recuperación
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h14" />
                        <path d="m13 6 6 6-6 6" />
                      </svg>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => { setIsResetting(false); setResetSent(false); }}
                  className="w-full text-sm text-slate-500 hover:text-slate-900 font-medium py-2 transition-colors"
                >
                  Volver al inicio de sesión
                </button>
              </form>
            )}
          </div>

          <div className="mt-6 text-center">
            <p className="text-sm text-slate-500">
              ¿No tienes cuenta?{' '}
              <button
                type="button"
                onClick={() => onShowRegistration?.()}
                className="text-rose-700 hover:text-rose-800 font-medium"
              >
                Regístrate aquí
              </button>
            </p>
          </div>

          <p className="text-center text-xs text-slate-400 mt-8">
            © 2024 ByP Solutions. Todos los derechos reservados.
          </p>
        </div>
      </div>

      <div className="hidden md:flex items-center justify-center login-brand-panel p-8 relative">
        <div className="max-w-md text-center">
          <div className="mb-6">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white flex items-center justify-center overflow-hidden mx-auto">
              <img src={logoUrl} alt="ByP Solutions" className="w-12 h-12 sm:w-16 sm:h-16 object-contain" />
            </div>
          </div>
          <h2 className="text-3xl font-bold text-white mb-4">ByP Solutions</h2>
          <p className="text-rose-100 text-lg leading-relaxed">
            Gestiona tus leads, comparte enlaces de afiliado y haz crecer tu red de reclutamiento.
          </p>
        </div>
      </div>
    </div>
    </div>
  );
}

interface KPICardProps {
  icon: React.ReactNode;
  label: string;
  /** Abreviatura que se ve SOLO en movil, donde `.lbl` esta oculto. */
  short?: string;
  value: number;
  deltaUp?: { value: string };
  deltaDown?: { value: string };
  iconColor?: 'rose' | 'green' | 'blue' | 'amber';
}

function KPICard({ icon, label, short, value, deltaUp, deltaDown, iconColor = 'rose' }: KPICardProps) {
  return (
    <div className="kpi glass">
      {(deltaUp || deltaDown) && (
        <div className={`delta ${deltaDown ? 'down' : ''}`}>
          {deltaDown ? (
            <svg viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14" />
              <path d="m19 12-7 7-7-7" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 19V5" />
              <path d="m5 12 7-7 7 7" />
            </svg>
          )}
          {deltaDown ? deltaDown.value : deltaUp!.value}
        </div>
      )}
      <div className={`ic ${iconColor}`}>{icon}</div>
      <div className="num">{value}</div>
      <div className="lbl">{label}</div>
      {short && <div className="kpi-short" aria-hidden="true">{short}</div>}
    </div>
  );
}

interface DashboardProps {
  user: { id: string; email: string; user_metadata?: any };
  role: 'supervisor' | 'reclutador' | 'admin' | null;
  onOpenLeaderboard: () => void;
  onOpenInformeDiario?: () => void;
  onOpenEnvios?: () => void;
}

function EquipoPreview({
  team,
  recruiterId,
  onReloadTeam,
  loginMap,
  pagosMap,
  pagosOk,
  estadoMap,
}: {
  team: EquipoMember[];
  recruiterId: string;
  onReloadTeam: () => Promise<void>;
  loginMap: Map<string, LoginHoyMiembro>;
  pagosMap: Map<string, EstadoPago>;
  pagosOk: boolean;
  estadoMap: Map<string, EstadoAgente | null>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const [standby, setStandby] = useState<Set<string>>(new Set());
  const [standbyLoading, setStandbyLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionStates, setActionStates] = useState<Record<string, ActionState>>({});
  const [deactivationTarget, setDeactivationTarget] = useState<EquipoMember | null>(null);
  const [deactivationStep, setDeactivationStep] = useState<'options' | 'comment'>('options');
  const [reentryComment, setReentryComment] = useState('');
  const [guideTarget, setGuideTarget] = useState<EquipoMember | null>(null);
  const [guideNumber, setGuideNumber] = useState('');
  const PREVIEW_COUNT = 5;

  // Cargar stand-by persistido del reclutador al montar.
  useEffect(() => {
    const loadStandby = async () => {
      try {
        const { data, error } = await supabase.rpc('rpc_get_agente_standby');
        if (error) throw error;
        // El RPC devuelve columnas con prefijo out_ (convencion del repo).
        const filas = (data || []) as { out_nombre: string; out_activo: boolean }[];
        setStandby(
          new Set<string>(
            filas
              .filter((r) => r.out_activo)
              .map((r) => normalizarNombre(r.out_nombre)),
          ),
        );
      } catch (e) {
        console.warn('[standby] no se pudo cargar stand-by persistido:', e);
      } finally {
        setStandbyLoading(false);
      }
    };
    loadStandby();
  }, [recruiterId]);

  const copyPaymentLink = useCallback((link: string, nombre: string) => {
    navigator.clipboard.writeText(link).then(() => {
      setCopiedLink(nombre);
      setTimeout(() => setCopiedLink(null), 2000);
      showToast('Enlace de pago copiado al portapapeles', 'success');
    }).catch(() => {
      showToast('No se pudo copiar el enlace', 'error');
    });
  }, []);

  const isStandby = (nombre: string) => standby.has(normalizarNombre(nombre));
  const toggleStandby = async (nombre: string) => {
    const clave = normalizarNombre(nombre);
    const next = new Set(standby);
    const quedaraActivo = !next.has(clave);
    if (quedaraActivo) next.add(clave);
    else next.delete(clave);
    setStandby(next);
    // supabase.rpc() NO lanza: resuelve con { data, error }. Hay que mirar
    // `error` a mano y revertir el estado local si la escritura fallo.
    const { error } = await supabase.rpc('rpc_toggle_agente_standby', {
      p_nombre: nombre,
      p_activo: quedaraActivo,
    });
    if (error) {
      console.error('[standby] no se pudo guardar el stand-by:', error);
      setStandby(standby);
      alert('No se pudo guardar el stand-by. Revisa tu conexión e intentá de nuevo.');
    }
  };

  const guardarInactivacion = async (
    member: EquipoMember,
    accion: AccionInactivacion,
    comentario: string | null = null,
    numeroGuia: string | null = null,
  ): Promise<boolean> => {
    if (actionStates[member.nombre]?.loading) return false;
    setActionStates((prev) => ({
      ...prev,
      [member.nombre]: { loading: true, result: { type: 'idle' }, lastError: null },
    }));

    try {
      const { error } = await supabase.rpc('rpc_actualizar_inactivacion_equipo', {
        p_nombre: member.nombre,
        p_participante_id: member.participante_id,
        p_accion: accion,
        p_comentario: comentario,
        p_numero_guia: numeroGuia,
      });
      if (error) throw error;

      const message = accion === 'debe_devolver'
        ? 'Devolución de headmount pendiente'
        : accion === 'agregar_guia'
          ? 'Número de guía guardado'
          : 'Miembro desactivado';
      setActionStates((prev) => ({
        ...prev,
        [member.nombre]: { loading: false, result: { type: 'success', message }, lastError: null },
      }));
      showToast(message, 'success');
      await onReloadTeam();
      return true;
    } catch (e: any) {
      const message = e?.message || 'Error de conexión';
      setActionStates((prev) => ({
        ...prev,
        [member.nombre]: { loading: false, result: { type: 'error', message }, lastError: message },
      }));
      showToast(message, 'error');
      return false;
    }
  };

  const closeDeactivation = () => {
    if (deactivationTarget && actionStates[deactivationTarget.nombre]?.loading) return;
    setDeactivationTarget(null);
    setDeactivationStep('options');
    setReentryComment('');
  };

  const closeGuide = () => {
    if (guideTarget && actionStates[guideTarget.nombre]?.loading) return;
    setGuideTarget(null);
    setGuideNumber('');
  };

  const isSinSupervisor = (m: EquipoMember) =>
    !m.supervisor || m.supervisor.trim() === '';

  const getEstado = (m: EquipoMember) =>
    estadoMap.get(normalizarNombre(m.nombre));

  const esperaDevolucionHeadmount = (m: EquipoMember) =>
    m.estado_devolucion_headmount === 'debe devolver headmount';

  const estadoRank = (estado: EstadoAgente | null): number => {
    if (estado === 'activo') return 0;
    if (estado == null) return 1; // aceptado
    if (estado === 'en proceso') return 1;
    if (estado === 'debe entregar headmount') return 2;
    return 3;
  };

  const filtered = team.filter((m) =>
    m.nombre.toLowerCase().includes(search.toLowerCase()),
  );

  const sorted = [...filtered].sort((a, b) => {
    const aPendingHeadmount = esperaDevolucionHeadmount(a);
    const bPendingHeadmount = esperaDevolucionHeadmount(b);
    if (aPendingHeadmount && !bPendingHeadmount) return 1;
    if (!aPendingHeadmount && bPendingHeadmount) return -1;
    const aStandby = isStandby(a.nombre);
    const bStandby = isStandby(b.nombre);
    if (aStandby && !bStandby) return 1;
    if (!aStandby && bStandby) return -1;
    const ra = estadoRank(getEstado(a) ?? null);
    const rb = estadoRank(getEstado(b) ?? null);
    if (ra !== rb) return ra - rb;
    return a.nombre.localeCompare(b.nombre);
  });

  // Agrupa el equipo por tier segun el nivel mensual (oro/plata/bronce).
  // El preview de cada seccion muestra hasta PREVIEW_COUNT miembros con
  // supervisor; el resto queda detras del boton "Ver más".
  const tier1Members = sorted.filter((m) => tierNumeroDe(m) === 1);
  const tier2Members = sorted.filter((m) => tierNumeroDe(m) === 2);
  const tier0Members = sorted.filter((m) => tierNumeroDe(m) === 0);

  const previewDe = (members: EquipoMember[]) => {
    if (expanded) return members;
    const conSupervisor = members.filter((m) => !isSinSupervisor(m));
    const base = conSupervisor.length > 0 ? conSupervisor : members;
    return base.slice(0, PREVIEW_COUNT);
  };

  const tiers = [
    {
      key: 'tier1',
      title: 'Equipo Tier 1',
      subtitle: 'Nivel plata',
      color: 'rose',
      members: tier1Members,
      preview: previewDe(tier1Members),
    },
    {
      key: 'tier2',
      title: 'Equipo Tier 2',
      subtitle: 'Nivel oro',
      color: 'violet',
      members: tier2Members,
      preview: previewDe(tier2Members),
    },
    {
      key: 'tier0',
      title: 'Equipo Tier 0',
      subtitle: 'Nivel bronce',
      color: 'amber',
      members: tier0Members,
      preview: previewDe(tier0Members),
    },
  ];

  const hiddenCountSinTier2 = tiers.reduce(
    (total, section) => total + Math.max(0, section.members.length - section.preview.length),
    0,
  );

  const faltanPago = pagosOk
    ? team.filter((m) => pagosMap.get(normalizarNombre(m.nombre))?.falta).length
    : 0;

  const renderEstadoChip = (m: EquipoMember) => {
    const estado = getEstado(m);
    if (estado === 'activo') {
      return (
        <span className="chip green" title="Activo">
          Activo
        </span>
      );
    }
    if (estado == null) {
      return (
        <span className="chip slate" title="Aceptado">
          Aceptado
        </span>
      );
    }
    if (estado === 'en proceso') {
      return (
        <span className="chip slate" title="En progreso">
          En progreso
        </span>
      );
    }
    if (estado === 'debe entregar headmount') {
      return (
        <span className="chip amber" title="Debe entregar headmount">
          Debe entregar
        </span>
      );
    }
    if (estado === 'inactivo') {
      return (
        <span className="chip gray" title="Inactivo">
          Inactivo
        </span>
      );
    }
    return null;
  };

  const [profileAgent, setProfileAgent] = useState<{ nombre: string; email?: string | null } | null>(null);
  const [checkinsHoy, setCheckinsHoy] = useState<Map<string, any>>(new Map());

  useEffect(() => {
    let alive = true;
    const todayVe = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Caracas',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    supabase
      .from('app_daily_checkins')
      .select('*')
      .eq('fecha', todayVe)
      .then(({ data }) => {
        if (!alive || !data) return;
        const map = new Map<string, any>();
        for (const row of data) {
          if (row.podio_agent) {
            map.set(String(row.podio_agent).trim().toLowerCase(), row);
          }
          if (row.email_norm) {
            map.set(String(row.email_norm).trim().toLowerCase(), row);
          }
        }
        setCheckinsHoy(map);
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="panel glass">
      {profileAgent && (
        <AgentProfileModal
          agentName={profileAgent.nombre}
          agentEmail={profileAgent.email}
          onClose={() => setProfileAgent(null)}
        />
      )}
      <div className="panel-head">
        <h3>Mi equipo</h3>
        <div className="flex items-center gap-2 flex-wrap">
          {pagosOk && faltanPago > 0 && (
            <span
              className="text-xs font-medium px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-100"
              title={`${faltanPago} de ${team.length} sin método de pago`}
            >
              {faltanPago} sin pago
            </span>
          )}
          <span className="text-xs font-medium px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-100">
            {team.length} miembros
          </span>
        </div>
      </div>
      <div className="search-row">
        <div className="relative w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar agente por nombre..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-border bg-surface text-sm focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 transition-colors"
            style={{
              borderColor: 'var(--border)',
              color: 'var(--text)',
              background: 'var(--surface)',
            }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-text"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
      {sorted.length === 0 ? (
        <EmptyState
          icon="👥"
          title={team.length === 0 ? 'No hay miembros activos' : 'No se encontró ningún agente'}
          description={team.length === 0 ? 'Los miembros desactivados ya no aparecen en esta lista.' : 'Prueba con otro nombre o limpia el filtro de búsqueda.'}
        />
      ) : (
        <div>
          {tiers.map((section) => (
            <div key={section.key} className="mb-4 last:mb-0">
              <div className="tier-section-header">
                <span className={`tier-badge tier-badge-${section.color}`}>
                  {section.title}
                </span>
                {section.subtitle && <span className="tier-subtitle">{section.subtitle}</span>}
                <span className="tier-count">{section.members.length}</span>
              </div>
              {section.preview.length === 0 ? (
                <p className="text-xs text-slate-500 px-1 py-2">
                  Sin miembros en {section.title}.
                </p>
              ) : (
                section.preview.map((member, idx) => {
            const hoy = loginMap.get(normalizarNombre(member.nombre));
            const pago = pagosMap.get(normalizarNombre(member.nombre));
            const sby = isStandby(member.nombre);
            const esperandoHeadmount = esperaDevolucionHeadmount(member);
            const esTier2 = !!tier2EquipoId(member);
            const memberCanAct = !esTier2 && getEstado(member) !== 'inactivo' && !isSinSupervisor(member);
            const canDeactivate = !esTier2 && !member.inactivados && !isSinSupervisor(member);
            const conLoginHoy = hoy ? tieneLoginHoy(hoy) : false;
            return (
              <div key={member.participante_id || member.nombre} className={`lead ${sby ? 'lead-standby' : ''} ${esperandoHeadmount ? 'lead-headmount-pending' : ''}`}>
                <div className={`av2 ${String.fromCharCode(97 + (idx % 4))}`}>
                  {inicialesNombre(member.nombre)}
                </div>
                <div className="meta">
                  <a
                    href={podioUrl(member.nombre)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-rose-400 transition-colors"
                  >
                    <b>{nombreVisible(member.nombre)}</b>
                  </a>
                  <span>
                    {member.horas_aprobadas ? `${formatHours(member.horas_aprobadas)} h aprobadas` : 'Sin horas aprobadas'}
                    {member.flag ? ` · ${member.flag}` : ''}
                  </span>
                </div>
                <div className="lead-chips">
                  {(() => {
                    const chk = checkinsHoy.get(String(member.nombre || '').trim().toLowerCase()) ||
                      (member.email ? checkinsHoy.get(String(member.email).trim().toLowerCase()) : undefined);
                    if (chk) {
                      const proj = Number(chk.projected_hours) || 0;
                      const real = chk.actual_hours != null ? Number(chk.actual_hours) : null;
                      const hora = chk.login_at
                        ? new Intl.DateTimeFormat('es-VE', {
                            timeZone: 'America/Caracas',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                          }).format(new Date(chk.login_at))
                        : '';
                      if (chk.status === 'closed') {
                        return (
                          <span className="chip blue" title={`EoD cerrado · Nota: ${chk.note || 'sin nota'}`}>
                            EoD · {real != null ? real.toFixed(1) : '—'}/{proj.toFixed(0)}h
                          </span>
                        );
                      }
                      const stale = chk.login_at && (Date.now() - Date.parse(chk.login_at)) / 3600000 > 12;
                      return (
                        <span
                          className={`chip ${stale ? 'amber' : 'green'}`}
                          title={`En turno desde ${hora} · Meta: ${proj}h`}
                        >
                          {stale ? '>12h sin EoD' : `En turno · ${hora} · ${proj.toFixed(0)}h`}
                        </span>
                      );
                    }
                    return hoy ? (
                      <span
                        className={`chip ${conLoginHoy ? 'green' : 'rose'}`}
                        title={`Hoy: ${hoy.horasHoy.toFixed(1)} h${hoy.tieneCheckin ? ' · con check-in' : ''}${hoy.tieneLoginMinute ? ' · login Minute' : ''}`}
                      >
                        {conLoginHoy ? 'Con login' : 'Sin login'}
                      </span>
                    ) : null;
                  })()}
                  <button
                    type="button"
                    className="chip slate cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
                    onClick={() => setProfileAgent({ nombre: member.nombre, email: member.email })}
                  >
                    Perfil
                  </button>
                  {hoy?.tieneLoginMinute && (
                    <span
                      className="chip green"
                      title="Login confirmado automáticamente contra la API de Minute"
                    >
                      Minute
                    </span>
                  )}
                  {hoy && (
                    <span className="chip blue">
                      {hoy.horasHoy.toFixed(1)} / {META_DIARIA_HORAS} h
                    </span>
                  )}
                  {renderEstadoChip(member)}
                  {esperandoHeadmount && (
                    <span className="chip amber" title="Pendiente de devolución de headmount">
                      Debe devolver headmount
                    </span>
                  )}
                  {member.guia_devolucion_headmount && (
                    <span className="chip slate" title="Número de guía de devolución">
                      Guía: {member.guia_devolucion_headmount}
                    </span>
                  )}
                  {isSinSupervisor(member) && (
                    <span className="chip slate" title="Sin supervisor asignado">
                      Sin supervisor
                    </span>
                  )}
                  {pagosOk && pago?.falta && pago.link && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        copyPaymentLink(pago.link!, member.nombre);
                      }}
                      className="chip amber no-underline"
                      title={`Copiar enlace de pago de ${nombreVisible(member.nombre)} para compartirlo con tu equipo`}
                      aria-label={`Copiar enlace de método de pago de ${nombreVisible(member.nombre)}`}
                    >
                      Faltan datos de pago
                      {copiedLink === member.nombre ? (
                        <span className="w-3 h-3 text-[10px]">✓</span>
                      ) : (
                        <ExternalLink className="w-3 h-3" />
                      )}
                    </button>
                  )}
                  {pagosOk && pago?.falta && !pago.link && (
                    <span
                      className="chip amber"
                      title="Sin registro en el portal de pagos: el enlace se crea cuando se da de alta"
                    >
                      Faltan datos de pago
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleStandby(member.nombre)}
                    className={`chip ${sby ? 'amber' : 'slate'} no-underline`}
                    title={sby ? 'Reactivar agente' : 'Poner en stand-by'}
                    aria-label={sby
                      ? `Reactivar a ${nombreVisible(member.nombre)}`
                      : `Poner a ${nombreVisible(member.nombre)} en stand-by`}
                    disabled={standbyLoading || !memberCanAct}
                  >
                    {sby ? 'Reactivar' : 'Stand-by'}
                    {sby ? (
                      <Play className="w-3 h-3" />
                    ) : (
                      <Pause className="w-3 h-3" />
                    )}
                  </button>
                  {esperandoHeadmount ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setGuideTarget(member);
                          setGuideNumber(member.guia_devolucion_headmount ?? '');
                        }}
                        className="chip amber no-underline"
                        title="Guardar número de guía para la devolución"
                        disabled={actionStates[member.nombre]?.loading}
                      >
                        {member.guia_devolucion_headmount ? 'Cambiar guía' : 'Agregar guía'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void guardarInactivacion(member, 'devuelto')}
                        className="chip green no-underline"
                        disabled={actionStates[member.nombre]?.loading}
                      >
                        Devuelto
                      </button>
                      <button
                        type="button"
                        onClick={() => void guardarInactivacion(member, 'inhabilitar')}
                        className="chip rose no-underline"
                        disabled={actionStates[member.nombre]?.loading}
                      >
                        Inhabilitar
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setDeactivationTarget(member);
                        setDeactivationStep('options');
                        setReentryComment('');
                      }}
                      className={`chip ${actionStates[member.nombre]?.loading ? 'amber' : 'gray'} no-underline`}
                      title="Desactivar miembro"
                      aria-label={`Desactivar a ${nombreVisible(member.nombre)}`}
                      disabled={actionStates[member.nombre]?.loading || !canDeactivate}
                    >
                      {actionStates[member.nombre]?.loading ? 'Guardando…' : 'Desactivar'}
                    </button>
                  )}
                </div>
                {sby && (
                  <div className="standby-banner mt-2 flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-200 bg-amber-50">
                    <Pause className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-semibold text-amber-800">Stand-by</span>
                    <span className="ml-auto text-[10px] text-amber-600">Movido al final de la lista</span>
                  </div>
                )}
              </div>
            );
                })
              )}
            </div>
          ))}
          {hiddenCountSinTier2 > 0 && (
            <div className="flex justify-center mt-3">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="text-xs font-semibold px-4 py-2 rounded-lg bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100 transition-colors"
                aria-expanded={expanded}
                aria-label={expanded ? 'Ver menos miembros del equipo' : `Ver más miembros del equipo (${hiddenCountSinTier2})`}
              >
                {expanded ? 'Ver menos' : 'Ver más'}
              </button>
            </div>
          )}
        </div>
      )}
      {deactivationTarget && createPortal(
        <div className="confirm-overlay" onClick={closeDeactivation}>
          <div className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="deactivation-title" onClick={(e) => e.stopPropagation()}>
            <h3 id="deactivation-title" style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>
              ¿Devolverá el soporte (headmount)?
            </h3>
            <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-3)', marginBottom: 14 }}>
              {nombreVisible(deactivationTarget.nombre)}
            </p>
            {deactivationStep === 'options' ? (
              <div className="grid gap-2">
                <button
                  type="button"
                  className="bottom-sheet-close"
                  style={{ background: '#d97706' }}
                  disabled={actionStates[deactivationTarget.nombre]?.loading}
                  onClick={() => void guardarInactivacion(deactivationTarget, 'debe_devolver').then((saved) => saved && closeDeactivation())}
                >
                  Sí, lo va a devolver
                </button>
                <button
                  type="button"
                  className="bottom-sheet-close"
                  style={{ background: '#475569' }}
                  disabled={actionStates[deactivationTarget.nombre]?.loading}
                  onClick={() => void guardarInactivacion(deactivationTarget, 'no_reingresar').then((saved) => saved && closeDeactivation())}
                >
                  No, no puede reingresar
                </button>
                <button
                  type="button"
                  className="bottom-sheet-close"
                  style={{ background: '#059669' }}
                  disabled={actionStates[deactivationTarget.nombre]?.loading}
                  onClick={() => setDeactivationStep('comment')}
                >
                  Recomendado para reingreso
                </button>
              </div>
            ) : (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void guardarInactivacion(deactivationTarget, 'reingreso_recomendado', reentryComment).then((saved) => saved && closeDeactivation());
                }}
              >
                <label htmlFor="reentry-comment" className="block text-xs font-semibold mb-2">Comentario para reingreso</label>
                <textarea
                  id="reentry-comment"
                  value={reentryComment}
                  onChange={(event) => setReentryComment(event.target.value)}
                  rows={4}
                  required
                  autoFocus
                  maxLength={1000}
                  className="w-full rounded-lg border p-3 text-sm"
                  style={{ borderColor: 'var(--border)', color: 'var(--text)', background: 'var(--surface)' }}
                />
                <div className="flex gap-2 mt-3">
                  <button type="button" className="bottom-sheet-close" style={{ background: 'var(--surface-2)', color: 'var(--text)', flex: 1 }} onClick={() => setDeactivationStep('options')}>
                    Volver
                  </button>
                  <button type="submit" className="bottom-sheet-close" style={{ background: '#059669', flex: 1 }} disabled={!reentryComment.trim() || actionStates[deactivationTarget.nombre]?.loading}>
                    {actionStates[deactivationTarget.nombre]?.loading ? 'Guardando…' : 'Guardar y desactivar'}
                  </button>
                </div>
              </form>
            )}
            <button
              type="button"
              onClick={closeDeactivation}
              className="bottom-sheet-close"
              style={{ marginTop: 12, background: 'var(--surface-2)', color: 'var(--text)' }}
              disabled={actionStates[deactivationTarget.nombre]?.loading}
            >
              Cancelar
            </button>
          </div>
        </div>,
        document.body
      )}
      {guideTarget && createPortal(
        <div className="confirm-overlay" onClick={closeGuide}>
          <div className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="guide-title" onClick={(e) => e.stopPropagation()}>
            <h3 id="guide-title" style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Agregar guía de devolución</h3>
            <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-3)', marginBottom: 14 }}>
              {nombreVisible(guideTarget.nombre)}
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void guardarInactivacion(guideTarget, 'agregar_guia', null, guideNumber).then((saved) => saved && closeGuide());
              }}
            >
              <label htmlFor="headmount-guide-number" className="block text-xs font-semibold mb-2">Número de guía</label>
              <input
                id="headmount-guide-number"
                value={guideNumber}
                onChange={(event) => setGuideNumber(event.target.value)}
                required
                autoFocus
                maxLength={120}
                className="w-full rounded-lg border p-3 text-sm"
                style={{ borderColor: 'var(--border)', color: 'var(--text)', background: 'var(--surface)' }}
              />
              <div className="flex gap-2 mt-3">
                <button type="button" className="bottom-sheet-close" style={{ background: 'var(--surface-2)', color: 'var(--text)', flex: 1 }} onClick={closeGuide}>
                  Cancelar
                </button>
                <button type="submit" className="bottom-sheet-close" style={{ background: '#d97706', flex: 1 }} disabled={!guideNumber.trim() || actionStates[guideTarget.nombre]?.loading}>
                  {actionStates[guideTarget.nombre]?.loading ? 'Guardando…' : 'Guardar guía'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function CalidadEmpowerlinkPreview({ recruiterId, role }: { recruiterId: string; role: 'supervisor' | 'reclutador' | 'admin' | null }) {
  // Solo visible para supervisores, no para administradores, porque la RPC solo permite supervisores notificar feedback de calidad.
  if (role !== 'supervisor') return null;
  const { calidad, loading, error, marcarNotificado } = useCalidadEmpowerlink(
    recruiterId,
    role,
  );

  if (!calidad || calidad.length === 0) return null;

  const formatearFecha = (iso: string | null): string => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  const chipColor = (tendencia: string | null): string => {
    switch (tendencia?.toLowerCase().trim()) {
      case 'positiva':
      case 'mejora':
        return 'chip green';
      case 'negativa':
      case 'alerta':
      case 'riesgo':
        return 'chip rose';
      case 'estable':
      case 'neutra':
        return 'chip slate';
      default:
        return 'chip slate';
    }
  };

  return (
    <div className="panel glass mb-4">
      <div className="panel-head flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 mb-1">
            Feedback de calidad — Tier 1
          </h3>
          <p className="text-xs text-slate-500">
            Alertas de calidad de tu equipo pendientes de notificar
          </p>
        </div>
        <span className="text-xs font-medium px-2 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
          {calidad.length} pendiente{calidad.length !== 1 ? 's' : ''}
        </span>
      </div>
      <div className="space-y-2">
        {calidad.map((c) => (
          <div
            key={c.data_id}
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3 rounded-xl border border-slate-100 bg-white"
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-semibold text-slate-700 truncate">
                  {c.nombre}
                </span>
                <span
                  className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${chipColor(c.tendencia)}`}
                >
                  {c.tendencia || '—'}
                </span>
              </div>
              {c.categoria && (
                <p className="text-xs text-slate-600 mb-1">
                  {c.categoria}
                </p>
              )}
              {c.detalle_mejora && (
                <p className="text-sm text-slate-800 mb-1">
                  {c.detalle_mejora}
                </p>
              )}
              {c.aviso_expira || c.avisos_numero || c.avisos_limite && (
                <div className="flex items-center gap-3 text-xs text-slate-500 mb-1">
                  {c.avisos_numero !== null && c.avisos_limite !== null && (
                    <span>
                      Avisos {c.avisos_numero} / {c.avisos_limite}
                    </span>
                  )}
                  {c.aviso_expira && (
                    <span>Expira {formatearFecha(c.aviso_expira)}</span>
                  )}
                </div>
              )}
              <span className="text-[10px] text-slate-400">
                {formatearFecha(c.creado_at)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => marcarNotificado(c.data_id)}
              disabled={loading}
              className="chip green no-underline whitespace-nowrap"
              title="Marcar como notificada"
              aria-label={`Notificar calidad de ${c.nombre}`}
            >
              Notificado
            </button>
          </div>
        ))}
      </div>
      {error && (
        <div className="mt-2 p-2 rounded-lg bg-rose-50 border border-rose-100">
          <p className="text-xs text-rose-700">{error}</p>
        </div>
      )}
    </div>
  );
}

function tierOf(score: number): { label: string; cls: string } {
  if (score >= 60) return { label: 'Leyenda', cls: 'tier-legend' };
  if (score >= 30) return { label: 'Élite', cls: 'tier-elite' };
  if (score >= 12) return { label: 'Pro', cls: 'tier-pro' };
  return { label: 'Miembro', cls: 'tier-rookie' };
}

function TopRecruitersPreview({ leaders, currentUserId }: { leaders: Leader[]; currentUserId: string }) {
  const maxScore = leaders[0]?.score || 1;
  const top3 = leaders.slice(0, 3);

  const avatarStyles = [
    { background: 'linear-gradient(135deg,#FBBF24,#F59E0B)' },
    { background: 'linear-gradient(135deg,#C7CEDB,#8E99AD)' },
    { background: 'linear-gradient(135deg,#E08D5A,#B96A3C)' },
  ];

  return (
    <div className="panel glass">
      <div className="panel-head">
        <h3>Top reclutadores</h3>
        <a href="#" onClick={(e) => e.preventDefault()} className="text-rose-400 hover:text-rose-300">Ranking →</a>
      </div>
      <div className="space-y-3">
        {top3.map((leader, index) => {
          const isCurrentUser = leader.id === currentUserId;
          const percentage = Math.max(6, Math.round((leader.score / maxScore) * 100));
          const tier = tierOf(leader.score);

          return (
            <div key={leader.id} className={`rank-row ${isCurrentUser ? 'me' : ''}`}>
              <span className="pos" style={{ color: index === 0 ? 'var(--gold)' : index === 1 ? 'var(--silver)' : 'var(--bronze)' }}>
                {index + 1}
              </span>
              <div className="avatar" style={{ width: '34px', height: '34px', fontSize: '12px', ...avatarStyles[index] }}>
                {inicialesNombre(leader.name)}
              </div>
              <div className="meta">
                <b>{nombreVisible(leader.name)}{isCurrentUser ? ' · Tú' : ''}</b>
                <div className="sub">
                  <span className={`tier ${tier.cls}`}>{tier.label}</span>
                  <span className="dim">{leader.teamSize} en equipo</span>
                </div>
                <div className="prog"><i style={{ width: `${percentage}%` }} /></div>
              </div>
              <span className="pts">{leader.score}<small>pts</small></span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function getTimeAgo(dateString: string | null): string {
  if (!dateString) return 'desconocido';
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  
  if (diffHours < 1) return 'hace unos min';
  if (diffHours < 24) return `hace ${diffHours} h`;
  if (diffDays < 7) return `hace ${diffDays} d`;
  return date.toLocaleDateString('es', { month: 'short', day: 'numeric' });
}

export function DashboardSection({ user, role, onOpenLeaderboard, onOpenInformeDiario, onOpenEnvios }: DashboardProps) {
  const [recruiterName, setRecruiterName] = useState('');
  const [supUrl, setSupUrl] = useState('');
  const [pendingReferrals, setPendingReferrals] = useState<RecruitSinAprobar[]>([]);
  const [pendingReferralAction, setPendingReferralAction] = useState<{
    id: string;
    type: 'aprobar' | 'rechazar';
  } | null>(null);
  const [aprobarTodosLoading, setAprobarTodosLoading] = useState(false);
  const [pendingReferralError, setPendingReferralError] = useState('');
  const [reclutadorAlias, setReclutadorAlias] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [showDetail, setShowDetail] = useState<'sin100' | 'con100' | 'enRacha' | 'sinRacha' | 'sinLogin' | 'sinMeta' | null>(null);
  const { leaders } = useLeaderboard();
  const {
    regularTeam,
    activeRegularTeam,
    reloadTeam,
    loading: teamLoading,
    error: teamError,
    totalHorasAprobadas,
    totalHorasNoAprobadas,
    sin100Horas,
    con100Horas,
  } = useEquipoEmpowerlink(user.id);
  // OLD Tier 2 API removed, new Tier 2 uses same team logic as Tier 1
  // const { filas: ttaiFilas, loading: ttaiLoading, error: ttaiError } = useTTAIEquipoTier2(user.id);
  // ASESORES COMERCIALES ASIGNADOS: filas de podio_comercios con supervisor
  // asignado en podio_comercios_asignado (solo las que tienen supervisor). No
  // son los placeholders "Asesor Comercial NNN" de get_equipo.
  const {
    data: asesoresAsignadosVivos,
    loading: asesoresLoading,
    error: asesoresError,
  } = useAsesoresComercialesAsignados(user.id);

  // Selector de mes: por defecto el mes en curso (datos vivos); meses cerrados
  // usan el cierre de get_horas_mes / get_bonus_referidos(p_mes).
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoActual());
  const periodos = useMemo(() => listaPeriodos(12), []);
  const {
    data: horasPeriodo,
    actual: periodoEsActual,
  } = useHorasPeriodo(user.id, periodo);
  const asesoresAsignados = useMemo(
    () => aplicarHorasPeriodo(asesoresAsignadosVivos, horasPeriodo),
    [asesoresAsignadosVivos, horasPeriodo]
  );

  // Comercio abierto en el portal de detalles (clic en el nombre).
  const [comercioAbierto, setComercioAbierto] = useState<AsesorComercialAsignado | null>(null);
  // Bono por referidos: una fila por empresa referida por este supervisor.
  const { rows: bonusReferidos } = useBonusReferidos(
    user.id,
    periodoEsActual ? null : rangoPeriodo(periodo).desde
  );

  // Comisiones estimadas: Tier 1 (daily_podio producción) + Tier 2 (equipo_tier2_daily).
  const { residencial: comisionRes, loading: comisionLoading, error: comisionError } = useComisionesRPC(user.id, periodo);

  // RACHA (equipo_snapshot): "en racha" = cumplió la semana anterior con 25h,
  // O ya lleva 25h en la semana actual, O su promedio de la semana es >= 5h/día.
  const { snapshots, loading: rachaLoading } = useSnapshots();
  const rachaMap = useMemo(
    () => construirRachaMap(activeRegularTeam, snapshots),
    [activeRegularTeam, snapshots]
  );
  const agentesEnRacha = useMemo(
    () => activeRegularTeam.filter((m) => tieneRacha(rachaMap.get(m.nombre))),
    [activeRegularTeam, rachaMap]
  );
  const agentesSinRacha = useMemo(
    () => activeRegularTeam.filter((m) => !tieneRacha(rachaMap.get(m.nombre))),
    [activeRegularTeam, rachaMap]
  );
  // Sin snapshots no se puede calcular la racha: los KPIs muestran "—".
  const sinDatosRacha = !rachaLoading && snapshots.length === 0;

  // LOGIN DE HOY: "quién entró hoy" + meta de 5 h.
  // El roster (regularTeam, de get_equipo) NO trae tiene_headmount: se cruza
  // contra el global. El hook solo lee las dos fuentes de datos de HOY.
  const { data: loginHoy, loading: loginLoading } = useLoginHoy();
  const { team: equipoGlobal, reload: reloadEquipo } = useEquipoGlobal();
  // Actividad de Minute (últimos 15 días): alimenta el badge "Sin login"
  // (cruce por tokens) y los estados derivados (≥1 min/7d → activo;
  // 0 min/15d → inactivo). Ver lib/actividad.ts.
  const nombresActividad = useMemo(
    () => activeRegularTeam.map((m) => m.nombre),
    [activeRegularTeam],
  );
  const { actividad } = useActividadMinute(nombresActividad);
  const loginMap = useMemo(() => {
    const headmount = cruzarHeadmount(
      activeRegularTeam.map((m) => m.nombre),
      equipoGlobal
    );
    const out = new Map<string, LoginHoyMiembro>();
    for (const m of activeRegularTeam) {
      const k = normalizarNombre(m.nombre);
      out.set(k, {
        nombre: m.nombre,
        tieneHeadmount: headmount.get(k) ?? false,
        horasHoy: loginHoy.horasPorNombre.get(k) ?? 0,
        tieneCheckin: loginHoy.checkinPorNombre.get(k) ?? false,
        // Segunda fuente: login confirmado contra la API de Minute. Cruce por
        // tokens (la forma completa del credencial no siempre coincide con la
        // del roster) con fallback a la coincidencia exacta mientras carga.
        // Solo se pinta verde si la lectura fue confiable.
        tieneLoginMinute:
          actividad.get(k)?.conLoginHoy ||
          loginHoy.loginAutoPorNombre.get(k) ||
          false,
      });
    }
    return out;
  }, [activeRegularTeam, equipoGlobal, loginHoy, actividad]);

  // ESTADO del agente (desde equipo_global) cruzado por nombre normalizado,
  // con la regla de actividad de Minute aplicada encima (ver lib/actividad.ts).
  const estadoMap = useMemo(() => {
    const map = new Map<string, EstadoAgente | null>();
    for (const m of equipoGlobal) {
      map.set(normalizarNombre(m.nombre), m.estado);
    }
    const out = new Map<string, EstadoAgente | null>();
    for (const [k, guardado] of map) {
      const derivado = estadoVisible(actividad.get(k), guardado);
      out.set(k, (derivado as EstadoAgente | null) ?? null);
    }
    return out;
  }, [equipoGlobal, actividad]);

  // AUTO-ACTIVO: un agente guardado como 'inactivo' que ya produjo >= 1 minuto
  // hoy en Minute se reactiva solo, sin intervención manual. El trigger de la
  // migración 20261212000000 hace lo mismo en la BD en el momento del sync;
  // este efecto cubre el caso en que el trigger aún no esté aplicado o el sync
  // no haya pasado, y deja el guardado y el chip iguales (recargamos el
  // equipo). El ref garantiza un solo intento por nombre por sesión.
  const autoActivados = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!equipoGlobal.length || !actividad.size) return;
    const equipoPorClave = new Map(
      equipoGlobal.map((m) => [normalizarNombre(m.nombre), m] as const)
    );
    const porActivar: string[] = [];
    for (const [clave, act] of actividad) {
      if (!act || act.minutos7 < 1) continue;
      if (autoActivados.current.has(clave)) continue;
      const miembro = equipoPorClave.get(clave);
      if (!miembro || miembro.estado !== 'inactivo') continue;
      autoActivados.current.add(clave);
      porActivar.push(miembro.nombre);
    }
    if (!porActivar.length) return;
    (async () => {
      for (const nombre of porActivar) {
        const { error } = await supabase.rpc('rpc_set_agente_estado', {
          p_nombre: nombre,
          p_estado: 'activo',
        });
        if (error) console.warn('[auto-activo] no se pudo activar', nombre, error.message);
      }
      await reloadEquipo();
    })();
  }, [actividad, equipoGlobal, reloadEquipo]);

  // PAGOS: "faltan datos de pago" por miembro. Se cruza por nombre (ver
  // lib/pagos.ts): es la única llave que `get_equipo` y
  // `recruit_payment_methods` comparten hoy.
  const { data: pagos } = usePagos();
  const pagosMap = useMemo(
    () =>
      construirPagosMap(
        activeRegularTeam.map((m) => m.nombre),
        pagos.filas
      ),
    [activeRegularTeam, pagos.filas]
  );

  const miembrosLogin = useMemo(() => [...loginMap.values()], [loginMap]);
  const resumenLogin = useMemo(() => construirLoginHoy(miembrosLogin), [miembrosLogin]);
  const faltantesLogin = useMemo(() => filtrarSinLogin(miembrosLogin), [miembrosLogin]);
  const faltantesMeta = useMemo(() => filtrarSinMeta(miembrosLogin), [miembrosLogin]);

  // Sin roster, o con el roster todavía cargando, los contadores no significan
  // nada: la tarjeta muestra "—" y NO se pinta la alerta (un 0 en rojo a las 8
  // de la mañana sería una incidencia que no existe).
  const sinDatosLogin = teamLoading || loginLoading || activeRegularTeam.length === 0;

  // Nombres que no cruzaron: se loguean para diagnosticar un eventual desajuste
  // de escritura entre podio_hoy y equipo_empowerlink. No son incidencias.
  useEffect(() => {
    if (sinDatosLogin) return;
    const perdidos = noEncontrados(miembrosLogin, loginHoy.vistos);
    if (perdidos.length > 0) {
      console.warn('[login-hoy] sin fila en podio_hoy ni en el parte:', perdidos);
    }
  }, [sinDatosLogin, miembrosLogin, loginHoy.vistos]);

  // Igual diagnóstico para el cruce de pagos. Casi todos los que no cruzan son
  // agentes que jamás pasaron por el flujo de apply (entraron por otra vía), así
  // que es informativo y no una incidencia: el chip los marca igual, solo que
  // sin link, porque no hay payment_token que armarles.
  useEffect(() => {
    if (!pagos.ok || teamLoading || regularTeam.length === 0) return;
    const sinFila = sinFilaPago(
      regularTeam.map((m) => m.nombre),
      pagos.filas
    );
    if (sinFila.length > 0) {
      console.warn(
        `[pagos] ${sinFila.length} de ${regularTeam.length} miembros sin fila en recruit_payment_methods:`,
        sinFila
      );
    }
  }, [pagos.ok, pagos.filas, teamLoading, regularTeam]);

  // La alerta urgente solo aplica a agentes CON flag bloqueante Y con 100 horas
  // aprobadas o más: los agentes por debajo de 100 h NO disparan la alerta.
  const flaggedMembers = activeRegularTeam.filter((m) => {
    const horas = parseHoras(m.horas_aprobadas);
    return Number.isFinite(horas) && horas >= 100 && isBlockingFlag(m.flag);
  });
  const hasFlags = flaggedMembers.length > 0;

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data, error } = await supabase
          .from('recruiters')
          .select('full_name, alias')
          .eq('id', user.id)
          .single();

        if (error) throw error;

        if (data) {
          setRecruiterName(data.full_name);
          setReclutadorAlias(data.alias ?? null);
          if (data.alias) {
            setSupUrl(`https://bypsolutionsbpo.com/aitrainer/apply/?reclutador=${encodeURIComponent(data.alias)}`);
          } else {
            setSupUrl('');
          }
        } else {
          setError('No encontrado en la tabla de reclutadores');
        }

        // Cargar referidos sin aprobar para este reclutador
        try {
          const pendientes = await fetchRecruitsSinAprobar(data?.alias ?? null);
          setPendingReferrals(pendientes);
          setPendingReferralError('');
        } catch (referralErr: any) {
          setPendingReferrals([]);
          setPendingReferralError(
            referralErr?.message || 'No se pudieron cargar los referidos pendientes'
          );
        }
      } catch (err: any) {
        setError(err.message || 'Error al cargar datos');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user.id]);

  const copyToClipboard = () => {
    if (!supUrl) return;
    navigator.clipboard.writeText(supUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const refreshPendingReferrals = useCallback(async () => {
    try {
      const pendientes = await fetchRecruitsSinAprobar(reclutadorAlias);
      setPendingReferrals(pendientes);
      setPendingReferralError('');
    } catch (err: any) {
      setPendingReferralError(
        err?.message || 'No se pudieron cargar los referidos pendientes'
      );
    }
  }, [reclutadorAlias]);

  // ── Acciones Tier 2 (equipo_tier2) ────────────────────────────────
  const handleAprobarReferido = async (id: string) => {
    if (pendingReferralAction || aprobarTodosLoading) return;
    setPendingReferralAction({ id, type: 'aprobar' });
    setPendingReferralError('');
    try {
      const result = await aprobarReferido(id);
      if (result.ok) {
        setPendingReferrals((prev) => prev.filter((r) => r.id !== id));
        // El recluta aprobado pasa a recruits: refrescar el equipo para que
        // aparezca sin esperar a recargar la pagina.
        await reloadTeam();
      } else {
        setPendingReferralError(result.error || 'No se pudo aprobar el referido.');
        await refreshPendingReferrals();
      }
    } finally {
      setPendingReferralAction(null);
    }
  };

  const handleRechazarReferido = async (id: string) => {
    if (pendingReferralAction || aprobarTodosLoading) return;
    setPendingReferralAction({ id, type: 'rechazar' });
    setPendingReferralError('');
    try {
      const result = await rechazarReferido(id);
      if (result.ok) {
        setPendingReferrals((prev) => prev.filter((r) => r.id !== id));
      } else {
        setPendingReferralError(result.error || 'No se pudo rechazar el referido.');
        await refreshPendingReferrals();
      }
    } finally {
      setPendingReferralAction(null);
    }
  };

  const handleAprobarTodos = async () => {
    if (aprobarTodosLoading || pendingReferralAction) return;
    setAprobarTodosLoading(true);
    setPendingReferralError('');
    const fallos: string[] = [];
    try {
      for (const referral of pendingReferrals) {
        const result = await aprobarReferido(referral.id);
        if (result.ok) {
          setPendingReferrals((prev) => prev.filter((r) => r.id !== referral.id));
        } else {
          fallos.push(
            `${referral.full_name || 'Sin nombre'}: ${result.error || 'error desconocido'}`
          );
        }
      }
      await reloadTeam();
      if (fallos.length > 0) {
        setPendingReferralError(
          `${fallos.length} referido${fallos.length !== 1 ? 's' : ''} no se pudo aprobar. ${fallos[0]}`
        );
        await refreshPendingReferrals();
      }
    } finally {
      setAprobarTodosLoading(false);
    }
  };

  if (loading || teamLoading || asesoresLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="kpis">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="kpi glass animate-pulse">
              <div className="space-y-3">
                <div className="h-4 bg-slate-200 rounded w-1/2" />
                <div className="h-8 bg-slate-200 rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
        <div className="aff animate-pulse" style={{ background: 'var(--bg-2)' }}>
          <div className="space-y-3">
            <div className="h-4 bg-slate-200 rounded w-1/3" />
            <div className="h-10 bg-slate-200 rounded w-full" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in">
      <div className="page-head">
        <div>
          <p className="overline">Panel · {new Date().toLocaleDateString('es', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h2>
            Hola, {recruiterName ? recruiterName.split(' ')[0] : 'Reclutador'} <span className="grad-text">✦</span>
          </h2>
          <p className="text-slate-500">Gestiona tu equipo y horas aprobadas.</p>
        </div>
      </div>

       <div className="comisiones-panel animate-fade-in">
         <div className="comisiones-head">
           <div className="comisiones-title">
             {periodoEsActual ? 'Comisiones estimadas' : `Cierre ${labelPeriodo(periodo)}`}
           </div>
           <label className="comisiones-sub" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
             Mes:
             <select
               value={clavePeriodo(periodo)}
               onChange={(e) => setPeriodo(parseClavePeriodo(e.target.value))}
               aria-label="Seleccionar mes"
               style={{ background: 'transparent', border: '1px solid currentColor', borderRadius: 6, padding: '2px 6px' }}
             >
               {periodos.map((p, i) => (
                 <option key={clavePeriodo(p)} value={clavePeriodo(p)}>
                   {labelPeriodo(p)}{i === 0 ? ' (en curso)' : ''}
                 </option>
               ))}
             </select>
             {comisionLoading && <span>Cargando…</span>}
           </label>
         </div>
         {comisionError && (
           <p className="text-sm text-rose-600">No se pudo cargar el histórico: {comisionError}</p>
         )}
         <div className="comisiones-grid">
           <div className="comision-item">
             <div className="label">Residencial</div>
             <div className="monto">{comisionLoading ? '—' : `$${comisionRes.monto.toFixed(2)}`}</div>
             <div className="detalle">
               {comisionLoading
                 ? 'Cargando…'
                 : `${comisionRes.horas.toFixed(2)} h × $0.30`}
             </div>
           </div>
           <div className="comision-item">
             <div className="label">Comercial</div>
             <div className="monto">
               {comisionLoading ? '—' : `$${(asesoresAsignados.reduce((s, m) => s + (Number(m.horas_mes) || 0), 0) * 0.70).toFixed(2)}`}
             </div>
             <div className="detalle">
               {comisionLoading
                 ? 'Cargando…'
                 : `${asesoresAsignados.reduce((s, m) => s + (Number(m.horas_mes) || 0), 0).toFixed(2)} h × $0.70 cada hora (desde la hora 1)`}
             </div>
           </div>
         </div>
       </div>

      {activeRegularTeam.length > 0 && hasFlags && (
        <div className="status-banner glass animate-fade-in">
          <div className="status-row">
            <span className="status-icon">{hasFlags ? '⚠️' : '✓'}</span>
            <div>
              <p className="overline">Estado del equipo</p>
              <span className={`status-pill ${hasFlags ? 'pendiente' : 'aprobado'}`}>
                {hasFlags ? 'Pendiente' : 'Aprobado'}
              </span>
            </div>
          </div>

          {hasFlags && (
            <div className="urgent-alert" role="alert" aria-live="assertive">
              <div className="urgent-alert-head">
                <span className="urgent-dot" />
                <strong>Atención inmediata requerida</strong>
                <span className="urgent-count">{flaggedMembers.length}</span>
              </div>
              <ul className="urgent-list">
                {flaggedMembers.map((m) => (
                  <li key={m.nombre} className="urgent-item">
                    <span className="urgent-name">{nombreVisible(m.nombre)}</span>
                    <span className="urgent-flag">{m.flag}</span>
                  </li>
                ))}
              </ul>
              <p className="urgent-foot">Estos elementos deben resolverse cuanto antes, sin excepción.</p>
            </div>
          )}
        </div>
      )}

      {/* Sin roster o sin datos de hoy no hay alerta: un 0 en rojo a las 8 de la
          mañana sería una incidencia que no existe. El contador queda en "—". */}
      {!sinDatosLogin && resumenLogin.sinLogin > 0 && (
        <button
          type="button"
          onClick={() => {
            document.getElementById('asistencia-hoy')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
          aria-label={`Ver asistencia hoy: ${resumenLogin.sinLogin} sin login`}
        >
          <AlertCircle className="w-4 h-4" />
          <span>Sin login hoy: {resumenLogin.sinLogin}</span>
          <ChevronRight className="w-3 h-3 ml-auto" />
        </button>
      )}

      <div className="mb-4" id="asistencia-hoy" />

      <div className="kpis">
        <KPICard
          icon={<Users className="w-5 h-5" />}
          label="Mi equipo"
          short="Equipo"
          value={activeRegularTeam.length}
          iconColor="rose"
        />
        <KPICard
          icon={<TrendingUp className="w-5 h-5" />}
          label="Horas totales"
          short="Horas"
          value={totalHorasAprobadas}
          iconColor="green"
        />
        <KPICard
          icon={<Clock className="w-5 h-5" />}
          label="Horas no aprobadas"
          short="No aprob."
          value={totalHorasNoAprobadas}
          iconColor="blue"
        />
        <button
          onClick={() => setShowDetail(showDetail === 'sin100' ? null : 'sin100')}
          className={`kpi glass text-left cursor-pointer hover:border-rose-400 transition-colors${sin100Horas.length > 0 ? ' kpi-tint-rose' : ''}`}
        >
          <div className="ic amber">
            <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
              <path d="M12 9v4" />
              <path d="M12 17h.01" />
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
            </svg>
          </div>
          <div className="num">{sin100Horas.length}</div>
          <div className="lbl">Sin 100 horas</div>
          <div className="kpi-short" aria-hidden="true">Sin 100 h</div>
          {sin100Horas.length > 0 && (
            <div className="delta" style={{ color: 'var(--accent-2)' }}>⚠</div>
          )}
        </button>
        <button
          onClick={() => setShowDetail(showDetail === 'con100' ? null : 'con100')}
          className={`kpi glass text-left cursor-pointer hover-border-green-400 transition-colors${con100Horas.length > 0 ? ' kpi-tint-green' : ''}`}
        >
          <div className="ic green">
            <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <div className="num">{con100Horas.length}</div>
          <div className="lbl">Con 100 horas</div>
          <div className="kpi-short" aria-hidden="true">Con 100 h</div>
        </button>
        <button
          onClick={() => setShowDetail(showDetail === 'enRacha' ? null : 'enRacha')}
          className={`kpi glass text-left cursor-pointer hover:border-green-400 transition-colors${!sinDatosRacha && agentesEnRacha.length > 0 ? ' kpi-tint-green' : ''}`}
        >
          <div className="ic green">
            <Flame className="w-5 h-5" />
          </div>
          <div className="num">{rachaLoading || sinDatosRacha ? '—' : agentesEnRacha.length}</div>
          <div className="lbl">Agentes en racha</div>
          <div className="kpi-short" aria-hidden="true">En racha</div>
          {!sinDatosRacha && !rachaLoading && agentesEnRacha.length > 0 && (
            <div className="delta">🔥</div>
          )}
        </button>
        <button
          onClick={() => setShowDetail(showDetail === 'sinRacha' ? null : 'sinRacha')}
          className={`kpi glass text-left cursor-pointer hover:border-rose-400 transition-colors${!sinDatosRacha && agentesSinRacha.length > 0 ? ' kpi-tint-rose' : ''}`}
        >
          <div className="ic amber">
            <TrendingDown className="w-5 h-5" />
          </div>
          <div className="num">{rachaLoading || sinDatosRacha ? '—' : agentesSinRacha.length}</div>
          <div className="lbl">Agentes sin racha</div>
          <div className="kpi-short" aria-hidden="true">Sin racha</div>
          {!sinDatosRacha && !rachaLoading && agentesSinRacha.length > 0 && (
            <div className="delta down">⚠</div>
          )}
        </button>

        {/* --- Login de hoy (portal-app/src/lib/loginHoy.ts) ---
            En móvil (.kpi .lbl está oculto) los 11 contadores son números sueltos
            sin contexto, así que cada tarjeta nueva lleva un abreviado que solo
            se ve en ese breakpoint. */}
        <button
          onClick={() => setShowDetail(showDetail === 'sinLogin' ? null : 'sinLogin')}
          className={`kpi glass text-left cursor-pointer hover:border-rose-400 transition-colors${!sinDatosLogin && resumenLogin.sinLogin > 0 ? ' kpi-tint-rose' : ''}`}
        >
          <div className="ic rose">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="num">{sinDatosLogin ? '—' : resumenLogin.sinLogin}</div>
          <div className="lbl">Sin login hoy</div>
          <div className="kpi-short" aria-hidden="true">Sin login</div>
          {!sinDatosLogin && resumenLogin.sinLogin > 0 && (
            <div className="delta down">⚠</div>
          )}
        </button>
        <button
          onClick={() => setShowDetail(showDetail === 'sinMeta' ? null : 'sinMeta')}
          className={`kpi glass text-left cursor-pointer hover:border-amber-400 transition-colors${!sinDatosLogin && resumenLogin.sinMeta > 0 ? ' kpi-tint-amber' : ''}`}
        >
          <div className="ic amber">
            <Clock className="w-5 h-5" />
          </div>
          <div className="num">{sinDatosLogin ? '—' : resumenLogin.sinMeta}</div>
          <div className="lbl">Sin cumplir la meta</div>
          <div className="kpi-short" aria-hidden="true">Sin meta</div>
          {!sinDatosLogin && resumenLogin.sinMeta > 0 && (
            <div className="delta down">⚠</div>
          )}
        </button>
        <div className="kpi glass">
          <div className="ic green">
            <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <div className="num">{sinDatosLogin ? '—' : resumenLogin.conLogin}</div>
          <div className="lbl">Con login hoy</div>
          <div className="kpi-short" aria-hidden="true">Con login</div>
        </div>
        <div className="kpi glass">
          <div className="ic green">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div className="num">{sinDatosLogin ? '—' : resumenLogin.conMeta}</div>
          <div className="lbl">Meta {META_DIARIA_HORAS} h cumplida</div>
          <div className="kpi-short" aria-hidden="true">Meta ok</div>
        </div>
      </div>

      {/* El denominador tiene que poder defenderse en una reunión: sin headmount
          no hay forma de que la persona haya entrado al podio, así que se
          declara aparte y no se cuenta como incidencia. */}
      {!sinDatosLogin && (
        <p className="login-foot">
          {resumenLogin.evaluados} evaluados · {resumenLogin.sinHeadmount} sin headmount (fuera del conteo)
          {!loginHoy.hayCheckins && ' · sin check-in: solo producción'}
          {loginHoy.autoOk
            ? ` · Minute auto: ${loginHoy.autoConLogin} con actividad`
            : ' · Minute auto no disponible'}
        </p>
      )}

      {showDetail === 'sin100' && sin100Horas.length > 0 && (
        <div className="glass panel">
          <div className="panel-head">
            <h3>Miembros sin 100 horas aprobadas</h3>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-100">
              {sin100Horas.length} miembros
            </span>
          </div>
          <div>
            {sin100Horas.map((member, idx) => (
              <div key={member.nombre} className="lead">
                <div className={`av2 ${String.fromCharCode(97 + (idx % 4))}`}>
                  {inicialesNombre(member.nombre)}
                </div>
                <div className="meta">
                  <a href={podioUrl(member.nombre)} target="_blank" rel="noopener noreferrer" className="hover:text-rose-400 transition-colors" title={nombreVisible(member.nombre)}>
                    <b>{nombreVisible(member.nombre)}</b>
                  </a>
                  <span>
                    {member.horas_aprobadas ? `${formatHours(member.horas_aprobadas)} h aprobadas` : 'Sin horas aprobadas'}
                    {member.no_aprobadas ? ` · ${formatHours(member.no_aprobadas)} h no aprobadas` : ''}
                    {member.flag ? ` · ${member.flag}` : ''}
                  </span>
                </div>
                <span className="chip amber">Faltan {(100 - parseHoras(member.horas_aprobadas)).toFixed(2)} h</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {showDetail === 'con100' && con100Horas.length > 0 && (
        <div className="glass panel">
          <div className="panel-head">
            <h3>Miembros con 100 horas aprobadas</h3>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-green-50 text-green-700 border border-green-100">
              {con100Horas.length} miembros
            </span>
          </div>
          <div>
            {con100Horas.map((member, idx) => (
              <div key={member.nombre} className="lead">
                <div className={`av2 ${String.fromCharCode(97 + (idx % 4))}`}>
                  {inicialesNombre(member.nombre)}
                </div>
                <div className="meta">
                  <a href={podioUrl(member.nombre)} target="_blank" rel="noopener noreferrer" className="hover:text-rose-400 transition-colors" title={nombreVisible(member.nombre)}>
                    <b>{nombreVisible(member.nombre)}</b>
                  </a>
                  <span>
                    {member.horas_aprobadas ? `${formatHours(member.horas_aprobadas)} h aprobadas` : 'Sin horas aprobadas'}
                    {member.no_aprobadas ? ` · ${formatHours(member.no_aprobadas)} h no aprobadas` : ''}
                    {member.flag ? ` · ${member.flag}` : ''}
                  </span>
                </div>
                <span className="chip green">✓ 100 h</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {(showDetail === 'enRacha' || showDetail === 'sinRacha') && sinDatosRacha && (
        <div className="glass panel">
          <p className="text-slate-500 text-sm">
            No hay datos de racha disponibles (equipo_snapshot). Verifica tu conexión e intenta de nuevo más tarde.
          </p>
        </div>
      )}

      {showDetail === 'enRacha' && !sinDatosRacha && agentesEnRacha.length > 0 && (
        <div className="glass panel">
          <div className="panel-head">
            <h3>Agentes en racha</h3>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-green-50 text-green-700 border border-green-100">
              {agentesEnRacha.length} agentes
            </span>
          </div>
          <div>
            {agentesEnRacha.map((member, idx) => {
              const r: RachaInfo | undefined = rachaMap.get(member.nombre);
              return (
                <div key={member.nombre} className="lead">
                  <div className={`av2 ${String.fromCharCode(97 + (idx % 4))}`}>
                    {inicialesNombre(member.nombre)}
                  </div>
                  <div className="meta">
                    <a href={podioUrl(member.nombre)} target="_blank" rel="noopener noreferrer" className="hover:text-rose-400 transition-colors" title={nombreVisible(member.nombre)}>
                      <b>{nombreVisible(member.nombre)}</b>
                    </a>
                    <span>
                      {r
                        ? `${r.horasSemana.toFixed(1)} h esta semana · ${r.semanasEnRacha} ${r.semanasEnRacha === 1 ? 'semana' : 'semanas'} en racha · promedio ${r.promedioDiario.toFixed(1)} h/día`
                        : 'En racha'}
                    </span>
                  </div>
                  <span className="chip green">🔥 En racha</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showDetail === 'sinRacha' && !sinDatosRacha && agentesSinRacha.length > 0 && (
        <div className="glass panel">
          <div className="panel-head">
            <h3>Agentes sin racha</h3>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-100">
              {agentesSinRacha.length} agentes
            </span>
          </div>
          <div>
            {agentesSinRacha.map((member, idx) => {
              const r: RachaInfo | undefined = rachaMap.get(member.nombre);
              return (
                <div key={member.nombre} className="lead">
                  <div className={`av2 ${String.fromCharCode(97 + (idx % 4))}`}>
                    {inicialesNombre(member.nombre)}
                  </div>
                  <div className="meta">
                    <a href={podioUrl(member.nombre)} target="_blank" rel="noopener noreferrer" className="hover:text-rose-400 transition-colors" title={nombreVisible(member.nombre)}>
                      <b>{nombreVisible(member.nombre)}</b>
                    </a>
                    <span>
                      {r
                        ? `${r.horasSemana.toFixed(1)} h esta semana · faltan ${r.faltanSemana.toFixed(1)} h · promedio ${r.promedioDiario.toFixed(1)} h/día`
                        : 'Sin datos de racha'}
                    </span>
                  </div>
                  <span className="chip amber">Sin racha</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showDetail === 'sinLogin' && !sinDatosLogin && (
        <div className="glass panel">
          <div className="panel-head">
            <h3>Sin login hoy</h3>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-100">
              {faltantesLogin.length} de {resumenLogin.evaluados}
            </span>
          </div>
          <div>
            {faltantesLogin.map((m, idx) => (
              <div key={m.nombre} className="lead">
                <div className={`av2 ${String.fromCharCode(97 + (idx % 4))}`}>
                  {inicialesNombre(m.nombre)}
                </div>
                <div className="meta">
                  <a href={podioUrl(m.nombre)} target="_blank" rel="noopener noreferrer" className="hover:text-rose-400 transition-colors" title={nombreVisible(m.nombre)}>
                    <b>{nombreVisible(m.nombre)}</b>
                  </a>
                  <span>Sin check-in, sin producción en el podio y sin login automático en Minute</span>
                </div>
                <span className="chip rose">Sin login</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {showDetail === 'sinMeta' && !sinDatosLogin && (
        <div className="glass panel">
          <div className="panel-head">
            <h3>Sin cumplir la meta de {META_DIARIA_HORAS} h</h3>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-100">
              {faltantesMeta.length} de {resumenLogin.evaluados}
            </span>
          </div>
          <div>
            {faltantesMeta.map((m, idx) => (
              <div key={m.nombre} className="lead">
                <div className={`av2 ${String.fromCharCode(97 + (idx % 4))}`}>
                  {inicialesNombre(m.nombre)}
                </div>
                <div className="meta">
                  <a href={podioUrl(m.nombre)} target="_blank" rel="noopener noreferrer" className="hover:text-rose-400 transition-colors" title={nombreVisible(m.nombre)}>
                    <b>{nombreVisible(m.nombre)}</b>
                  </a>
                  <span>
                    {m.horasHoy.toFixed(1)} h hoy · faltan{' '}
                    {(META_DIARIA_HORAS - m.horasHoy).toFixed(1)} h
                    {m.tieneCheckin ? ' · con check-in' : ''}
                    {m.tieneLoginMinute ? ' · Minute' : ''}
                  </span>
                </div>
                <span className="chip amber">
                  {m.horasHoy.toFixed(1)} / {META_DIARIA_HORAS} h
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {supUrl && (
        <div className="aff">
          <p className="overline">Tus enlaces de afiliado</p>
          <div className="aff-row">
            <span className="aff-label">Tier 1 (EmpowerLink):</span>
            <div className="aff-url">
              <Link2 className="w-4 h-4" />
              <span>{supUrl}</span>
            </div>
            <button
              onClick={copyToClipboard}
              className="btn-copy"
            >
              <Copy className="w-4 h-4" />
              {copied ? '¡Copiado!' : 'Copiar enlace'}
            </button>
          </div>
        </div>
      )}

      {(pendingReferrals.length > 0 || pendingReferralError) && (
        <div className="panel glass">
          <div className="panel-head">
            <h3>Referidos sin aprobar</h3>
            <div className="flex items-center gap-2">
              {pendingReferrals.length > 0 && (
                <span className="text-xs font-medium px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-100">
                  {pendingReferrals.length} pendiente{pendingReferrals.length !== 1 ? 's' : ''}
                </span>
              )}
              {pendingReferrals.length > 1 && (
                <button
                  type="button"
                  onClick={handleAprobarTodos}
                  disabled={aprobarTodosLoading || pendingReferralAction !== null}
                  className="btn-primary text-xs py-1.5 px-3"
                  title="Aprobar todos los referidos pendientes"
                >
                  {aprobarTodosLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Aprobando...
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      Aprobar todos
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
          {pendingReferralError && (
            <div className="mb-3 rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-xs text-rose-700" role="alert">
              {pendingReferralError}
            </div>
          )}
          <div className="space-y-2">
            {pendingReferrals.map((r) => {
              const busy = pendingReferralAction?.id === r.id;
              const approving = busy && pendingReferralAction?.type === 'aprobar';
              const rejecting = busy && pendingReferralAction?.type === 'rechazar';
              const disabled = busy || aprobarTodosLoading;
              return (
              <div key={r.id} className="lead">
                <div className={`av2 ${String.fromCharCode(97 + (parseInt(r.id.replace(/-/g, ''), 16) || 0) % 4)}`}>
                  {r.full_name ? r.full_name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) : '??'}
                </div>
                <div className="meta">
                  <b>{r.full_name || 'Sin nombre'}</b>
                  <span>
                    {r.whatsapp ? r.whatsapp : 'Sin tel'}{r.referred_by ? ` · Ref: ${r.referred_by}` : ''}
                  </span>
                </div>
                <div className="lead-chips">
                  {r.whatsapp && (
                    <>
                      {(() => {
                        const wa = r.whatsapp!.replace(/\D/g, '');
                        return (
                          <>
                            <button
                              type="button"
                              onClick={() => (window.location.href = `https://wa.me/${wa}`)}
                              disabled={disabled}
                              className="chip blue no-underline"
                              title="Llamar por WhatsApp"
                              aria-label={`Llamar a ${r.full_name}`}
                            >
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 17.5v-2.5a1 1 0 011-1zM4.5 4.5v5.25c0 .621.504 1.125 1.125 1.125h5.25c.621 0 1.125-.504 1.125-1.125V9a3 3 0 012.25-2.828l2.121-2.121a1 1 0 011.414 0l2.829 2.829a1 1 0 010 1.414l-2.829 2.829a1 1 0 01-1.414 0L9.75 12.75a3 3 0 01-2.828-2.828z" />
                              </svg>
                            </button>
                            <button
                              type="button"
                              onClick={() => (window.location.href = `https://wa.me/${wa}?text=Hola%2C%20tengo%20una%20noticia%20sobre%20su%20registro%20en%20ByP%20Soluciones`)}
                              disabled={disabled}
                              className="chip green no-underline"
                              title="Enviar mensaje de WhatsApp"
                              aria-label={`Mensaje de WhatsApp a ${r.full_name}`}
                            >
                              <MessageCircle className="w-3 h-3" />
                            </button>
                          </>
                        );
                      })()}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleAprobarReferido(r.id)}
                    disabled={disabled}
                    className="chip green no-underline"
                    title="Aprobar referido"
                    aria-label={`Aprobar a ${r.full_name}`}
                  >
                    {approving ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Check className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRechazarReferido(r.id)}
                    disabled={disabled}
                    className="chip rose no-underline"
                    title="Rechazar referido"
                    aria-label={`Rechazar a ${r.full_name}`}
                  >
                    {rejecting ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Trash2 className="w-3 h-3" />
                    )}
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {(role === 'supervisor' || role === 'admin') && (
        <OnboardingSection supervisorId={user.id} onVerEnvios={onOpenEnvios} />
      )}

      <EquipoPreview
        team={activeRegularTeam}
        recruiterId={user.id}
        onReloadTeam={reloadTeam}
        loginMap={loginMap}
        pagosMap={pagosMap}
        pagosOk={pagos.ok}
        estadoMap={estadoMap}
       />
       <CalidadEmpowerlinkPreview recruiterId={user.id} role={role} />
      <TopRecruitersPreview leaders={leaders} currentUserId={user.id} />

       {asesoresAsignados.length > 0 && (
         <div className="panel glass">
           <div className="panel-head">
             <h3>Asesores Comerciales activos</h3>
             <span className="text-xs font-medium px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
               {asesoresAsignados.length} activos
             </span>
             <a
               href="https://bypsolutionsbpo.com/aitrainer/podio/empresas/"
               className="text-xs font-medium text-rose-500 hover:text-rose-600 hover:underline"
               title="Abrir Podio Empresas"
             >
               Podio Empresas →
             </a>
           </div>
           <div className="space-y-1.5">
             {asesoresAsignados.map((member, idx) => {
               const horasHoy = Number(member.horas_del_dia) || 0;
               const horasMes = Number(member.horas_mes ?? member.total_horas) || 0;
               const promedioDia = Number(member.promedio_14d) || 0;
               const haLogueadoHoy = horasHoy > 0;
               return (
                 <div key={member.nombre_comercio} className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-slate-100 bg-white hover:bg-slate-50 transition-colors">
                   <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl font-bold text-sm ${String.fromCharCode(97 + (idx % 4))}`}>
                     AC
                   </div>
                   <div className="min-w-0 flex-1">
                     <button
                       type="button"
                       onClick={() => setComercioAbierto(member)}
                       className="font-semibold text-slate-900 hover:text-blue-600 transition-colors text-left"
                       title={`Ver detalles de ${member.nombre_comercio}`}
                     >
                       {member.nombre_comercio}
                     </button>
                     <p className="text-[12px] text-slate-500 mt-0.5">
                       {haLogueadoHoy ? `${horasHoy.toFixed(2)} h hoy` : 'Sin horas hoy'} · mes {horasMes.toFixed(2)} h · promedio {promedioDia.toFixed(2)} h/día
                     </p>
                   </div>
                    <span className={`chip shrink-0 px-3 py-1 text-xs font-medium rounded-full transition-all ${haLogueadoHoy ? 'bg-emerald-600 text-white border border-emerald-600' : 'bg-rose-50 text-rose-600 border border-rose-100'}`}>
                      {haLogueadoHoy ? 'Login hoy' : 'Sin login hoy'}
                    </span>
                 </div>
               );
             })}
           </div>
         </div>
       )}

      {/* Micro-dashboard de referidos: nombre del referido + horas del mes +
          estado del bono ($0.70/h sobre 51 h). Solo visible para administradores. */}
      {(role === 'admin') && <ReferralBonusDashboard rows={bonusReferidos} />}

      {(error || teamError || asesoresError) && (
        <div className="bg-rose-50 border border-rose-100 rounded-xl p-4">
          <p className="text-sm text-rose-700">{error || teamError || asesoresError}</p>
        </div>
      )}

      <button
        type="button"
        onClick={onOpenLeaderboard}
        className="btn-ghost w-full sm:w-auto"
        style={{ marginTop: 4 }}
      >
        Ver ranking completo →
      </button>

      <ComercioDetallePortal
        data={comercioAbierto ? aDetalleComercio(comercioAbierto) : null}
        onClose={() => setComercioAbierto(null)}
      />
    </div>
  );
}

type FiltroEstado = 'todos' | 'activo' | 'aceptado' | 'en_proceso' | 'debe_entregar' | 'inactivo' | 'desactivados';
type FiltroBinario = 'todos' | 'si' | 'no';
type FiltroTipo = 'todos' | 'agente' | 'asesor';
type FiltroAprob = 'todos' | 'aprobado' | 'pendiente';
type FiltroHoras = 'todos' | 'cero' | 'sub100' | 'sobre100';
type OrdenGlobal = 'estado' | 'nombre_az' | 'nombre_za' | 'horas_desc' | 'horas_asc';
type PresetGlobal = 'ninguno' | 'activos' | 'asesores' | 'entregar' | 'enProceso' | 'desactivados';

const SUP_TODOS = '__todos__';
const SUP_SIN = '__sin_supervisor__';

const ESTADO_FILTERS: { value: FiltroEstado; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'activo', label: 'Activo' },
  { value: 'aceptado', label: 'Aceptado' },
  { value: 'en_proceso', label: 'En proceso' },
  { value: 'debe_entregar', label: 'Debe entregar headmount' },
  { value: 'inactivo', label: 'Inactivo' },
  { value: 'desactivados', label: 'Desactivados' },
];

const HEADMOUNT_FILTERS: { value: FiltroBinario; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'si', label: 'Con headmount' },
  { value: 'no', label: 'Sin headmount' },
];

const TIPO_FILTERS: { value: FiltroTipo; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'agente', label: 'Agentes' },
  { value: 'asesor', label: 'Asesores comerciales' },
];

const APROB_FILTERS: { value: FiltroAprob; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'aprobado', label: 'Aprobado' },
  { value: 'pendiente', label: 'Pendiente' },
];

const HORAS_FILTERS: { value: FiltroHoras; label: string }[] = [
  { value: 'todos', label: 'Todas' },
  { value: 'cero', label: '0 h' },
  { value: 'sub100', label: 'Entre 1 y 99 h' },
  { value: 'sobre100', label: '100 h o más' },
];

const ORDEN_OPTIONS: { value: OrdenGlobal; label: string }[] = [
  { value: 'estado', label: 'Estado y horas' },
  { value: 'nombre_az', label: 'Nombre (A–Z)' },
  { value: 'nombre_za', label: 'Nombre (Z–A)' },
  { value: 'horas_desc', label: 'Más horas primero' },
  { value: 'horas_asc', label: 'Menos horas primero' },
];

/** Traduce el estado crudo de un miembro a la clave usada por los filtros. */
function estadoKeyDe(m: { estado: EstadoAgente | null; inactivados?: boolean | null }): FiltroEstado | 'otro' {
  if (m.inactivados) return 'desactivados';
  if (m.estado == null) return 'aceptado';
  if (m.estado === 'activo') return 'activo';
  if (m.estado === 'en proceso') return 'en_proceso';
  if (m.estado === 'debe entregar headmount') return 'debe_entregar';
  if (m.estado === 'inactivo') return 'inactivo';
  return 'otro';
}

const ESTADO_CHIP_CLASS: Record<string, string> = {
  aceptado: 'estado-chip aceptado',
  activo: 'estado-chip activo',
  en_proceso: 'estado-chip en-proceso',
  debe_entregar: 'estado-chip debe-entregar',
  inactivo: 'estado-chip inactivo',
  desactivados: 'estado-chip desactivado',
  otro: 'estado-chip en-proceso',
};

const ESTADO_AVATONE: Record<string, string> = {
  activo: 'b',
  aceptado: 'a',
  en_proceso: 'a',
  debe_entregar: 'c',
  inactivo: 'd',
  desactivados: 'd',
  otro: 'a',
};

const MOTIVO_INACTIVACION_LABEL: Record<string, string> = {
  no_puede_reingresar: 'No puede reingresar',
  reingreso_recomendado: 'Reingreso recomendado',
  headmount_devuelto: 'Headmount devuelto',
  debe_headmount: 'Debe headmount',
};

/** Tonos de avatar estables (no aleatorios) para el rail de supervisores. */
const SUP_TONES = ['a', 'b', 'c', 'd'];

function toneFor(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return SUP_TONES[h % SUP_TONES.length];
}

function PendientesAprobar() {
  const [rows, setRows] = useState<PendienteTtai[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<Record<string, 'aprobar' | 'eliminar' | undefined>>({});
  const [queued, setQueued] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');

  const reload = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      setRows(await fetchPendientesTtai());
    } catch (e: any) {
      setError(friendlyNetworkMessage(e, 'Error al cargar pendientes'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const hasRows = rows.length > 0;

  useEffect(() => {
    if (!hasRows) return;
    const id = window.setInterval(() => {
      void reload(true);
    }, 7000);
    return () => window.clearInterval(id);
  }, [hasRows, reload]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  const aprobar = async (row: PendienteTtai) => {
    setBusy((prev) => ({ ...prev, [row.id]: 'aprobar' }));
    try {
      const res = await aprobarTtai(row.id);
      if (!res.ok) {
        alert(`No se pudo reencolar la activación: ${res.reason || res.error || 'error desconocido'}`);
      } else {
        setQueued((prev) => ({ ...prev, [row.id]: true }));
        window.setTimeout(() => {
          setQueued((prev) => {
            const next = { ...prev };
            delete next[row.id];
            return next;
          });
        }, 4000);
      }
      await reload(true);
    } finally {
      setBusy((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
    }
  };

  const eliminar = async (row: PendienteTtai) => {
    if (!confirm(`¿Eliminar el registro de ${row.nombre || row.email || 'este candidato'}?`)) return;
    setBusy((prev) => ({ ...prev, [row.id]: 'eliminar' }));
    try {
      const res = await rechazarTtai(row.id);
      if (!res.ok) alert(`No se pudo eliminar: ${res.reason || 'error desconocido'}`);
      await reload(true);
    } finally {
      setBusy((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
    }
  };

  if (!loading && rows.length === 0 && !error) return null;

  const procesandoCount = rows.filter((row) => row.estado === 'procesando').length;
  const enColaCount = rows.filter((row) => row.estado === 'pendiente').length;

  return (
    <section className="panel glass" aria-label="Agentes aún sin aprobar">
      <div className="flex items-center justify-between gap-3 px-1 pb-3">
        <div>
          <h3 className="text-base font-bold">Agentes aún sin aprobar</h3>
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>
            {loading
              ? 'Cargando…'
              : `${rows.length} solicitud${rows.length === 1 ? '' : 'es'}${enColaCount > 0 ? ` · ${enColaCount} en cola` : ''}${procesandoCount > 0 ? ` · ${procesandoCount} procesando` : ''}`}
          </p>
        </div>
        <button type="button" className="btn-ghost" onClick={() => void reload()} disabled={loading} title="Actualizar pendientes">
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {error && <p className="px-1 pb-2 text-sm text-rose-600">{error}</p>}

      <div className="space-y-2">
        {rows.map((row) => {
          const state = busy[row.id];
          const tel = (row.whatsapp || '').replace(/[^\d+]/g, '');
          const enCola = row.estado === 'pendiente';
          const enProceso = row.estado === 'procesando';
          const enError = row.estado === 'error';
          const bloqueado = !!state || enProceso;
          return (
            <div key={row.id} className="lead agent-row" style={{ opacity: bloqueado ? 0.7 : 1 }}>
              <div className="meta agent-row-meta">
                <b>{row.nombre || row.email || 'Sin nombre'}</b>
                <span className="agent-sub">
                  {row.whatsapp || 'Sin celular'} · Fuente: {row.fuente || 'registro'}
                </span>
                {enCola && (
                  <span className="text-xs text-amber-600 inline-flex items-center gap-1 mt-1">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    En cola
                  </span>
                )}
                {enProceso && (
                  <span className="text-xs text-sky-600 inline-flex items-center gap-1 mt-1">
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    Procesando…
                  </span>
                )}
                {enError && (
                  <span className="text-xs text-rose-600 inline-flex items-start gap-1 mt-1">
                    <AlertCircle className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
                    Error: {row.error || 'no se pudo activar la cuenta'} · intento {row.intentos}/5
                  </span>
                )}
                {queued[row.id] && !enProceso && (
                  <span className="text-xs text-green-600 mt-1">Reencolado</span>
                )}
              </div>
              <div className="agent-actions">
                {enError && (
                  <button
                    type="button"
                    className="rounded-md bg-green-50 text-green-600 px-3 py-1 text-sm font-medium border border-green-200 hover:bg-green-100 transition-colors"
                    onClick={() => void aprobar(row)}
                    disabled={bloqueado}
                    title="Reintentar activación: crear Minute y agregar al roster"
                    aria-label={`Reintentar activación de ${row.nombre || row.email || 'candidato'}`}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <a
                  href={tel ? `tel:${tel}` : undefined}
                  className={`rounded-md bg-slate-50 text-slate-600 px-3 py-1 text-sm font-medium border border-slate-200 transition-colors ${tel ? 'hover:bg-slate-100' : 'opacity-40 pointer-events-none'}`}
                  title={row.whatsapp ? `Llamar a ${row.whatsapp}` : 'Sin celular'}
                  aria-label={`Llamar a ${row.nombre || 'candidato'}`}
                >
                  <Phone className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  className="rounded-md bg-red-50 text-red-600 px-3 py-1 text-sm font-medium border border-red-200 hover:bg-red-100 transition-colors"
                  onClick={() => void eliminar(row)}
                  disabled={bloqueado}
                  title="Eliminar registro"
                  aria-label={`Eliminar a ${row.nombre || row.email || 'candidato'}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function GlobalSection({ user }: { user: { id: string; email: string; user_metadata?: any } }) {
  const { team, loading, error, reload } = useEquipoGlobal();
  const {
    data: asesoresAsignadosVivos,
  } = useAsesoresComercialesAsignados(user.id);
  const totalHorasAsesores = useMemo(
    () => (asesoresAsignadosVivos || []).reduce((acc, a) => acc + Number(a.horas_mes ?? a.total_horas ?? 0), 0),
    [asesoresAsignadosVivos]
  );
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [copiedPaymentLink, setCopiedPaymentLink] = useState<string | null>(null);
  const [justifyTarget, setJustifyTarget] = useState<EquipoMemberGlobal | null>(null);
  const [justifyText, setJustifyText] = useState('');
  const [justifying, setJustifying] = useState(false);
  const { data: pagos } = usePagos();
  const pagosMap = useMemo(
    () => construirPagosMap(team.map((m) => m.nombre), pagos.filas),
    [team, pagos.filas]
  );
  // Actividad de Minute (últimos 15 días): alimenta los estados derivados
  // (≥1 min/7d → activo; 0 min/15d → inactivo) y la sección de agentes
  // inactivos. Ver lib/actividad.ts.
  const nombresActividad = useMemo(() => team.map((m) => m.nombre), [team]);
  const { actividad } = useActividadMinute(nombresActividad);

  // Estado visible de un miembro: la regla de actividad encima del estado
  // guardado. Se materializa en `teamVisible` para que filtros, facetas, KPIs,
  // chips y el buscador muestren SIEMPRE el mismo estado.
  const estadoVis = useCallback(
    (m: EquipoMemberGlobal): EstadoAgente | null =>
      (estadoVisible(actividad.get(normalizarNombre(m.nombre)), m.estado) as EstadoAgente | null) ?? null,
    [actividad],
  );
  const teamVisible = useMemo(
    () => team.map((m) => (m.inactivados ? m : { ...m, estado: estadoVis(m) })),
    [team, estadoVis],
  );

  // Sección exclusiva de supervisores: agentes cuyo estado visible es
  // "inactivo" (0 minutos en 15 días según Minute, o estado guardado).
  const agentesInactivos = useMemo(
    () => teamVisible.filter((m) => !m.inactivados && estadoKeyDe(m) === 'inactivo'),
    [teamVisible],
  );

  // "Último login" para la fila de inactivos (null → sin registro).
  const ultimoLoginDe = useCallback(
    (m: EquipoMemberGlobal): string | null =>
      actividad.get(normalizarNombre(m.nombre))?.ultimoLogin ?? null,
    [actividad],
  );

  // Grupos collapsed (accordion) so the list stays manageable on mobile.
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  // Miembro al que le estamos cambiando el estado desde el chip clickeable.
  // Si está definido, se muestra un prompt con las 4 opciones.
  const [estadoPromptTarget, setEstadoPromptTarget] = useState<EquipoMemberGlobal | null>(null);

  // Auto-activación por horas de podio (últimos 3 días / últimos 7 días)
  const [autoActivando, setAutoActivando] = useState(false);
  const [autoDialogOpen, setAutoDialogOpen] = useState(false);
  const [autoCambios, setAutoCambios] = useState<ActivacionMiembro[]>([]);
  // useMemo evita que useActivacionAuto reciba un array nuevo en cada render y
  // dispare get_podio_daily en bucle.
  const miembrosActivacion = useMemo(
    () => team
      .filter((m) => !m.inactivados)
      .map((m) => ({ nombre: m.nombre, horasAprobadas: m.horas_aprobadas, estado: m.estado })),
    [team]
  );
  const { loading: autoLoading, reload: autoReload } = useActivacionAuto(miembrosActivacion);

  const autoActualizarEquipo = async () => {
    setAutoActivando(true);
    try {
      const cambios = await autoReload();
      const resumen = resumenActivacion(cambios);
      if (resumen.cambios.length === 0) {
        alert('No hay cambios pendientes: todo el equipo ya está al día.');
        return;
      }
      setAutoCambios(resumen.cambios);
      setAutoDialogOpen(true);
    } finally {
      setAutoActivando(false);
    }
  };

  const aplicarAutoActivacion = async () => {
    setSaving((prev) => ({ ...prev, ['auto-activacion']: true }));
    try {
      const promises: Promise<any>[] = [];
      for (const cambio of autoCambios) {
        if (cambio.estadoSugerido === 'activo') {
          promises.push(
            Promise.resolve(supabase.rpc('rpc_toggle_headmount', { p_nombre: cambio.nombre, p_tiene_headmount: true }))
              .then(() => supabase.rpc('rpc_set_agente_estado', { p_nombre: cambio.nombre, p_estado: 'activo' }))
              .then(() => undefined)
              .catch((e) => console.error('Error auto-activando', cambio.nombre, e))
          );
        } else if (cambio.estadoSugerido === 'inactivo') {
          promises.push(
            Promise.resolve(supabase.rpc('rpc_set_agente_estado', { p_nombre: cambio.nombre, p_estado: 'inactivo' }))
              .catch((e) => console.error('Error auto-desactivando', cambio.nombre, e))
          );
        }
      }
      await Promise.all(promises);
      setAutoDialogOpen(false);
      setAutoCambios([]);
      await reload();
    } finally {
      setSaving((prev) => {
        const next = { ...prev };
        delete next['auto-activacion'];
        return next;
      });
    }
  };

  // ── Estado de los filtros ───────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [supervisorFilter, setSupervisorFilter] = useState<string>(SUP_TODOS);
  const [estadoFilter, setEstadoFilter] = useState<FiltroEstado>('todos');
  const [headmountFilter, setHeadmountFilter] = useState<FiltroBinario>('todos');
  const [tipoFilter, setTipoFilter] = useState<FiltroTipo>('todos');
  const [aprobFilter, setAprobFilter] = useState<FiltroAprob>('todos');
  const [horasFilter, setHorasFilter] = useState<FiltroHoras>('todos');
  const [orden, setOrden] = useState<OrdenGlobal>('estado');
  const [panelOpen, setPanelOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const isNoSupervisor = (m: EquipoMemberGlobal): boolean => {
    if (!m.supervisor) return true;
    return m.supervisor.trim() === '';
  };

  const supervisorKeyOf = (m: EquipoMemberGlobal): string =>
    isNoSupervisor(m) ? SUP_SIN : (m.supervisor || '').trim();

  const horasOf = (m: EquipoMemberGlobal): number =>
    parseFloat(m.horas_aprobadas || '0') || 0;

  // Filtro compuesto. `skip` permite contar las facetas de una dimensión
  // ignorando esa misma dimensión (los badges muestran cuántos habría).
  const passesAll = (
    m: EquipoMemberGlobal,
    skip: Partial<Record<'estado' | 'headmount' | 'tipo' | 'aprob' | 'horas' | 'query', boolean>> = {},
  ): boolean => {
    if (!skip.estado && estadoFilter !== 'todos' && estadoKeyDe(m) !== estadoFilter) return false;
    if (!skip.headmount && headmountFilter === 'si' && !m.tiene_headmount) return false;
    if (!skip.headmount && headmountFilter === 'no' && m.tiene_headmount) return false;
    if (!skip.tipo && tipoFilter === 'agente' && isAsesorComercialEmpresa(m)) return false;
    if (!skip.tipo && tipoFilter === 'asesor' && !isAsesorComercialEmpresa(m)) return false;
    if (!skip.aprob && aprobFilter === 'aprobado' && isBlockingFlag(m.flag)) return false;
    if (!skip.aprob && aprobFilter === 'pendiente' && !isBlockingFlag(m.flag)) return false;
    const h = horasOf(m);
    if (!skip.horas && horasFilter === 'cero' && h !== 0) return false;
    if (!skip.horas && horasFilter === 'sub100' && !(h > 0 && h < 100)) return false;
    if (!skip.horas && horasFilter === 'sobre100' && h < 100) return false;
    if (!skip.query) {
      const q = search.trim();
      if (q) {
        // El nombre se cruza con `coincideNombre`: acepta el registral y el
        // visible, asi que buscar "Elionira" encuentra a la persona aunque en
        // la base su nombre sea el otro.
        if (coincideNombre(q, m.nombre)) return true;
        const hay = [m.supervisor, m.flag, m.justificacion, m.comentario_reingreso, m.motivo_inactivacion, m.fuente, m.inactivados ? 'desactivados' : estadoLabel(m.estado)]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
    }
    return true;
  };

  // Atajo de teclado "/" para saltar al buscador.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
      if (e.key === '/' && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape' && el === searchRef.current) {
        setSearch('');
        searchRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const resetFilters = useCallback(() => {
    setSearch('');
    setSupervisorFilter(SUP_TODOS);
    setEstadoFilter('todos');
    setHeadmountFilter('todos');
    setTipoFilter('todos');
    setAprobFilter('todos');
    setHorasFilter('todos');
  }, []);

  // ── Derivados: filtrado, facetas, grupos y KPIs ─────────────────────

  // Orden por defecto: Activos → Aceptados → En proceso / Debe entregar → Inactivos.
  const estadoRank = (estado: string | null): number => {
    if (estado === 'activo') return 0;
    if (estado == null) return 1; // aceptado
    if (estado === 'en proceso') return 2;
    if (estado === 'debe entregar headmount') return 2;
    if (estado === 'inactivo') return 3;
    return 4;
  };

  const sortMembers = (members: EquipoMemberGlobal[]): EquipoMemberGlobal[] => {
    const out = [...members];
    if (orden === 'nombre_az') return out.sort((a, b) => a.nombre.localeCompare(b.nombre));
    if (orden === 'nombre_za') return out.sort((a, b) => b.nombre.localeCompare(a.nombre));
    if (orden === 'horas_desc') return out.sort((a, b) => horasOf(b) - horasOf(a) || a.nombre.localeCompare(b.nombre));
    if (orden === 'horas_asc') return out.sort((a, b) => horasOf(a) - horasOf(b) || a.nombre.localeCompare(b.nombre));
    return out.sort((a, b) => {
      const ra = a.inactivados ? 4 : estadoRank(a.estado);
      const rb = b.inactivados ? 4 : estadoRank(b.estado);
      if (ra !== rb) return ra - rb;
      const hb = horasOf(b);
      const ha = horasOf(a);
      if (hb !== ha) return hb - ha;
      return a.nombre.localeCompare(b.nombre);
    });
  };

  // Todos los supervisores presentes en el equipo, con su conteo real.
  const supervisorOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of team) {
      const k = supervisorKeyOf(m);
      if (!counts.has(k)) counts.set(k, 0);
      if (!m.inactivados) counts.set(k, (counts.get(k) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([key, count]) => ({ key, count, label: key === SUP_SIN ? 'Sin supervisor' : nombreVisible(key) }))
      .sort((a, b) => {
        if (a.key === SUP_SIN) return 1;
        if (b.key === SUP_SIN) return -1;
        return b.count - a.count || a.label.localeCompare(b.label);
      });
  }, [team]);

  const filteredMembers = useMemo(
    () =>
      teamVisible
        .filter((m) => supervisorFilter === SUP_TODOS || supervisorKeyOf(m) === supervisorFilter)
        .filter((m) => passesAll(m)),
    [teamVisible, supervisorFilter, search, estadoFilter, headmountFilter, tipoFilter, aprobFilter, horasFilter],
  );

  // Facetas: cuántos elementos habría con cada valor, ignorando esa dimensión.
  const facets = useMemo(() => {
    const estado: Record<string, number> = { todos: 0, activo: 0, aceptado: 0, en_proceso: 0, debe_entregar: 0, inactivo: 0, desactivados: 0, otro: 0 };
    const headmount: Record<string, number> = { todos: 0, si: 0, no: 0 };
    const tipo: Record<string, number> = { todos: 0, agente: 0, asesor: 0 };
    const aprob: Record<string, number> = { todos: 0, aprobado: 0, pendiente: 0 };
    const horas: Record<string, number> = { todos: 0, cero: 0, sub100: 0, sobre100: 0 };
    let total = 0;
    for (const m of teamVisible) {
      if (supervisorFilter !== SUP_TODOS && supervisorKeyOf(m) !== supervisorFilter) continue;
      if (passesAll(m, { estado: true })) {
        const k = estadoKeyDe(m);
        estado.todos++;
        estado[k] = (estado[k] || 0) + 1;
      }
      if (passesAll(m, { headmount: true })) { headmount.todos++; headmount[m.tiene_headmount ? 'si' : 'no']++; }
      if (passesAll(m, { tipo: true })) { tipo.todos++; tipo[isAsesorComercialEmpresa(m) ? 'asesor' : 'agente']++; }
      if (passesAll(m, { aprob: true })) { aprob.todos++; aprob[isBlockingFlag(m.flag) ? 'pendiente' : 'aprobado']++; }
      if (passesAll(m, { horas: true })) {
        const h = horasOf(m);
        const k = h === 0 ? 'cero' : h < 100 ? 'sub100' : 'sobre100';
        horas.todos++;
        horas[k]++;
      }
      if (passesAll(m)) total++;
    }
    return { estado, headmount, tipo, aprob, horas, total };
  }, [teamVisible, supervisorFilter, search, estadoFilter, headmountFilter, tipoFilter, aprobFilter, horasFilter]);

  // Grupos por supervisor (el grupo "Sin supervisor" siempre al final).
  const sortedGroups = useMemo(() => {
    const groups = new Map<string, EquipoMemberGlobal[]>();
    for (const m of filteredMembers) {
      const key = supervisorKeyOf(m);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(m);
    }
    const countActivosHeadmount = (members: EquipoMemberGlobal[]): number =>
      members.filter((m) => !m.inactivados && m.tiene_headmount && m.estado === 'activo' && !isAsesorComercialEmpresa(m)).length;
    return Array.from(groups.entries())
      .map(([key, members]) => ({
        key,
        name: key === SUP_SIN ? 'Sin supervisor asignado' : key,
        members: sortMembers(members),
        activos: countActivosHeadmount(members),
      }))
      .sort((a, b) => {
        if (a.key === SUP_SIN) return 1;
        if (b.key === SUP_SIN) return -1;
        if (b.activos !== a.activos) return b.activos - a.activos;
        return b.members.length - a.members.length || a.name.localeCompare(b.name);
      });
  }, [filteredMembers, orden]);

  // KPIs: cuentan sobre el equipo completo, no sobre el resultado filtrado,
  // para que sirvan como preajustes de filtro (y como resumen del equipo).
  const activosCount = useMemo(
    () => teamVisible.filter((m) => !m.inactivados && m.tiene_headmount && isActivo(m.estado) && !isAsesorComercialEmpresa(m)).length,
    [teamVisible],
  );
  const debeEntregarCount = useMemo(
    () => teamVisible.filter((m) => !m.inactivados && m.estado === 'debe entregar headmount').length,
    [teamVisible],
  );
  const enProcesoCount = useMemo(
    () => teamVisible.filter((m) => !m.inactivados && m.estado === 'en proceso').length,
    [teamVisible],
  );
  const sinSupervisorCount = useMemo(() => team.filter((m) => !m.inactivados && isNoSupervisor(m)).length, [team]);
  const desactivadosCount = useMemo(() => team.filter((m) => m.inactivados).length, [team]);
  const activeTeamCount = team.length - desactivadosCount;

  // Las tarjetas de KPI son atajos: escriben los filtros correspondientes.
  const activePreset: PresetGlobal =
    estadoFilter === 'desactivados' ? 'desactivados'
      : estadoFilter === 'activo' && headmountFilter === 'si' && tipoFilter === 'agente' ? 'activos'
        : estadoFilter === 'activo' && headmountFilter === 'si' && tipoFilter === 'asesor' ? 'asesores'
          : estadoFilter === 'debe_entregar' && headmountFilter === 'todos' && tipoFilter === 'todos' ? 'entregar'
            : estadoFilter === 'en_proceso' && headmountFilter === 'todos' && tipoFilter === 'todos' ? 'enProceso'
              : 'ninguno';

  const applyPreset = (p: PresetGlobal) => {
    if (activePreset === p) { resetFilters(); return; }
    setAprobFilter('todos');
    setHorasFilter('todos');
    setSupervisorFilter(SUP_TODOS);
    switch (p) {
      case 'activos':
        setEstadoFilter('activo'); setHeadmountFilter('si'); setTipoFilter('agente'); break;
      case 'asesores':
        setEstadoFilter('activo'); setHeadmountFilter('si'); setTipoFilter('asesor'); break;
      case 'entregar':
        setEstadoFilter('debe_entregar'); setHeadmountFilter('todos'); setTipoFilter('todos'); break;
      case 'enProceso':
        setEstadoFilter('en_proceso'); setHeadmountFilter('todos'); setTipoFilter('todos'); break;
      case 'desactivados':
        setEstadoFilter('desactivados'); setHeadmountFilter('todos'); setTipoFilter('todos'); break;
      default:
        resetFilters();
    }
  };

  // Tokens de filtros activos, para el resumen "Filtrando por…".
  const activeTokens: { key: string; label: string; onClear: () => void }[] = [];
  if (search.trim()) activeTokens.push({ key: 'q', label: `“${search.trim()}”`, onClear: () => setSearch('') });
  if (supervisorFilter !== SUP_TODOS) {
    activeTokens.push({
      key: 'sup',
      label: supervisorFilter === SUP_SIN ? 'Sin supervisor' : supervisorFilter,
      onClear: () => setSupervisorFilter(SUP_TODOS),
    });
  }
  if (estadoFilter !== 'todos') {
    activeTokens.push({
      key: 'est',
      label: ESTADO_FILTERS.find((f) => f.value === estadoFilter)?.label || estadoFilter,
      onClear: () => setEstadoFilter('todos'),
    });
  }
  if (headmountFilter !== 'todos') {
    activeTokens.push({
      key: 'hm',
      label: headmountFilter === 'si' ? 'Con headmount' : 'Sin headmount',
      onClear: () => setHeadmountFilter('todos'),
    });
  }
  if (tipoFilter !== 'todos') {
    activeTokens.push({
      key: 'tipo',
      label: TIPO_FILTERS.find((f) => f.value === tipoFilter)?.label || tipoFilter,
      onClear: () => setTipoFilter('todos'),
    });
  }
  if (aprobFilter !== 'todos') {
    activeTokens.push({
      key: 'apr',
      label: APROB_FILTERS.find((f) => f.value === aprobFilter)?.label || aprobFilter,
      onClear: () => setAprobFilter('todos'),
    });
  }
  if (horasFilter !== 'todos') {
    activeTokens.push({
      key: 'hor',
      label: HORAS_FILTERS.find((f) => f.value === horasFilter)?.label || horasFilter,
      onClear: () => setHorasFilter('todos'),
    });
  }
  const activeCount = activeTokens.length;

  const toggleHeadmount = async (m: EquipoMemberGlobal) => {
    setSaving((prev) => ({ ...prev, [m.nombre]: true }));
    try {
      // Al pasar de No → Sí se asume que el agente ya está activo y se
      // limpia cualquier estado distinto de NULL.
      const goingOn = !m.tiene_headmount;

      // Se usa un RPC SECURITY DEFINER en lugar de UPDATE directo: la política
      // RLS supervisor_update_own_team solo permite editar filas donde
      // suppervisot_id = auth.uid(), pero en Global podemos editar miembros
      // de cualquier supervisor.
      const { error: updateError } = await supabase.rpc('rpc_toggle_headmount', {
        p_nombre: m.nombre,
        p_tiene_headmount: goingOn,
      });
      if (updateError) throw updateError;
      await reload();
    } catch (e: any) {
      console.error('Error toggling headmount:', e);
      alert(e.message || 'Error al actualizar headmount');
    } finally {
      setSaving((prev) => {
        const next = { ...prev };
        delete next[m.nombre];
        return next;
      });
    }
  };

  const handleInactivar = async (m: EquipoMemberGlobal) => {
    if (!confirm(`¿Estás seguro de marcar a ${m.nombre} como descalificado?`)) {
      return;
    }
    setSaving((prev) => ({ ...prev, [m.nombre]: true }));
    try {
      const { error } = await supabase.rpc('rpc_inactivar_agente', {
        p_nombre: m.nombre,
        p_whatsapp: m.whatsapp,
      });
      if (error) {
        console.error('[inactivar] no se pudo marcar como descalificado:', error);
        setSaving((prev) => ({ ...prev, [m.nombre]: false }));
        alert('No se pudo marcar al agente como descalificado. Revisa tu conexión e intentá de nuevo.');
      } else {
        alert('Agente marcado como descalificado correctamente.');
        setSaving((prev) => ({ ...prev, [m.nombre]: false }));
        // Refresh the team list
        reload();
      }
    } catch (err) {
      console.error('[inactivar] error:', err);
      setSaving((prev) => ({ ...prev, [m.nombre]: false }));
      alert('Error inesperado. Revisa tu conexión e intentá de nuevo.');
    }
  };
  const openJustify = (m: EquipoMemberGlobal) => {
    setJustifyTarget(m);
    setJustifyText(m.justificacion || '');
  };

  const closeJustify = () => {
    if (justifying) return;
    setJustifyTarget(null);
    setJustifyText('');
  };

  const submitJustify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!justifyTarget || !justifyText.trim()) return;
    setJustifying(true);
    try {
      // RPC SECURITY DEFINER: Global puede justificar miembros de cualquier
      // supervisor, no solo del propio.
      const { error: updateError } = await supabase.rpc('rpc_set_agente_justificacion', {
        p_nombre: justifyTarget.nombre,
        p_justificacion: justifyText.trim(),
      });
      if (updateError) throw updateError;
      await reload();
      setJustifyTarget(null);
      setJustifyText('');
    } catch (e: any) {
      console.error('Error saving justificacion:', e);
      alert(e.message || 'Error al guardar el comentario');
    } finally {
      setJustifying(false);
    }
  };

  // Cambia el estado de un agente. Pasamos null para volver a "activo".
  const setEstado = async (m: EquipoMemberGlobal, estado: EstadoAgente | null) => {
    setSaving((prev) => ({ ...prev, [m.nombre]: true }));
    try {
      // RPC SECURITY DEFINER: Global puede editar el estado de miembros de
      // cualquier supervisor.
      const { error: updateError } = await supabase.rpc('rpc_set_agente_estado', {
        p_nombre: m.nombre,
        p_estado: estado,
      });
      if (updateError) throw updateError;
      await reload();
    } catch (e: any) {
      console.error('Error updating estado:', e);
      alert(e.message || 'Error al actualizar el estado del agente');
    } finally {
      setSaving((prev) => {
        const next = { ...prev };
        delete next[m.nombre];
        return next;
      });
    }
  };

  const closeEstadoPrompt = () => {
    if (saving[estadoPromptTarget?.nombre ?? '']) return;
    setEstadoPromptTarget(null);
  };

  const copyPaymentLink = useCallback((link: string, nombre: string) => {
    navigator.clipboard.writeText(link).then(() => {
      setCopiedPaymentLink(nombre);
      setTimeout(() => setCopiedPaymentLink(null), 2000);
      alert('Enlace de pago copiado al portapapeles');
    }).catch(() => {
      alert('No se pudo copiar el enlace');
    });
  }, []);

  const renderAgentRow = (m: EquipoMemberGlobal) => {
    const horasNum = parseHoras(m.horas_aprobadas);
    const esTier2 = !!m.es_tier2 || !!tier2EquipoId(m);
    const showAlert = !esTier2 && !m.inactivados && horasNum === 0 && !m.tiene_headmount && isActivo(m.estado);
    const pago = pagosMap.get(normalizarNombre(m.nombre));
    const isSaving = !!saving[m.nombre];
    const hasJustificacion = !!m.justificacion && m.justificacion.trim().length > 0;
    const initials = inicialesNombre(m.nombre);

    // Estado: derivamos la clave de filtro, la clase del chip y el label.
    const key = estadoKeyDe(m);
    const estadoClass = ESTADO_CHIP_CLASS[key] || ESTADO_CHIP_CLASS.otro;
    const estadoLabelText = m.inactivados ? 'Desactivados' : key === 'aceptado' ? 'Aceptado' : estadoLabel(m.estado);

    // Al hacer click en el chip de estado, abre un prompt con las 4 opciones
    // (activo, en proceso, debe entregar headmount, inactivo).
    const openEstadoPrompt = () => {
      if (isSaving || m.inactivados) return;
      setEstadoPromptTarget(m);
    };

    return (
      <div key={m.nombre} className="lead agent-row">
        <div className={`av2 ${ESTADO_AVATONE[key] || 'a'}`}>{initials || '??'}</div>
        <div className="meta agent-row-meta">
          <a href={podioUrl(m.nombre)} target="_blank" rel="noopener noreferrer" className="agent-name" title={nombreVisible(m.nombre)}>
            <b>{nombreVisible(m.nombre)}</b>
          </a>
          <span className="agent-sub">
            {m.horas_aprobadas
              ? `${formatHours(m.horas_aprobadas)} h aprobadas`
              : 'Sin horas aprobadas'}
            {m.flag ? ` · ${m.flag}` : ''}
          </span>
          {hasJustificacion && (
            <span className="agent-note">
              <MessageSquare className="agent-note-ic" aria-hidden="true" />
              <span>
                <strong>Comentario:</strong> {m.justificacion}
                <span className="agent-note-time">
                  · {getTimeAgo(m.justificacion_at)}
                </span>
              </span>
            </span>
          )}
          {m.comentario_reingreso && (
            <span className="agent-note">
              <MessageSquare className="agent-note-ic" aria-hidden="true" />
              <span><strong>Reingreso:</strong> {m.comentario_reingreso}</span>
            </span>
          )}
          {(m.estado_devolucion_headmount || m.guia_devolucion_headmount || m.reingreso_recomendado || m.motivo_inactivacion) && (
            <div className="flex flex-wrap gap-1.5 mt-1">
              {m.estado_devolucion_headmount && !m.inactivados && (
                <span className={`chip ${m.estado_devolucion_headmount === 'debe devolver headmount' ? 'amber' : 'slate'}`}>
                  {m.estado_devolucion_headmount.charAt(0).toUpperCase() + m.estado_devolucion_headmount.slice(1)}
                </span>
              )}
              {m.motivo_inactivacion && (
                <span className={`chip ${m.motivo_inactivacion === 'debe_headmount' ? 'amber' : m.motivo_inactivacion === 'headmount_devuelto' || m.motivo_inactivacion === 'reingreso_recomendado' ? 'green' : 'slate'}`}>
                  {MOTIVO_INACTIVACION_LABEL[m.motivo_inactivacion] ?? m.motivo_inactivacion}
                </span>
              )}
              {m.guia_devolucion_headmount && (
                <span className="chip slate">Guía: {m.guia_devolucion_headmount}</span>
              )}
              {m.reingreso_recomendado && m.motivo_inactivacion !== 'reingreso_recomendado' && (
                <span className="chip green">Reingreso recomendado</span>
              )}
            </div>
          )}
        </div>
        <div className="agent-actions">
          {esTier2 ? (
            <span className={estadoClass}>{estadoLabelText}</span>
          ) : (
            <button
              type="button"
              className={`${estadoClass} estado-chip-clickable`}
              onClick={openEstadoPrompt}
              disabled={isSaving || m.inactivados}
              title={m.inactivados ? 'Miembro desactivado' : 'Click para cambiar el estado'}
              aria-label={m.inactivados ? 'Estado: Desactivados' : `Estado: ${estadoLabelText}. Click para cambiar.`}
            >
              {estadoLabelText}
            </button>
          )}
          <span
            className={`chip ${isBlockingFlag(m.flag) ? 'amber' : 'green'}`}
            title={isBlockingFlag(m.flag) ? `Pendiente: ${m.flag}` : 'Sin pendientes'}
          >
            {isBlockingFlag(m.flag) ? 'Pendiente' : 'Aprobado'}
          </span>
          {showAlert && (
            <span
              className="chip amber"
              title="0 horas aprobadas y sin headmount"
              style={{ fontSize: 11 }}
            >
              ⚠ 0 h
            </span>
          )}
          {esTier2 ? (
            <>
              {m.tiene_headmount && (
                <span className="chip green" title="Headmount propio o contrato de comodato firmado">
                  Con headmount
                </span>
              )}
              {pago?.falta && pago.link && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    copyPaymentLink(pago.link!, m.nombre);
                  }}
                  className="chip amber no-underline"
                  title={`Copiar enlace de pago de ${nombreVisible(m.nombre)} para compartirlo con tu equipo`}
                  aria-label={`Copiar enlace de método de pago de ${nombreVisible(m.nombre)}`}
                >
                  Faltan datos de pago
                  {copiedPaymentLink === m.nombre ? (
                    <span className="w-3 h-3 text-[10px]">✓</span>
                  ) : (
                    <ExternalLink className="w-3 h-3" />
                  )}
                </button>
              )}
              {pago?.falta && !pago.link && (
                <span className="chip amber" title="Sin registro en el portal de pagos: el enlace se crea cuando se da de alta">
                  Faltan datos de pago
                </span>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                className={`toggle ${m.tiene_headmount ? 'on' : 'off'}`}
                onClick={() => toggleHeadmount(m)}
                disabled={isSaving || m.inactivados}
                title={m.tiene_headmount ? 'Tiene headmount' : 'No tiene headmount'}
              >
              </button>
              {!m.inactivados && (
                <button
                  type="button"
                  className="ml-2 rounded-md bg-red-50 text-red-600 px-3 py-1 text-sm font-medium border-red-200 hover:bg-red-100 transition-colors"
                  onClick={() => handleInactivar(m)}
                  title="Marcar como descalificado"
                >
                  <Ban className="mr-1 h-4 w-4" />inactivar
                </button>
              )}
              <button
                type="button"
                className="btn-ghost"
                onClick={() => openJustify(m)}
                style={{ fontSize: 12, padding: '4px 10px' }}
              >
                {hasJustificacion ? 'Editar comentario' : 'Agregar comentario'}
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="page-head">
          <div>
            <p className="overline">Global · {new Date().toLocaleDateString('es', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            <h2>Tracker de equipo</h2>
            <p className="text-slate-500">Cargando todos los agentes…</p>
          </div>
        </div>
        {[1, 2, 3].map((i) => (
          <div key={i} className="panel glass animate-pulse">
            <div className="space-y-3 p-2">
              <div className="h-4 bg-slate-200 rounded w-1/3" />
              <div className="h-3 bg-slate-200 rounded w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto animate-fade-in space-y-4 md:space-y-5">
      <div className="page-head">
        <div>
          <p className="overline">Global · {new Date().toLocaleDateString('es', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h2>Tracker de equipo</h2>
          <p style={{ color: 'var(--text-2)' }}>
            {activeTeamCount} agentes activos · {desactivadosCount} desactivados · {supervisorOptions.filter((s) => s.key !== SUP_SIN).length} supervisores
            {sinSupervisorCount > 0 && ` · ${sinSupervisorCount} sin supervisor`}
          </p>
        </div>
        {desactivadosCount > 0 && (
          <button
            type="button"
            className="chip slate no-underline"
            onClick={() => applyPreset('desactivados')}
            aria-pressed={activePreset === 'desactivados'}
          >
            Ver {desactivadosCount} desactivados
          </button>
        )}
        <button
          type="button"
          className="btn-ghost hidden md:inline-flex"
          onClick={reload}
          disabled={loading}
        >
          <RotateCcw className="w-4 h-4" />
          Actualizar
        </button>
        <button
          type="button"
          className="btn-ghost hidden md:inline-flex"
          onClick={autoActualizarEquipo}
          disabled={autoActivando || autoLoading}
        >
          {autoActivando ? 'Activando...' : 'Auto-activar'}
        </button>
      </div>

      {/* ── Pendientes de aprobación (Tier 2) ── */}
      <PendientesAprobar />

      {/* ── Buscador + botón de filtros ── */}
      <div className="g-toolbar">
        <div className="g-search">
          <Search className="g-search-ic" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, supervisor, flag o comentario…"
            aria-label="Buscar agentes"
            enterKeyHint="search"
          />
          {search ? (
            <button
              type="button"
              className="g-search-clear"
              onClick={() => { setSearch(''); searchRef.current?.focus(); }}
              aria-label="Limpiar búsqueda"
            >
              <X aria-hidden="true" />
            </button>
          ) : (
            <kbd className="g-kbd" aria-hidden="true">/</kbd>
          )}
        </div>
        <button
          type="button"
          className={`g-filters-btn ${panelOpen || activeCount ? 'on' : ''}`}
          onClick={() => setPanelOpen((v) => !v)}
          aria-expanded={panelOpen}
          aria-controls="g-filter-panel"
        >
          <SlidersHorizontal aria-hidden="true" />
          <span>Filtros</span>
          {activeCount > 0 && <span className="g-filters-count">{activeCount}</span>}
        </button>
      </div>

      {/* ── Supervisores (clickeable, arriba) ── */}
      <section className="g-sup-block" aria-label="Filtrar por supervisor">
        <div className="g-sup-head">
          <span className="overline">Supervisores</span>
          <span className="g-sup-hint">{facets.total} de {team.length} agentes</span>
        </div>
        <div className="g-sup-rail" role="group" aria-label="Seleccionar supervisor">
          <button
            type="button"
            className={`g-sup ${supervisorFilter === SUP_TODOS ? 'on' : ''}`}
            onClick={() => setSupervisorFilter(SUP_TODOS)}
            aria-pressed={supervisorFilter === SUP_TODOS}
          >
            <span className="g-sup-av g-sup-av-all"><Users aria-hidden="true" /></span>
            <span className="g-sup-txt"><b>Todos</b><em>{activeTeamCount}</em></span>
          </button>
          {supervisorOptions.map((s) => {
            const init = s.key === SUP_SIN ? '—' : s.label.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
            return (
              <button
                key={s.key}
                type="button"
                className={`g-sup ${supervisorFilter === s.key ? 'on' : ''} ${s.key === SUP_SIN ? 'is-sin' : ''}`}
                onClick={() => setSupervisorFilter(s.key)}
                aria-pressed={supervisorFilter === s.key}
                title={`${s.label} · ${s.count} agentes`}
              >
                <span className={`g-sup-av av2 ${s.key === SUP_SIN ? 'd' : toneFor(s.key)}`}>{init}</span>
                <span className="g-sup-txt"><b>{s.label}</b><em>{s.count}</em></span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="tracker-stats">
        <button
          type="button"
          className={`tracker-stat tracker-stat-clickable ${activePreset === 'activos' ? 'on' : ''}`}
          onClick={() => applyPreset('activos')}
          aria-pressed={activePreset === 'activos'}
        >
          <div className="tracker-stat-num">{activosCount}</div>
          <div className="tracker-stat-lbl">Agentes activos</div>
          <div className="tracker-stat-sub">tienen headmount</div>
        </button>
        <button
          type="button"
          className={`tracker-stat tracker-stat-clickable ${activePreset === 'asesores' ? 'on' : ''}`}
          onClick={() => applyPreset('asesores')}
          aria-pressed={activePreset === 'asesores'}
        >
          <div className="tracker-stat-num">{totalHorasAsesores}</div>
          <div className="tracker-stat-lbl">Asesores Comerciales</div>
          <div className="tracker-stat-sub">horas totales</div>
        </button>
        <button
          type="button"
          className={`tracker-stat tracker-stat-clickable ${activePreset === 'entregar' ? 'on' : ''}`}
          onClick={() => applyPreset('entregar')}
          aria-pressed={activePreset === 'entregar'}
        >
          <div className="tracker-stat-num">{debeEntregarCount}</div>
          <div className="tracker-stat-lbl">Pendiente por entregar headmount</div>
          <div className="tracker-stat-sub">estado: debe entregar</div>
        </button>
        <button
          type="button"
          className={`tracker-stat tracker-stat-clickable ${activePreset === 'enProceso' ? 'on' : ''}`}
          onClick={() => applyPreset('enProceso')}
          aria-pressed={activePreset === 'enProceso'}
        >
          <div className="tracker-stat-num">{enProcesoCount}</div>
          <div className="tracker-stat-lbl">Pendiente por activar</div>
          <div className="tracker-stat-sub">estado: en proceso</div>
        </button>
      </div>

      {/* ── Panel de filtros avanzados ── */}
      {panelOpen && (
        <div className="panel glass g-filter-panel" id="g-filter-panel">
          <div className="g-filter-grid">
            <fieldset className="g-fset">
              <legend className="g-fset-lbl">Estado</legend>
              <div className="g-chips">
                {ESTADO_FILTERS.map((f) => {
                  const n = facets.estado[f.value] || 0;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      className={`g-chip g-chip-estado es-${f.value} ${estadoFilter === f.value ? 'on' : ''}`}
                      onClick={() => setEstadoFilter(f.value)}
                      aria-pressed={estadoFilter === f.value}
                      disabled={n === 0 && estadoFilter !== f.value}
                    >
                      {f.label}
                      <span className="g-chip-n">{n}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="g-fset">
              <legend className="g-fset-lbl">Headmount</legend>
              <div className="g-chips">
                {HEADMOUNT_FILTERS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    className={`g-chip ${headmountFilter === f.value ? 'on' : ''}`}
                    onClick={() => setHeadmountFilter(f.value)}
                    aria-pressed={headmountFilter === f.value}
                  >
                    {f.label}
                    <span className="g-chip-n">{facets.headmount[f.value] || 0}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="g-fset">
              <legend className="g-fset-lbl">Tipo de agente</legend>
              <div className="g-chips">
                {TIPO_FILTERS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    className={`g-chip ${tipoFilter === f.value ? 'on' : ''}`}
                    onClick={() => setTipoFilter(f.value)}
                    aria-pressed={tipoFilter === f.value}
                  >
                    {f.label}
                    <span className="g-chip-n">{facets.tipo[f.value] || 0}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="g-fset">
              <legend className="g-fset-lbl">Aprobación</legend>
              <div className="g-chips">
                {APROB_FILTERS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    className={`g-chip ${aprobFilter === f.value ? 'on' : ''}`}
                    onClick={() => setAprobFilter(f.value)}
                    aria-pressed={aprobFilter === f.value}
                  >
                    {f.label}
                    <span className="g-chip-n">{facets.aprob[f.value] || 0}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="g-fset">
              <legend className="g-fset-lbl">Horas aprobadas</legend>
              <div className="g-chips">
                {HORAS_FILTERS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    className={`g-chip ${horasFilter === f.value ? 'on' : ''}`}
                    onClick={() => setHorasFilter(f.value)}
                    aria-pressed={horasFilter === f.value}
                  >
                    {f.label}
                    <span className="g-chip-n">{facets.horas[f.value] || 0}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="g-fset">
              <label className="g-fset-lbl" htmlFor="g-orden">Ordenar por</label>
              <div className="g-select-wrap">
                <select
                  id="g-orden"
                  className="g-select"
                  value={orden}
                  onChange={(e) => setOrden(e.target.value as OrdenGlobal)}
                >
                  {ORDEN_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <ChevronDown className="g-select-ic" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Tokens de filtros activos ── */}
      {activeCount > 0 && (
        <div className="g-tokens">
          <span className="g-tokens-lbl">
            <strong>{facets.total}</strong> {facets.total === 1 ? 'agente' : 'agentes'}
          </span>
          <div className="g-tokens-list">
            {activeTokens.map((t) => (
              <span key={t.key} className="g-token">
                <span className="g-token-txt">{t.label}</span>
                <button type="button" onClick={t.onClear} aria-label={`Quitar filtro ${t.label}`}>
                  <X aria-hidden="true" />
                </button>
              </span>
            ))}
            <button type="button" className="g-clear" onClick={resetFilters}>
              <RotateCcw aria-hidden="true" />
              Limpiar todo
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="g-error">
          <AlertCircle className="g-error-ic" aria-hidden="true" />
          <p className="g-error-msg">{error}</p>
          <button type="button" onClick={() => reload()} className="g-error-btn">
            Reintentar
          </button>
        </div>
      )}

      {/* ── Solo supervisores: agentes inactivos con opción de reactivar ── */}
      {agentesInactivos.length > 0 && (
        <section className="panel glass g-inactivos" aria-label="Agentes inactivos">
          <div className="panel-head">
            <h3>Agentes inactivos</h3>
            <span className="g-inactivos-badge" aria-label={`${agentesInactivos.length} agentes inactivos`}>
              {agentesInactivos.length}
            </span>
          </div>
          <p className="g-inactivos-hint">
            Sin actividad en Minute (0 minutos en los últimos 15 días). Con
            “Reactivar” vuelven a aparecer como activos.
          </p>
          <div className="g-inactivos-list">
            {agentesInactivos.map((m) => {
              const ultimo = ultimoLoginDe(m);
              return (
                <div key={m.nombre} className="lead agent-row g-inactivo-row">
                  <div className={`av2 ${toneFor(supervisorKeyOf(m))}`}>
                    {inicialesNombre(m.nombre)}
                  </div>
                  <div className="meta agent-row-meta">
                    <b>{nombreVisible(m.nombre)}</b>
                    <span className="agent-sub">
                      {m.supervisor && m.supervisor.trim()
                        ? `${nombreVisible(m.supervisor)} · `
                        : 'Sin supervisor · '}
                      {m.horas_aprobadas
                        ? `${formatHours(m.horas_aprobadas)} h aprobadas`
                        : 'Sin horas aprobadas'}
                      {ultimo
                        ? ` · último login ${ultimo}`
                        : ' · sin login registrado en 15 días'}
                    </span>
                  </div>
                  <div className="agent-actions">
                    <button
                      type="button"
                      className="btn-ghost g-reactivar"
                      onClick={() => void setEstado(m, 'activo')}
                      disabled={!!saving[m.nombre]}
                      title="Marcar como activo"
                    >
                      {saving[m.nombre] ? 'Guardando…' : 'Reactivar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {sortedGroups.length === 0 && !error && (
        <div className="panel glass">
          {team.length === 0 ? (
            <EmptyState
              icon="🌍"
              title="Sin agentes en el tracker"
              description="Aún no hay miembros registrados en el Tier 1."
            />
          ) : (
            <EmptyState
              icon="🔍"
              title="Ningún agente coincide"
              description={`No hay resultados para los filtros aplicados de ${team.length} agentes en total.`}
              action={{ label: 'Limpiar filtros', onClick: resetFilters }}
            />
          )}
        </div>
      )}

      {sortedGroups.length > 0 && (
        <div className="space-y-3 md:space-y-4">
          {sortedGroups.map((g) => {
            const isCollapsed = !!collapsed[g.key];
            const tone = g.key === SUP_SIN ? 'd' : toneFor(g.key);
            const init = g.key === SUP_SIN ? '—' : g.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
            const activeMembers = g.members.filter((m) => !m.inactivados).length;
            const deactivatedMembers = g.members.length - activeMembers;
            return (
              <section key={g.key} className="panel glass g-group">
                <button
                  type="button"
                  className="g-group-head"
                  onClick={() => setCollapsed((prev) => ({ ...prev, [g.key]: !prev[g.key] }))}
                  aria-expanded={!isCollapsed}
                >
                  <span className={`av2 ${tone} g-group-av`}>{init}</span>
                  <span className="g-group-meta">
                    <b>{g.name}</b>
                    <span className="g-group-sub">
                      {activeMembers} miembros activos
                      {deactivatedMembers > 0 && ` · ${deactivatedMembers} desactivados`}
                      {g.activos > 0 && ` · ${g.activos} con headmount`}
                    </span>
                  </span>
                  <span className="g-group-badges">
                    {activeMembers > 0 && (
                      <span className="g-group-count" aria-label={`${activeMembers} miembros activos`}>
                        {activeMembers}
                      </span>
                    )}
                    {deactivatedMembers > 0 && (
                      <span className="g-group-count deactivated" aria-label={`${deactivatedMembers} miembros desactivados`}>
                        {deactivatedMembers}
                      </span>
                    )}
                    <ChevronDown className={`g-group-chev ${isCollapsed ? 'closed' : ''}`} aria-hidden="true" />
                  </span>
                </button>
                {!isCollapsed && (
                  <div className="g-group-body">
                    {g.members.map(renderAgentRow)}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {estadoPromptTarget && createPortal(
        <div className="confirm-overlay" onClick={closeEstadoPrompt}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Cambiar estado</h3>
            <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-3)', marginBottom: 14 }}>
              {nombreVisible(estadoPromptTarget.nombre)}
            </p>
            <div className="g-estado-opts">
              {(() => {
                const current = estadoPromptTarget.estado ?? null;
                // null     → Aceptado (gris)
                // 'activo' → Activo   (verde)
                // resto    → su label
                const opts: { value: EstadoAgente | null; label: string; key: FiltroEstado }[] = [
                  { value: null,                      label: 'Aceptado',                key: 'aceptado' },
                  { value: 'activo',                  label: 'Activo',                  key: 'activo' },
                  { value: 'en proceso',              label: 'En proceso',              key: 'en_proceso' },
                  { value: 'debe entregar headmount', label: 'Debe entregar headmount', key: 'debe_entregar' },
                  { value: 'inactivo',                label: 'Inactivo',                key: 'inactivo' },
                ];
                return opts.map((o) => {
                  const isCurrent = (o.value ?? null) === current;
                  const isSavingThis = !!saving[estadoPromptTarget.nombre];
                  return (
                    <button
                      key={o.label}
                      type="button"
                      onClick={() => {
                        if (isCurrent || isSavingThis) return;
                        const target = estadoPromptTarget;
                        setEstadoPromptTarget(null);
                        setEstado(target, o.value);
                      }}
                      disabled={isCurrent || isSavingThis}
                      className={`estado-chip estado-chip-clickable g-estado-opt es-${o.key} ${isCurrent ? 'is-current' : ''}`}
                      aria-pressed={isCurrent}
                    >
                      <span>{o.label}</span>
                      {isCurrent && <span className="g-estado-now">actual</span>}
                    </button>
                  );
                });
              })()}
            </div>
            <button
              type="button"
              onClick={closeEstadoPrompt}
              className="bottom-sheet-close"
              style={{ marginTop: 14 }}
            >
              Cancelar
            </button>
          </div>
        </div>,
        document.body
      )}

      {autoDialogOpen && createPortal(
        <div className="confirm-overlay" onClick={() => { setAutoDialogOpen(false); setAutoCambios([]); }}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Auto-activación por horas</h3>
            <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-3)', marginBottom: 14 }}>
              Se actualizarán <b>{autoCambios.length}</b> agentes según su actividad: login en Minute (≥1 min en 7 días → activo; 0 min en 15 días → inactivo) o, sin cobertura de Minute, las horas producidas en los últimos 7 días según el podio.
            </p>
            <div style={{ maxHeight: 320, overflowY: 'auto', marginBottom: 14 }}>
              {autoCambios.map(c => (
                <div key={c.nombre} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <b>{nombreVisible(c.nombre)}</b>
                  <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--text-3)' }}>
                    {c.estadoSugerido === 'activo' ? 'Activo' : 'Inactivo'}
                  </span>
                  <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--text-3)', display: 'block', marginTop: 2 }}>
                    {c.razon}
                  </span>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button
                type="button"
                onClick={() => { setAutoDialogOpen(false); setAutoCambios([]); }}
                className="bottom-sheet-close"
                style={{ background: 'var(--surface-2)', color: 'var(--text)', flex: 1 }}
                disabled={autoActivando}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={aplicarAutoActivacion}
                className="bottom-sheet-close"
                style={{ background: 'var(--accent)', flex: 1 }}
                disabled={autoActivando}
              >
                {autoActivando ? 'Guardando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {justifyTarget && createPortal(
        <div className="confirm-overlay" onClick={closeJustify}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
              {justifyTarget.justificacion?.trim() ? 'Editar comentario' : 'Agregar comentario'}
            </h3>
            <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-3)', marginBottom: 12 }}>
              {nombreVisible(justifyTarget.nombre)}
            </p>
            <form onSubmit={submitJustify}>
              <textarea
                value={justifyText}
                onChange={(e) => setJustifyText(e.target.value)}
                placeholder="Ej: en proceso de onboarding, pendiente de headmount, sin acceso a Podio…"
                rows={4}
                required
                autoFocus
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  color: 'var(--text)',
                  fontSize: 14,
                  outline: 'none',
                  resize: 'vertical',
                  fontFamily: 'inherit',
                }}
              />
              <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                <button
                  type="button"
                  onClick={closeJustify}
                  className="bottom-sheet-close"
                  style={{ background: 'var(--surface-2)', color: 'var(--text)', flex: 1 }}
                  disabled={justifying}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bottom-sheet-close"
                  style={{ background: 'var(--accent)', flex: 1 }}
                  disabled={justifying || !justifyText.trim()}
                >
                  {justifying ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function PoolSection() {
  const [leads, setLeads] = useState<FormularioAitrainerLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [claimedLeads, setClaimedLeads] = useState<FormularioAitrainerLead[]>([]);
  const [claimedLoading, setClaimedLoading] = useState(true);
  const [claimedError, setClaimedError] = useState('');
  const [disqualifiedLeads, setDisqualifiedLeads] = useState<FormularioAitrainerLead[]>([]);
  const [disqualifiedLoading, setDisqualifiedLoading] = useState(true);
  const [disqualifiedError, setDisqualifiedError] = useState('');
  const [disqualifyTargetId, setDisqualifyTargetId] = useState<string | null>(null);
  const [disqualifyStep, setDisqualifyStep] = useState<'confirm' | 'reason'>('confirm');
  const [disqualifyReason, setDisqualifyReason] = useState('');
  const [disqualifying, setDisqualifying] = useState(false);
  const { user } = useSupabaseAuth();
  // (sets normalizados de "ya aplicó" se consultan en cada fetch: ver fetchAppliedSets)
  // --- Leads que me han referido (recruits_sinaprobar vinculados a mi alias) ---
  const [pendingReferrals, setPendingReferrals] = useState<RecruitSinAprobar[]>([]);
  const [pendingReferralsLoading, setPendingReferralsLoading] = useState(true);
  const [pendingReferralsError, setPendingReferralsError] = useState('');
  const [reclutadorAlias, setReclutadorAlias] = useState<string | null>(null);
  const [aprobarRechazarId, setAprobarRechazarId] = useState<string | null>(null);

  const fetchLeads = async () => {
    try {
      const applied = await fetchAppliedSets();
      const { data: leadsData, error: leadsError } = await supabase
        .from('formulario-aitrainer')
        .select('*')
        .eq('disqualified', false)
        .is('claimed_by', null)
        // Los leads ya vinculados a un registro de apply no vuelven al Pool:
        // el trigger de vinculo pone recruit_id en la fila del quiz.
        .is('recruit_id', null)
        .order('created_at', { ascending: false })
        .limit(50);

      if (leadsError) throw leadsError;

      setLeads(filterOutRecruitedLeads((leadsData || []) as FormularioAitrainerLead[], applied));
    } catch (err: any) {
      setError(err.message || 'Error al cargar leads');
    } finally {
      setLoading(false);
    }
  };

  const fetchClaimedLeads = async () => {
    if (!user?.id) {
      setClaimedLoading(false);
      return;
    }
    try {
      const applied = await fetchAppliedSets();
      // A diferencia del Pool general, aquí el lead NO se oculta cuando
      // aplica: el supervisor lo sigue viendo con el chip "Aplicó" para
      // llevar el seguimiento desde el quiz hasta el onboarding.
      const { data: claimedData, error: claimedFetchError } = await supabase
        .from('formulario-aitrainer')
        .select('*, recruit:recruit_id(id, full_name, status)')
        .eq('claimed_by', user.id)
        .eq('disqualified', false)
        .order('claimed_at', { ascending: false })
        .limit(50);

      if (claimedFetchError) throw claimedFetchError;

      const marcados = ((claimedData || []) as FormularioAitrainerLead[]).map((lead) => ({
        ...lead,
        aplicado: leadYaAplico(lead, applied),
      }));
      setClaimedLeads(marcados);
    } catch (err: any) {
      setClaimedError(err.message || 'Error al cargar leads reclamados');
    } finally {
      setClaimedLoading(false);
    }
  };

  const fetchDisqualifiedLeads = async () => {
    try {
      const applied = await fetchAppliedSets();
      const { data: disqualifiedData, error: disqualifiedFetchError } = await supabase
        .from('formulario-aitrainer')
        .select('*')
        .eq('disqualified', true)
        .order('disqualified_at', { ascending: false })
        .limit(50);

      if (disqualifiedFetchError) throw disqualifiedFetchError;

      setDisqualifiedLeads(filterOutRecruitedLeads((disqualifiedData || []) as FormularioAitrainerLead[], applied));
    } catch (err: any) {
      setDisqualifiedError(err.message || 'Error al cargar leads descalificados');
    } finally {
      setDisqualifiedLoading(false);
    }
  };

  /**
   * Email normalizado igual que el helper SQL _byp_email_norm: minúsculas,
   * sin tags "+..." y gmail sin puntos (john.doe@ y johndoe@ son lo mismo).
   */
  const normalizarEmailClient = (raw: string | null | undefined): string => {
    let v = (raw || '').trim().toLowerCase();
    v = v.replace(/\+[^@]*@/, '@');
    const [local, dominio] = v.split('@');
    if (local && (dominio === 'gmail.com' || dominio === 'googlemail.com')) {
      v = `${local.replace(/\./g, '')}@${dominio}`;
    }
    return v;
  };

  /**
   * Personas que ya aplicaron: recruits (aplicó directo o su referido fue
   * aprobado) + recruits_sinaprobar (pendiente). Whatsapp por últimos 7
   * dígitos (formato agnóstico: "+58 412-123-4567" y "04121234567" son el
   * mismo número) y email normalizado — las llaves que quiz y apply
   * comparten siempre. El match del cliente es el respaldo del vínculo
   * recruit_id que escribe el trigger en la fila del quiz.
   */
  const fetchAppliedSets = async (): Promise<{ wa7: Set<string>; email: Set<string> }> => {
    const wa7 = new Set<string>();
    const email = new Set<string>();
    const add = (rows: { whatsapp?: string | null; email?: string | null }[] | null) => {
      for (const r of rows || []) {
        const digits = (r.whatsapp || '').replace(/\D/g, '');
        if (digits.length >= 7) wa7.add(digits.slice(-7));
        const mail = normalizarEmailClient(r.email);
        if (mail) email.add(mail);
      }
    };
    try {
      const [recruits, sinaprobar] = await Promise.all([
        supabase.from('recruits').select('whatsapp, email'),
        supabase.from('recruits_sinaprobar').select('whatsapp, email'),
      ]);
      if (recruits.error) console.warn('Could not fetch recruits for filtering:', recruits.error);
      if (sinaprobar.error) console.warn('Could not fetch recruits_sinaprobar for filtering:', sinaprobar.error);
      add(recruits.data as { whatsapp?: string | null; email?: string | null }[] | null);
      add(sinaprobar.data as { whatsapp?: string | null; email?: string | null }[] | null);
    } catch (err) {
      console.warn('Error fetching applied sets:', err);
    }
    return { wa7, email };
  };

  /** ¿Este lead ya aplicó? recruit_id (vínculo del trigger) o match normalizado. */
  const leadYaAplico = (
    lead: FormularioAitrainerLead,
    applied: { wa7: Set<string>; email: Set<string> },
  ): boolean => {
    if (lead.recruit_id) return true;
    const digits = (lead.whatsapp || '').replace(/\D/g, '');
    if (digits.length >= 7 && applied.wa7.has(digits.slice(-7))) return true;
    const mail = normalizarEmailClient(lead.email);
    return !!mail && applied.email.has(mail);
  };

  /** Quita del Pool los leads que ya aplicaron (match normalizado). */
  const filterOutRecruitedLeads = (
    leads: FormularioAitrainerLead[],
    applied: { wa7: Set<string>; email: Set<string> },
  ): FormularioAitrainerLead[] => leads.filter((lead) => !leadYaAplico(lead, applied));

  const fetchReclutadorAlias = async () => {
    if (!user?.id) {
      setReclutadorAlias(null);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('recruiters')
        .select('alias')
        .eq('id', user.id)
        .single();
      if (error) throw error;
      setReclutadorAlias(data?.alias ?? null);
    } catch {
      setReclutadorAlias(null);
    }
  };

  const fetchPendingReferrals = async () => {
    if (!reclutadorAlias) {
      setPendingReferrals([]);
      setPendingReferralsLoading(false);
      return;
    }
    setPendingReferralsLoading(true);
    try {
      const pendientes = await fetchRecruitsSinAprobar(reclutadorAlias);
      setPendingReferrals(pendientes || []);
      setPendingReferralsError('');
    } catch (err: any) {
      setPendingReferralsError(err.message || 'Error al cargar referidos pendientes');
      setPendingReferrals([]);
    } finally {
      setPendingReferralsLoading(false);
    }
  };

  const handleAprobarReferidoPool = async (id: string) => {
    setAprobarRechazarId(id);
    try {
      const result = await aprobarReferido(id);
      if (result.ok) {
        setPendingReferrals((prev) => prev.filter((r) => r.id !== id));
        setPendingReferralsError('');
        // El referido ya esta en recruits: refrescar el pool para que no se
        // siga mostrando como lead pendiente (cada fetch consulta sus sets).
        await Promise.all([
          fetchLeads(),
          fetchClaimedLeads(),
          fetchDisqualifiedLeads(),
        ]);
      } else {
        setPendingReferralsError(result.error || 'No se pudo aprobar el referido.');
        await fetchPendingReferrals();
      }
    } finally {
      setAprobarRechazarId(null);
    }
  };

  const handleRechazarReferidoPool = async (id: string) => {
    setAprobarRechazarId(id);
    try {
      const result = await rechazarReferido(id);
      if (result.ok) {
        setPendingReferrals((prev) => prev.filter((r) => r.id !== id));
        setPendingReferralsError('');
      } else {
        setPendingReferralsError(result.error || 'No se pudo rechazar el referido.');
        await fetchPendingReferrals();
      }
    } finally {
      setAprobarRechazarId(null);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  useEffect(() => {
    fetchClaimedLeads();
  }, [user?.id]);

  useEffect(() => {
    fetchDisqualifiedLeads();
  }, []);

  useEffect(() => {
    fetchReclutadorAlias();
  }, [user?.id]);

  useEffect(() => {
    fetchPendingReferrals();
  }, [reclutadorAlias]);

  const claimLead = async (leadId: string) => {
    if (!user?.id) return;
    setClaimingId(leadId);
    try {
      const { count, error: countError } = await supabase
        .from('formulario-aitrainer')
        .select('id', { count: 'exact', head: true })
        .eq('claimed_by', user.id)
        .eq('disqualified', false)
        // Los que ya aplicaron no cuentan como "activos": liberan el cupo de 5.
        .is('recruit_id', null);

      if (countError) {
        console.warn('Could not count claimed leads:', countError);
      }

      if ((count || 0) >= 5) {
        setError('Ya tienes 5 leads activos. Espera a que se registren para reclamar más.');
        setClaimingId(null);
        return;
      }

      const { error } = await supabase
        .from('formulario-aitrainer')
        .update({ claimed_by: user.id, claimed_at: new Date().toISOString() })
        .eq('id', leadId);

      if (error) throw error;
      fetchLeads();
      fetchClaimedLeads();
    } catch (err: any) {
      setError(err.message || 'Error al reclamar el lead');
    } finally {
      setClaimingId(null);
    }
  };

  const disqualifyLead = async (leadId: string, reason: string) => {
    if (!user?.id) return;
    setDisqualifying(true);
    try {
      const { error } = await supabase
        .from('formulario-aitrainer')
        .update({
          disqualified: true,
          disqualified_at: new Date().toISOString(),
          disqualified_by: user.id,
          disqualified_by_email: user.email,
          disqualification_reason: reason,
          claimed_by: null,
          claimed_at: null,
        })
        .eq('id', leadId);

      if (error) throw error;
      fetchLeads();
      fetchClaimedLeads();
      fetchDisqualifiedLeads();
    } catch (err: any) {
      setError(err.message || 'Error al descalificar el lead');
    } finally {
      setDisqualifying(false);
      setDisqualifyTargetId(null);
      setDisqualifyStep('confirm');
      setDisqualifyReason('');
    }
  };

  const openDisqualifyConfirm = (leadId: string) => {
    setDisqualifyTargetId(leadId);
    setDisqualifyStep('confirm');
    setDisqualifyReason('');
  };

  const closeDisqualifyOverlay = () => {
    setDisqualifyTargetId(null);
    setDisqualifyStep('confirm');
    setDisqualifyReason('');
  };

  const handleDisqualifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disqualifyTargetId || !disqualifyReason.trim()) return;
    disqualifyLead(disqualifyTargetId, disqualifyReason.trim());
  };

  const isDisqualifyOpen = disqualifyTargetId !== null;

  const renderDisqualifyOverlay = () => {
    if (!isDisqualifyOpen) return null;

    const lead = [...leads, ...claimedLeads, ...disqualifiedLeads].find(l => l.id === disqualifyTargetId);

    if (disqualifyStep === 'confirm') {
      return createPortal(
        <div className="confirm-overlay" onClick={closeDisqualifyOverlay}>
          <div className="confirm-dialog" onClick={e => e.stopPropagation()}>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>Descalificar lead</h3>
            <p style={{ fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-2)', marginBottom: 16 }}>
              ¿Estás seguro que quieres descalificar y eliminar este lead permanentemente? Esta acción no se puede deshacer.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={closeDisqualifyOverlay}
                className="bottom-sheet-close"
                style={{ background: 'var(--surface-2)', color: 'var(--text)', flex: 1 }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => setDisqualifyStep('reason')}
                className="bottom-sheet-close"
                style={{ background: 'var(--accent)', flex: 1 }}
              >
                Continuar
              </button>
            </div>
          </div>
        </div>,
        document.body
      );
    }

    return createPortal(
      <div className="confirm-overlay" onClick={closeDisqualifyOverlay}>
        <div className="confirm-dialog" onClick={e => e.stopPropagation()}>
          <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>Razón de descalificación</h3>
          <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-3)', marginBottom: 12 }}>
            {nombreVisible(lead?.nombre) || 'Este lead'}
          </p>
          <form onSubmit={handleDisqualifySubmit}>
            <textarea
              value={disqualifyReason}
              onChange={e => setDisqualifyReason(e.target.value)}
              placeholder="Ej: Lead duplicado, datos falsos, no califica..."
              rows={3}
              required
              style={{
                width: '100%',
                padding: '12px 14px',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                borderRadius: 12,
                color: 'var(--text)',
                fontSize: 14,
                outline: 'none',
                resize: 'vertical',
                fontFamily: 'inherit',
              }}
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button
                type="button"
                onClick={closeDisqualifyOverlay}
                className="bottom-sheet-close"
                style={{ background: 'var(--surface-2)', color: 'var(--text)', flex: 1 }}
                disabled={disqualifying}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="bottom-sheet-close"
                style={{ background: 'var(--accent)', flex: 1 }}
                disabled={disqualifying || !disqualifyReason.trim()}
              >
                {disqualifying ? 'Descalificando...' : 'Descalificar'}
              </button>
            </div>
          </form>
        </div>
      </div>,
      document.body
    );
  };

  return (
    <div className="max-w-5xl mx-auto animate-fade-in space-y-8">
      <div className="page-head">
        <div>
          <p className="overline">Pool de leads disponibles</p>
          <h2>Reclama nuevos leads</h2>
          <p className="text-slate-500">{leads.length} leads disponibles · se actualiza cada 15 min</p>
        </div>
      </div>

      <ComodatoPool />

      <div className="glass panel">
        {error && (
          <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 mb-4">
            <p className="text-sm text-rose-700">{error}</p>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="panel glass animate-pulse">
                <div className="space-y-3">
                  <div className="h-4 bg-slate-200 rounded w-1/3" />
                  <div className="h-3 bg-slate-200 rounded w-1/2" />
                  <div className="h-3 bg-slate-200 rounded w-1/4" />
                </div>
              </div>
            ))}
          </div>
        ) : leads.length === 0 ? (
          <EmptyState
            icon="📋"
            title="No hay leads disponibles"
            description="El pool está vacío por el momento. Vuelve más tarde para ver nuevos leads."
          />
        ) : (
          <div>
            {leads.map((lead) => {
  const initials = inicialesNombre(lead.nombre);
  const headmountBadge = (() => {
    const entrega = (lead.entrega_headmount || '').toLowerCase();
    const resp = (lead.respuestas_quiz as any) || {};
    if (resp.headmount_propio === true || entrega === 'propio') {
      return { emoji: '📱', label: 'Headmount propio', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-100' };
    }
    if (entrega === 'zoom') {
      return { emoji: '🚚', label: 'Envío cobro en destino', cls: 'bg-sky-50 text-sky-700 border border-sky-100' };
    }
    if (entrega === 'presencial') {
      return { emoji: '🏢', label: 'Recogida en Caracas/Maracay', cls: 'bg-amber-50 text-amber-700 border border-amber-100' };
    }
    if (entrega === 'gratis') {
      return { emoji: '🎁', label: 'Envío sin costo', cls: 'bg-violet-50 text-violet-700 border border-violet-100' };
    }
    return null;
  })();
  return (
    <div key={lead.id} className="lead">
      <div className="av2 a">
        {initials || '??'}
      </div>
      <div className="meta">
        <b>{nombreVisible(lead.nombre) || 'Sin nombre'}</b>
        <span>
          {lead.whatsapp ? `${lead.whatsapp}` : 'Sin WhatsApp'} · {lead.dispositivo || 'Sin dispositivo'} · Fit {lead.fit_score ?? '-'} · {getTimeAgo(lead.created_at)}
        </span>
        {headmountBadge && (
          <span className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${headmountBadge.cls}`}>
            {headmountBadge.emoji} {headmountBadge.label}
          </span>
        )}
      </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => claimLead(lead.id)}
                      disabled={claimingId === lead.id}
                      className="btn-ghost"
                    >
                      {claimingId === lead.id ? 'Reclamando...' : 'Reclamar'}
                    </button>
                    <button
                      onClick={() => openDisqualifyConfirm(lead.id)}
                      className="p-2.5 rounded-lg hover:bg-rose-50 text-rose-600 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                      aria-label="Descalificar lead"
                      title="Descalificar lead"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Leads que me han referido (recruits_sinaprobar) ── */}
      {reclutadorAlias && (
        <div className="glass panel">
          <div className="panel-head">
            <h3>Leads que me han referido</h3>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-100">
              {pendingReferrals.length} pendiente{pendingReferrals.length !== 1 ? 's' : ''}
            </span>
          </div>

          {pendingReferralsLoading ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div key={i} className="panel glass animate-pulse">
                  <div className="space-y-3">
                    <div className="h-4 bg-slate-200 rounded w-1/3" />
                    <div className="h-3 bg-slate-200 rounded w-1/2" />
                    <div className="h-3 bg-slate-200 rounded w-1/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : pendingReferralsError ? (
            <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 mb-4">
              <p className="text-sm text-rose-700">{pendingReferralsError}</p>
            </div>
          ) : pendingReferrals.length === 0 ? (
            <EmptyState
              icon="🤝"
              title="No tienes leads referidos pendientes"
              description="Cuando un candidato se registre con tu enlace de referido, aparecerá aquí para que lo apruebes o rechaces."
            />
          ) : (
            <div>
              {pendingReferrals.map((r) => (
                <div key={r.id} className="lead">
                  <div className={`av2 ${String.fromCharCode(97 + (parseInt(r.id.replace(/-/g, ''), 16) || 0) % 4)}`}>
                    {r.full_name ? r.full_name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) : '??'}
                  </div>
                  <div className="meta">
                    <b>{r.full_name || 'Sin nombre'}</b>
                    <span>
                      {r.whatsapp ? r.whatsapp : 'Sin tel'}{r.referred_by ? ` · Ref: ${r.referred_by}` : ''}
                    </span>
                  </div>
                  <div className="lead-chips">
                    {r.whatsapp && (
                      <>
                        {(() => {
                          const wa = r.whatsapp!.replace(/\D/g, '');
                          return (
                            <>
                              <button
                                type="button"
                                onClick={() => (window.location.href = `tel:${wa}`)}
                                disabled={aprobarRechazarId === r.id}
                                className="chip blue no-underline"
                                title="Llamar"
                                aria-label={`Llamar a ${r.full_name}`}
                              >
                                <Phone className="w-3 h-3" />
                              </button>
                              <a
                                href={`https://wa.me/${wa}?text=Hola,%20tengo%20una%20noticia%20sobre%20su%20registro%20en%20ByP%20Soluciones`}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-disabled={aprobarRechazarId === r.id}
                                className="chip green no-underline"
                                title="Enviar mensaje de WhatsApp"
                                aria-label={`Mensaje de WhatsApp a ${r.full_name}`}
                              >
                                <MessageCircle className="w-3 h-3" />
                              </a>
                            </>
                          );
                        })()}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAprobarReferidoPool(r.id)}
                      disabled={aprobarRechazarId === r.id}
                      className="chip green no-underline"
                      title="Aprobar referido"
                      aria-label={`Aprobar a ${r.full_name}`}
                    >
                      {aprobarRechazarId === r.id ? (
                        <svg className="w-3 h-3 animate-spin" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                      ) : (
                        <Check className="w-3 h-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRechazarReferidoPool(r.id)}
                      disabled={aprobarRechazarId === r.id}
                      className="chip rose no-underline"
                      title="Rechazar referido"
                      aria-label={`Rechazar a ${r.full_name}`}
                    >
                      {aprobarRechazarId === r.id ? (
                        <svg className="w-3 h-3 animate-spin" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                      ) : (
                        <Ban className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="glass panel">
        <div className="panel-head">
          <h3>Mis leads reclamados</h3>
          <span
            className="text-xs font-medium px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-100"
            title={
              claimedLeads.some((l) => l.aplicado)
                ? 'Los que ya aplicaron no cuentan en el cupo de 5'
                : undefined
            }
          >
            {claimedLeads.filter((l) => !l.aplicado).length}/5 activos
          </span>
        </div>

        {claimedError && (
          <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 mb-4">
            <p className="text-sm text-rose-700">{claimedError}</p>
          </div>
        )}

        {claimedLoading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="panel glass animate-pulse">
                <div className="space-y-3">
                  <div className="h-4 bg-slate-200 rounded w-1/3" />
                  <div className="h-3 bg-slate-200 rounded w-1/2" />
                  <div className="h-3 bg-slate-200 rounded w-1/4" />
                </div>
              </div>
            ))}
          </div>
        ) : claimedLeads.length === 0 ? (
          <EmptyState
            icon="✅"
            title="No tienes leads reclamados"
            description="Reclama leads del Pool para empezar a construir tu cartera."
          />
        ) : (
          <div>
            {claimedLeads.map((lead) => {
              const initials = inicialesNombre(lead.nombre);
              const entrega = (lead.entrega_headmount || '').toLowerCase();
              const resp = (lead.respuestas_quiz as any) || {};
              const badge = (resp.headmount_propio === true || entrega === 'propio')
                ? { emoji: '📱', label: 'Headmount propio', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-100' }
                : entrega === 'zoom'
                ? { emoji: '🚚', label: 'Envío cobro en destino', cls: 'bg-sky-50 text-sky-700 border border-sky-100' }
                : entrega === 'presencial'
                ? { emoji: '🏢', label: 'Recogida en Caracas/Maracay', cls: 'bg-amber-50 text-amber-700 border border-amber-100' }
                : entrega === 'gratis'
                ? { emoji: '🎁', label: 'Envío sin costo', cls: 'bg-violet-50 text-violet-700 border border-violet-100' }
                : null;
              return (
                <div key={lead.id} className="lead">
                  <div className="av2 a">
                    {initials || '??'}
                  </div>
                  <div className="meta">
                    <b>{nombreVisible(lead.nombre) || 'Sin nombre'}</b>
                    <span>
                      {lead.dispositivo || 'Sin dispositivo'} · {lead.whatsapp || 'Sin WhatsApp'} · {getTimeAgo(lead.claimed_at)}
                    </span>
                    {badge && (
                      <span className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${badge.cls}`}>
                        {badge.emoji} {badge.label}
                      </span>
                    )}
                    {(lead.aplicado || lead.recruit_id || lead.recruit) && (
                      <span
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100"
                        title="Ya completó el registro en apply: sigue aquí para su seguimiento hasta el onboarding"
                      >
                        ✓ Aplicó{lead.recruit?.full_name ? ` · ${nombreVisible(lead.recruit.full_name)}` : ''}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`tel:${lead.whatsapp}`}
                      className="p-2.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                      aria-label="Llamar"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                    <a
                      href={`https://wa.me/${lead.whatsapp}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                      aria-label="WhatsApp"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                    <button
                      onClick={() => openDisqualifyConfirm(lead.id)}
                      className="p-2.5 rounded-lg hover:bg-rose-50 text-rose-600 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                      aria-label="Descalificar lead"
                      title="Descalificar lead"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="glass panel">
        <div className="panel-head">
          <h3>Descalificados</h3>
        </div>

        {disqualifiedError && (
          <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 mb-4">
            <p className="text-sm text-rose-700">{disqualifiedError}</p>
          </div>
        )}

        {disqualifiedLoading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="panel glass animate-pulse">
                <div className="space-y-3">
                  <div className="h-4 bg-slate-200 rounded w-1/3" />
                  <div className="h-3 bg-slate-200 rounded w-1/2" />
                  <div className="h-3 bg-slate-200 rounded w-1/4" />
                </div>
              </div>
            ))}
          </div>
        ) : disqualifiedLeads.length === 0 ? (
          <EmptyState
            icon="🗑️"
            title="Sin leads descalificados"
            description="Aún no se ha descalificado ningún lead."
          />
        ) : (
          <div className="disqualified-list-box">
            {disqualifiedLeads.map((lead) => {
              const initials = inicialesNombre(lead.nombre);
              return (
                <div key={lead.id} className="lead">
                  <div className="av2 a" style={{ background: 'linear-gradient(135deg,#F43F5E,#FB7185)' }}>
                    {initials || '??'}
                  </div>
                  <div className="meta">
                    <b>{nombreVisible(lead.nombre) || 'Sin nombre'}</b>
                    <span>
                      {lead.dispositivo || 'Sin dispositivo'} · {lead.whatsapp || 'Sin WhatsApp'}
                    </span>
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>
                      Razón: {lead.disqualification_reason || 'Sin razón especificada'}
                    </span>
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--text-3)' }}>
                      Descalificado por {lead.disqualified_by_email || 'desconocido'} · {getTimeAgo(lead.disqualified_at)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {renderDisqualifyOverlay()}
    </div>
  );
}

function SidebarLeaderboard() {
  const { leaders, loading } = useLeaderboard();

  if (loading || leaders.length === 0) return null;

  return (
    <div>
      <h4 className="text-xs font-medium text-slate-500 mb-2">Top Reclutadores</h4>
      <div className="space-y-2">
        {leaders.slice(0, 3).map((leader, index) => (
          <div key={leader.id} className="flex items-center gap-2">
            <span className="text-xs font-bold text-rose-600 w-4">#{index + 1}</span>
            <span className="text-xs text-slate-700 truncate flex-1">{nombreVisible(leader.name)}</span>
            <span className="text-xs text-slate-500">{leader.score} pts</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LeaderboardSection() {
  const [period, setPeriod] = useState('global');
  const [showRules, setShowRules] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { leaders, loading } = useLeaderboard(period);

  const periods: { key: string; label: string }[] = [
    { key: 'weekly', label: 'Semanal' },
    { key: 'monthly', label: 'Mensual' },
    { key: 'global', label: 'Global' },
  ];

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto">
        <div className="glass panel">
          <h3 className="text-xl font-bold text-slate-900 mb-6 tracking-tight">Ranking de Reclutadores</h3>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse bg-slate-50 rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-slate-200" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-slate-200 rounded w-1/3" />
                    <div className="h-3 bg-slate-200 rounded w-1/4" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (leaders.length === 0) {
    return (
      <div className="max-w-5xl mx-auto">
        <div className="glass panel">
          <h3 className="text-xl font-bold text-slate-900 mb-6 tracking-tight">Ranking de Reclutadores</h3>
          <EmptyState
            icon="🏆"
            title="Sin datos"
            description="Aún no hay reclutadores registrados."
          />
        </div>
      </div>
    );
  }

  const top3 = leaders.slice(0, 3);
  const rest = leaders.slice(3);

  const smartName = (name: string): string => {
    const visible = nombreVisible(name);
    const parts = visible.trim().split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : visible;
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="page-head">
        <div>
          <p className="overline">Ranking de reclutadores</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h2>Reclutadores destacados</h2>
            <button
              onClick={() => setShowRules(true)}
              className="info-icon-btn"
              aria-label="Ver reglas de puntuación"
              title="Cómo se calculan los puntos"
            >
              <HelpCircle style={{ width: 16, height: 16 }} />
            </button>
          </div>
        </div>
        <div className="period-pills">
          {periods.map(p => (
            <button
              key={p.key}
              className={`period-pill ${period === p.key ? 'active' : ''}`}
              onClick={() => setPeriod(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {showRules && (
        <div className="bottom-sheet-overlay" onClick={() => setShowRules(false)}>
          <div className="bottom-sheet" onClick={e => e.stopPropagation()}>
            <div className="bottom-sheet-handle" />
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Cómo se calculan los puntos</h3>
            <ul style={{ fontSize: 13.5, lineHeight: 1.7, paddingLeft: 18, color: 'var(--text-2)' }}>
              <li><strong style={{ color: 'var(--text)' }}>+1 punto</strong> por cada persona en tu equipo</li>
              <li><strong style={{ color: 'var(--text)' }}>+2 puntos</strong> extra por persona con ≥ 100 h aprobadas</li>
              <li><strong style={{ color: 'var(--text)' }}>+5 puntos</strong> extra por persona con ≥ 150 h aprobadas</li>
            </ul>
            <p style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 14 }}>
              Ejemplo: un miembro con 150 h = 1 + 2 + 5 = <strong style={{ color: 'var(--text)' }}>8 puntos</strong>
            </p>
            <button className="bottom-sheet-close" onClick={() => setShowRules(false)}>Cerrar</button>
          </div>
        </div>
      )}

      <div className="glass panel">
        <div className="podium">
          {top3.map((leader, index) => {
            const visualOrder = index === 0 ? 1 : index === 1 ? 0 : 2;
            const posClass = index === 0 ? 'p1' : index === 1 ? 'p2' : 'p3';
            const tier = tierOf(leader.score);
            const change = leader.positionChange;
            let changeIndicator: React.ReactNode = null;
            if (change > 0) changeIndicator = <span className="movement up">▲{change}</span>;
            else if (change < 0) changeIndicator = <span className="movement down">▼{Math.abs(change)}</span>;
            else changeIndicator = <span className="movement same">—</span>;

            return (
              <div key={leader.id} className={`pod ${posClass}`}>
                <div className={`podium-card pos-${visualOrder}`}>
                  <div className="podium-avatar" data-pos={visualOrder}>
                    {inicialesNombre(leader.name)}
                  </div>
                  <b className="podium-name">{smartName(leader.name)}</b>
                  <span className={`tier ${tier.cls}`}>{tier.label}</span>
                  <span className="podium-score">{leader.score}<small>pts</small></span>
                  {changeIndicator}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {rest.length > 0 && (
        <div className="glass panel mt-4 rank-list">
          {rest.map((leader, idx) => {
            const tier = tierOf(leader.score);
            const change = leader.positionChange;
            let changeIndicator: React.ReactNode = null;
            if (change > 0) changeIndicator = <span className="movement up">▲{change}</span>;
            else if (change < 0) changeIndicator = <span className="movement down">▼{Math.abs(change)}</span>;
            else changeIndicator = <span className="movement same">—</span>;

            const isExpanded = expandedId === leader.id;

            return (
              <div key={leader.id} className={`rank-row ${isExpanded ? 'expanded' : ''}`}>
                <span className="pos-col">
                  <span className="pos-num">{idx + 4}</span>
                  {changeIndicator}
                </span>
                <div className="avatar" style={{ width: '34px', height: '34px', fontSize: '12px', flexShrink: 0,
                  background: 'linear-gradient(135deg,#60A5FA,#3B82F6)' }}>
                  {inicialesNombre(leader.name)}
                </div>
                <div className="rank-meta" onClick={() => setExpandedId(isExpanded ? null : leader.id)}>
                  <div className="rank-main">
                    <b className="rank-name">{smartName(leader.name)}</b>
                    <span className="pts-inline">{leader.score}<small>pts</small></span>
                  </div>
                  {isExpanded && (
                    <div className="rank-detail">
                      <span className={`tier ${tier.cls}`}>{tier.label}</span>
                      <span className="dim">{leader.teamSize} equipo · {leader.over100}·100h · {leader.over150}·150h</span>
                    </div>
                  )}
                </div>
                <button className="expand-btn" onClick={() => setExpandedId(isExpanded ? null : leader.id)} aria-label={isExpanded ? 'Cerrar detalle' : 'Ver detalle'}>
                  <ChevronDown style={{ width: 14, height: 14, transition: 'transform .2s', transform: isExpanded ? 'rotate(180deg)' : 'rotate(0)' }} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const MATERIAL_CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  flyers: Image,
  videos: Video,
  'text-copy': ClipboardList,
  links: Link2,
  'app-grabacion': Smartphone,
};

const MATERIAL_ITEM_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  link: ExternalLink,
  file: FileText,
  text: MessageSquare,
};

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

function AppStoreBadge({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-2 rounded-xl border border-[var(--m-border)] bg-white px-3 py-2 shadow-sm transition hover:border-[var(--m-accent)]"
    >
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6 text-[var(--m-accent-deep)]">
        <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.56-1.69-2.48-2.95-7-1.2-10.09 1.22-2.15 3.41-3.48 5.76-3.55 1.73-.05 3.35 1.14 4.4 1.14 1.03 0 2.94-1.42 4.96-1.2.64.03 2.45.26 3.62 2.01-.09.06-2.17 1.27-2.15 3.8 0 2.89 2.61 4.1 2.8 4.13.25.06 1.82 1.19 0 0zM12.03 4.15c.74-1.1 1.24-2.63.64-4.27-1.06 0-2.32.71-3.06 1.57-.67.79-1.25 2.04-.55 3.28 1.24 1.2 3.25.83 2.97-.58z" />
      </svg>
      <div className="leading-none">
        <span className="block text-[9px] uppercase tracking-wide text-[var(--m-text-3)]">Download on the</span>
        <span className="block text-xs font-semibold text-[var(--m-text)]">App Store</span>
      </div>
    </a>
  );
}

function GooglePlayBadge({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-2 rounded-xl border border-[var(--m-border)] bg-white px-3 py-2 shadow-sm transition hover:border-[var(--m-accent)]"
    >
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6 text-[var(--m-accent-deep)]">
        <path d="M3.609 1.814L13.792 12 3.61 22.186a.996.996 0 01-.61-.92V2.734a1 1 0 01.609-.92zm10.89 10.893l2.302 2.302-10.937 6.333 8.635-8.635zm3.199-3.198l2.302 2.302a1 1 0 010 1.38l-2.302 2.302L15.196 12l2.502-2.491zM5.864 2.658L16.8 8.99l-2.302 2.302-8.634-8.634z" />
      </svg>
      <div className="leading-none">
        <span className="block text-[9px] uppercase tracking-wide text-[var(--m-text-3)]">GET IT ON</span>
        <span className="block text-xs font-semibold text-[var(--m-text)]">Google Play</span>
      </div>
    </a>
  );
}

function MaterialsSection() {
  const downloadMedia = (item: MaterialItem) => {
    if (!item.fileUrl) return;
    const base = import.meta.env.BASE_URL || '/';
    const absolute = item.fileUrl.startsWith('http')
      ? item.fileUrl
      : `${window.location.origin}${base}${item.fileUrl.replace(/^\//, '')}`;

    const link = document.createElement('a');
    link.href = absolute;
    link.download = item.title || 'download';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const openLink = (item: MaterialItem) => {
    if (item.type === 'link' && item.url) {
      window.open(item.url, '_blank', 'noopener,noreferrer');
    } else if (item.type === 'file' && item.fileUrl) {
      downloadMedia(item);
    }
  };

  const copyAndShare = async (item: MaterialItem) => {
    let text = item.shareText || item.description || item.title;
    if (item.type === 'link' && item.url) {
      text = `${text}\n${item.url}`;
    } else if (item.type === 'file' && item.fileUrl) {
      const base = import.meta.env.BASE_URL || '/';
      const absolute = item.fileUrl.startsWith('http')
        ? item.fileUrl
        : `${window.location.origin}${base}${item.fileUrl.replace(/^\//, '')}`;
      text = `${text}\n${absolute}`;
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard errors
    }
    const encoded = encodeURIComponent(text);
    window.open(`https://wa.me/?text=${encoded}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="max-w-5xl mx-auto animate-fade-in matsec relative overflow-hidden">
      <AnimatedGridPattern
        numSquares={20}
        maxOpacity={0.06}
        duration={5}
        repeatDelay={1}
        className="inset-x-0 inset-y-[-20%] h-[140%]"
      />
      <div className="relative z-10">
        <div className="mat-head">
          <span className="mat-head-badge">
            <FileText className="w-6 h-6" />
          </span>
          <div>
            <p className="overline">Materiales de difusión</p>
            <h2 className="mat-title">Comparte y recluta</h2>
            <p className="mat-sub">Flyers, videos, textos y enlaces listos para usar</p>
          </div>
        </div>

        <MaterialesGuias />

        <div className="mat-stack">
          {materials.map((category) => {
            const CatIcon = MATERIAL_CATEGORY_ICONS[category.id] || FileText;
            return (
              <section key={category.id} className="matcat">
                <header className="matcat-head">
                  <span className="mat-ic">
                    <CatIcon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="matcat-title">{category.title}</h3>
                    <span className="mat-chip">{category.items.length} materiales</span>
                  </div>
                </header>

                <div className="mat-grid">
                  {category.items.map((item) => {
                    const isStoreBadge = item.store === 'google-play' || item.store === 'apple-app-store';
                    const ItemIcon = MATERIAL_ITEM_ICONS[item.type] || FileText;
                    return (
                      <article key={item.id} className="matcard relative">
                        <BorderBeam duration={4} size={200} className="from-transparent via-[var(--m-accent)] to-transparent" />
                        <div className="matcard-top">
                          <span className="matcard-ic">
                            {isStoreBadge ? (
                              item.store === 'google-play' ? (
                                <GooglePlayBadge url={item.url || '#'} />
                              ) : (
                                <AppStoreBadge url={item.url || '#'} />
                              )
                            ) : (
                              <ItemIcon className="w-4 h-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <b className="matcard-title">{item.title}</b>
                            {item.description && (
                              <p className="matcard-desc">{item.description}</p>
                            )}
                          </div>
                        </div>
                        <div className="matcard-actions">
                          {item.type === 'text' ? (
                            <button
                              onClick={() => copyAndShare(item)}
                              className="btn-mat-ghost flex-1"
                              aria-label="Copiar y compartir por WhatsApp"
                            >
                              <WhatsAppIcon className="w-4 h-4" />
                              Copiar y compartir
                            </button>
                          ) : (
                            <>
                              <button
                                onClick={() => openLink(item)}
                                className="btn-mat-primary flex-1"
                                aria-label={item.type === 'file' ? 'Descargar' : 'Abrir enlace'}
                              >
                                {item.type === 'file' ? (
                                  <Download className="w-4 h-4" />
                                ) : (
                                  <ExternalLink className="w-4 h-4" />
                                )}
                                {item.type === 'file' ? 'Descargar' : 'Abrir'}
                              </button>
                              <button
                                onClick={() => copyAndShare(item)}
                                className="btn-mat-ghost"
                                aria-label="Copiar y compartir por WhatsApp"
                              >
                                <WhatsAppIcon className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function EmptyState({ icon: _icon, title, description, action }: { icon: string; title: string; description: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="empty">
      <div className="orb">
        <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3-3" />
        </svg>
      </div>
      <b>{title}</b>
      <p>{description}</p>
      {action && (
        <button
          onClick={action.onClick}
          className="btn-ghost"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
/* ═══════════════════════════════════════════════════════════════════════
   RECLUTADOR: dashboard limitado (solo afiliado + referidos)
   ═══════════════════════════════════════════════════════════════════════ */

interface RecruitReferido {
  id: string;
  full_name: string;
  horas: number;
  resHoras: number;
  comHoras: number;
  pago: number;
  pagoRes: number;
  pagoCom: number;
  status: 'pending' | 'completed';
  created_at?: string;
}

export function RecruiterDashboard({ user, onLogout, theme, toggleTheme }: {
  user: any;
  onLogout: () => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
}) {
  const [referidos, setReferidos] = useState<RecruitReferido[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const recruiterAlias = user?.email?.split('@')[0] ?? user?.id?.slice(0, 8) ?? 'ref';
  const affiliateLink = `https://bypsolutionsbpo.com/aitrainer/apply?reclutador=${encodeURIComponent(recruiterAlias)}`;

const loadReferidos = async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      try { await supabase.rpc('cleanup_completed_referrals'); } catch {}
      const { data: recruitsData, error: recruitsError } = await supabase
        .from('recruits')
        .select('id, full_name, created_at')
        .eq('refer_id', user.id);
      if (recruitsError) throw recruitsError;
      const { data: equipoData, error: equipoError } = await supabase
        .rpc('get_podio_equipo');
      if (equipoError) throw equipoError;
      const { data: comData } = await supabase.rpc('get_reclutadores_comisiones', {
        p_mes: null,
        p_recruiter_id: user.id,
      });
      const comPorId = new Map<string, any>();
      const comPorNombre = new Map<string, any>();
      for (const c of (comData || []) as any[]) {
        if (c.referido_id) comPorId.set(String(c.referido_id), c);
        comPorNombre.set(String(c.referido_nombre || '').trim().toLowerCase(), c);
      }
      const horasMap = new Map<string, number>();
      (equipoData || []).forEach((m: any) => {
        const h = parseFloat(m.horas_aprobadas || '0') || 0;
        horasMap.set((m.nombre || '').trim().toLowerCase(), h);
      });
      const mapped: RecruitReferido[] = (recruitsData || []).map((r: any) => {
        const nombreKey = (r.full_name || '').trim().toLowerCase();
        const c = comPorId.get(String(r.id)) || comPorNombre.get(nombreKey);
        const resHoras = Number(c?.horas_residencial) || 0;
        const comHoras = Number(c?.horas_comercial) || 0;
        const pagoRes = Number(c?.pago_residencial) || 0;
        const pagoCom = Number(c?.pago_comercial) || 0;
        const horas = c
          ? Math.round((resHoras + comHoras) * 100) / 100
          : horasMap.get(nombreKey) || 0;
        return {
          id: r.id,
          full_name: r.full_name || 'Sin nombre',
          horas,
          resHoras,
          comHoras,
          pago: Math.round((Number(c?.pago_total) || pagoRes + pagoCom) * 100) / 100,
          pagoRes,
          pagoCom,
          status: horas >= 100 ? 'completed' : 'pending',
          created_at: r.created_at,
        };
      });
      setReferidos(mapped);
    } catch (err: any) {
      setError(err.message || 'Error al cargar referidos');
    } finally {
      setLoading(false);
    }
  };

  const con100h = referidos.filter(r => r.status === 'completed');
  const sin100h = referidos.filter(r => r.status === 'pending');
  const pagoTotal = Math.round(referidos.reduce((s, r) => s + r.pago, 0) * 100) / 100;
  const pagoResTotal = Math.round(referidos.reduce((s, r) => s + r.pagoRes, 0) * 100) / 100;
  const pagoComTotal = Math.round(referidos.reduce((s, r) => s + r.pagoCom, 0) * 100) / 100;
  const resHorasTotal = Math.round(referidos.reduce((s, r) => s + r.resHoras, 0) * 100) / 100;
  const comHorasTotal = Math.round(referidos.reduce((s, r) => s + r.comHoras, 0) * 100) / 100;
  const usdRec = (n: number) => `$${n.toFixed(2)}`;

  const copyAffiliate = () => {
    navigator.clipboard?.writeText(affiliateLink).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };
  useEffect(() => {
    loadReferidos();
  }, [user?.id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="w-10 h-10 border-4 border-rose-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      {/* Mobile Topbar */}
      <header className="topbar lg:hidden">
        <div className="brand">
          <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center overflow-hidden">
            <img src={logoUrl} alt="ByP Solutions" className="w-6 h-6 object-contain" />
          </div>
          <b>ByP Solutions</b>
        </div>
        <div className="acts">
          <button onClick={toggleTheme} className="icon-btn" aria-label="Cambiar tema">
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
          <button onClick={onLogout} className="icon-btn" aria-label="Cerrar sesión">
            <ChevronRight className="w-5 h-5 rotate-180" />
          </button>
        </div>
{/* Desktop minimal header */}
      <header className="hidden lg:flex items-center justify-between px-8 py-4 border-b" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center overflow-hidden">
            <img src={logoUrl} alt="ByP Solutions" className="w-6 h-6 object-contain" />
          </div>
          <span className="font-bold text-lg" style={{ color: 'var(--text)' }}>Portal de Afiliados</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm" style={{ color: 'var(--text-2)' }}>{user?.email || 'Reclutador'}</span>
          <button onClick={toggleTheme} className="icon-btn" aria-label="Cambiar tema">
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
          <button onClick={onLogout} className="btn-ghost !py-2 !px-4 !text-xs">
            <ChevronRight className="w-4 h-4 rotate-180" />
            Cerrar sesión
          </button>
        </div>
      </header>
      </header>
<main className="max-w-3xl mx-auto px-4 py-8 pb-28 lg:pb-16">
        {/* ── Tus enlaces de afiliado ── */}
        <div className="aff" style={{ marginBottom: 24 }}>
          <p className="overline">Tus enlaces de afiliado</p>
          <div className="aff-row">
            <span className="aff-label">Tier 1 (EmpowerLink):</span>
            <div className="aff-url">
              <Link2 className="w-4 h-4" style={{ stroke: 'var(--text-3)' }} />
              <span>{affiliateLink}</span>
            </div>
            <button className="btn-copy" onClick={copyAffiliate}>
              <Copy className="w-4 h-4" />
              {copied ? '¡Copiado!' : 'Copiar enlace'}
            </button>
          </div>
        </div>

        {/* ── Pago como reclutador ── */}
        <div className="glass panel" style={{ marginBottom: 24 }}>
          <div className="panel-head" style={{ marginBottom: 10 }}>
            <h3>Tu pago como reclutador</h3>
            <span className="text-xs font-bold" style={{ color: 'var(--green)' }}>
              {usdRec(pagoTotal)}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div>
              <p className="text-xs" style={{ color: 'var(--text-3)' }}>Residencial · $0.20/h</p>
              <p className="font-mono font-bold">{formatHours(String(resHorasTotal))} h = {usdRec(pagoResTotal)}</p>
            </div>
            <div>
              <p className="text-xs" style={{ color: 'var(--text-3)' }}>Comercial · $0.50/h</p>
              <p className="font-mono font-bold">{formatHours(String(comHorasTotal))} h = {usdRec(pagoComTotal)}</p>
            </div>
            <div>
              <p className="text-xs" style={{ color: 'var(--text-3)' }}>Total del mes</p>
              <p className="font-mono font-black">{usdRec(pagoTotal)}</p>
            </div>
          </div>
        </div>

        {/* ── KPIs ── */}
        <div className="kpis" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div className={`glass kpi${con100h.length > 0 ? ' kpi-tint-green' : ''}`}>
            <div className="ic green">
              <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </div>
            <div className="num">{con100h.length}</div>
            <div className="lbl">Referidos que han hecho 100 horas</div>
            <div className="kpi-short" aria-hidden="true">Con 100 h</div>
          </div>
          <div className={`glass kpi${sin100h.length > 0 ? ' kpi-tint-amber' : ''}`}>
            <div className="ic amber">
              <Clock className="w-5 h-5" />
            </div>
            <div className="num">{sin100h.length}</div>
            <div className="lbl">Referidos que aún no llegan a 100 horas</div>
            <div className="kpi-short" aria-hidden="true">Sin 100 h</div>
          </div>
        </div>

        {error && (
          <div className="glass panel mb-4" style={{ borderColor: 'rgba(244,63,94,0.3)' }}>
            <p className="text-sm text-rose-600">{error}</p>
          </div>
        )}
{/* ── Lista de referidos ── */}
        {referidos.length === 0 ? (
          <div className="glass panel">
            <div className="empty">
              <div className="orb">
                <Users className="w-7 h-7" style={{ stroke: 'var(--accent-2)' }} />
              </div>
              <b>Aún no tienes referidos</b>
              <p>Comparte tu enlace de afiliado para que nuevos candidatos se registren con tu referencia.</p>
            </div>
          </div>
        ) : (
          <>
            {/* Completados (≥100h) */}
            {con100h.length > 0 && (
              <div className="glass panel" style={{ marginBottom: 14 }}>
                <div className="panel-head">
                  <h3 style={{ color: 'var(--green)' }}>✓ Completaron 100 horas</h3>
                  <span className="text-xs font-medium px-3 py-1 rounded-full bg-green-50 text-green-700 border border-green-100">
                    {con100h.length}
                  </span>
                </div>
                <div>
                  {con100h.map((r, idx) => (
                    <div key={r.id} className="lead">
                      <div className={`av2 ${String.fromCharCode(97 + (idx % 4))}`}>
                        {inicialesNombre(r.full_name) || '??'}
                      </div>
                      <div className="meta">
                        <b>{nombreVisible(r.full_name) || 'Sin nombre'}</b>
                        <span>{formatHours(String(r.horas))} h aprobadas · {usdRec(r.pago)}</span>
                      </div>
                      <span className="chip green">Completado</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
{/* Pendientes (<100h) */}
            {sin100h.length > 0 && (
              <div className="glass panel">
                <div className="panel-head">
                  <h3 style={{ color: 'var(--amber)' }}>⏳ Rumbo a 100 horas</h3>
                  <span className="text-xs font-medium px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-100">
                    {sin100h.length}
                  </span>
                </div>
                <div>
                  {sin100h.map((r, idx) => {
                    const pct = Math.min(100, (r.horas / 100) * 100);
                    return (
                      <div key={r.id} className="lead">
                        <div className={`av2 ${String.fromCharCode(97 + (idx % 4))}`}>
                          {inicialesNombre(r.full_name) || '??'}
                        </div>
                        <div className="meta">
                          <b>{nombreVisible(r.full_name) || 'Sin nombre'}</b>
                          <span>{formatHours(String(r.horas))} h de 100 h · {usdRec(r.pago)}</span>
                          <div className="prog" style={{ marginTop: 4 }}>
                            <i style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                        <span className="chip amber">{r.horas >= 99 ? 'Casi listo' : 'En progreso'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

