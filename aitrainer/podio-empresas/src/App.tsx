import { useState, useEffect, useCallback } from "react";
import {
  fetchComerciosRows,
  fetchCalidadRows,
  fetchAjustesManuales,
  guardarAjusteManual,
  supabase,
  TARIFA_EMPRESA,
} from "./supabase";
import { agregarPorPersona } from "./utils/agregar";
import { ComercioRow } from "./types";
import Header from "./components/Header";
import TopPodio from "./components/TopPodio";
import PersonasTable from "./components/PersonasTable";
import CalidadAlertas from "./components/CalidadAlertas";
import { Loader2, RefreshCw } from "lucide-react";

const MEDIDA_LABELS: Record<string, string> = {
  prod: "Producidas",
  apr: "Aprobadas",
};

export default function App() {
  const [filas, setFilas] = useState<ComercioRow[]>([]);
  const [calidad, setCalidad] = useState<any[]>([]);
  const [medida, setMedida] = useState<"prod" | "apr">("prod");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ajustesMap, setAjustesMap] = useState<Map<string, number>>(new Map());
  const [guardando, setGuardando] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, cal, ajustesRows] = await Promise.all([
        fetchComerciosRows({ medida, dias: 14 }),
        fetchCalidadRows(undefined, 14),
        fetchAjustesManuales(),
      ]);
      setFilas(rows);
      setCalidad(cal);

      const map = new Map<string, number>();
      for (const a of ajustesRows) {
        const prev = map.get(a.nombre) ?? 0;
        map.set(a.nombre, prev + Number(a.ajuste_manual_minutos ?? 0));
      }
      setAjustesMap(map);
    } catch (err: any) {
      setError(err.message || "Error cargando datos");
    } finally {
      setLoading(false);
    }
  }, [medida]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const personas = agregarPorPersona(filas, ajustesMap);
  const top3 = personas.slice(0, 3);
  const medidaLabel = MEDIDA_LABELS[medida];

  const manejarCambioMedida = (nueva: "prod" | "apr") => {
    setMedida(nueva);
  };

  const handleGuardarAjuste = async (nombre: string, minutos: number) => {
    setGuardando(nombre);
    const { ok, error } = await guardarAjusteManual(nombre, minutos);
    if (ok) {
      setAjustesMap((prev) => {
        const n = new Map(prev);
        n.set(nombre, minutos);
        return n;
      });
    } else {
      setError("No se pudo guardar el ajuste: " + error);
    }
    setGuardando(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F9FF] flex items-center justify-center">
        <div className="flex items-center gap-2">
          <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
          <span className="text-sm font-bold text-slate-700">Cargando podio de empresas…</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F6F9FF] flex items-center justify-center">
        <div className="max-w-md w-full px-6 rounded-[24px] border border-amber-200 bg-amber-50 p-6 text-center shadow-sm">
          <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center text-amber-600 mx-auto mb-3">
            <RefreshCw className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-black text-slate-900">Error al cargar datos</h3>
          <p className="text-[11px] text-amber-700 leading-relaxed mt-1 max-w-xs mx-auto">
            {error}
          </p>
          <button
            onClick={loadData}
            className="mt-4 px-4 py-2 rounded-full bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 active:scale-95 transition-all"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F9FF] text-slate-800 font-sans pb-20 selection:bg-blue-100">
      <Header tarifa={TARIFA_EMPRESA} />

      <div className="max-w-[640px] mx-auto px-4 pt-4 space-y-6">

        {/* Filtro solo de medida */}
        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                <span className="w-3.5 h-3.5">📊</span>
              </span>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Medida</h3>
                <p className="text-[9px] text-slate-400">{medidaLabel} · Últimos 14 días</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => manejarCambioMedida("prod")}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                  medida === "prod"
                    ? "bg-blue-50 border-blue-200 text-blue-700 shadow-sm"
                    : "bg-white border-slate-200 text-slate-600 hover:bg-blue-50/50 hover:border-blue-200"
                }`}
              >
                Producidas
              </button>
              <button
                onClick={() => manejarCambioMedida("apr")}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                  medida === "apr"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700 shadow-sm"
                    : "bg-white border-slate-200 text-slate-600 hover:bg-emerald-50/50 hover:border-emerald-200"
                }`}
              >
                Aprobadas
              </button>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 text-[9px] text-slate-500 font-mono">
            <span>•</span>
            <span>Datos del scraper unificado (unified_scraper.js → procesarComercios)</span>
          </div>
        </div>

        {/* Top 3 podio */}
        {personas.length > 0 && <TopPodio top3={top3} />}

        {/* Tabla de personas */}
        <PersonasTable
          personas={personas}
          onGuardarAjuste={handleGuardarAjuste}
          guardando={guardando}
        />

        {/* Alertas de calidad */}
        <CalidadAlertas alertas={calidad} />

        <div className="pt-2 pb-6 text-center space-y-1">
          <p className="text-[10px] font-bold text-slate-400">
            ByP Solutions BPO • Podio de Empresas • Tarifa ${TARIFA_EMPRESA}.00/hora
          </p>
          <p className="text-[10px] font-black text-slate-500 mt-1">
            Datos del scraper unificado · Últimos 14 días
          </p>
        </div>
      </div>

      {!supabase && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-amber-100 border border-amber-200 px-3 py-1.5 shadow-sm">
          <p className="text-[10px] font-bold text-amber-800">
            Faltan VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
          </p>
        </div>
      )}
    </div>
  );
}
