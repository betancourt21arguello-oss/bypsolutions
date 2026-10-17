import { useState, useEffect, useCallback } from "react";
import {
  fetchComerciosRows,
  fetchEmpresasDisponibles,
  supabase,
  TARIFA_EMPRESA,
} from "./supabase";
import { agregarPorEmpresa } from "./utils/agregar";
import { ComercioRow, ComercioAgregado } from "./types";
import Header from "./components/Header";
import Filtros from "./components/Filtros";
import CompanyCard from "./components/CompanyCard";
import CompanyDetail from "./components/CompanyDetail";
import EmptyState from "./components/EmptyState";
import { Loader2, RefreshCw } from "lucide-react";

const MEDIDA_LABELS: Record<string, string> = {
  prod: "Producidas",
  apr: "Aprobadas",
};

export default function App() {
  const [filas, setFilas] = useState<ComercioRow[]>([]);
  const [empresas, setEmpresas] = useState<string[]>([]);
  const [empresaSeleccionada, setEmpresaSeleccionada] = useState("");
  const [medida, setMedida] = useState<"prod" | "apr">("prod");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [vistaDetalle, setVistaDetalle] = useState<ComercioAgregado | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, listaEmpresas] = await Promise.all([
        fetchComerciosRows({ medida, dias: 14, empresa: empresaSeleccionada || undefined }),
        fetchEmpresasDisponibles(),
      ]);
      setFilas(rows);
      setEmpresas(listaEmpresas);
    } catch (err: any) {
      setError(err.message || "Error cargando datos de podio_comercios");
    } finally {
      setLoading(false);
    }
  }, [medida, empresaSeleccionada]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const agregados = agregarPorEmpresa(filas, empresaSeleccionada || undefined);

  const totalEmpresas = agregados.length;
  const totalHoras = agregados.reduce((sum, c) => sum + c.totalHoras, 0);
  const totalPago = totalHoras * TARIFA_EMPRESA;
  const medidaLabel = MEDIDA_LABELS[medida];

  const abrirDetalle = (empresa: string) => {
    const comercio = agregados.find((c) => c.empresa === empresa);
    setVistaDetalle(comercio ?? null);
  };

  const volverRanking = () => setVistaDetalle(null);

  const manejarCambioEmpresa = (empresa: string) => {
    setEmpresaSeleccionada(empresa);
    setVistaDetalle(null);
  };

  const manejarCambioMedida = (nueva: "prod" | "apr") => {
    setMedida(nueva);
    setVistaDetalle(null);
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
    <div className="min-h-screen bg-[#F6F9FF] text-slate-800 font-sans pb-16 selection:bg-blue-100">
      {/* Header fijo */}
      <Header
        titulo="Podio Empresas"
        subtitulo="Ranking de comercios · ByP Solutions BPO"
        totalEmpresas={totalEmpresas}
        totalHoras={totalHoras}
        totalPago={totalPago}
      />

      <div className="max-w-[640px] mx-auto px-4 pt-4 space-y-6">

        {/* Filtros */}
        {!vistaDetalle && (
          <Filtros
            empresas={empresas}
            empresaSeleccionada={empresaSeleccionada}
            medida={medida}
            onEmpresaChange={manejarCambioEmpresa}
            onMedidaChange={manejarCambioMedida}
          />
        )}

        {/* Contenido */}
        {!vistaDetalle ? (
          <>
            {agregados.length === 0 && (
              <EmptyState onRetry={loadData} />
            )}

            {agregados.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1 mb-1">
                  <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-blue-500" />
                    Ranking de empresas — {medidaLabel}
                  </h3>
                  <span className="text-[10px] font-mono text-slate-400">
                    {agregados.length} empresa{agregados.length !== 1 ? "s" : ""} con datos
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {agregados.map((comercio, idx) => (
                    <CompanyCard
                      key={comercio.empresa}
                      comercio={comercio}
                      rank={idx + 1}
                      medidaLabel={medidaLabel}
                      onSelect={abrirDetalle}
                    />
                  ))}
                </div>

                <div className="pt-2 pb-6 text-center space-y-1">
                  <p className="text-[10px] font-bold text-slate-400">
                    ByP Solutions BPO • Podio de Empresas • Tarifa ${TARIFA_EMPRESA}.00/hora
                  </p>
                  <p className="text-[10px] font-black text-slate-500 mt-1">
                    Datos del scraper unificado (unified_scraper.js) · Últimos 14 días
                  </p>
                </div>
              </div>
            )}
          </>
        ) : (
          <CompanyDetail
            comercio={vistaDetalle}
            onBack={volverRanking}
            medidaLabel={medidaLabel}
          />
        )}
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
