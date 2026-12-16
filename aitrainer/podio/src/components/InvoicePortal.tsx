import { useState, useMemo, useEffect } from "react";
import { EquipoMember } from "../types";
import {
  fetchMembersFromSupabase,
  fetchPodioMes,
  fetchAjustesManualesFromSupabase,
  fetchNewCodesDaily,
} from "../supabase";
import { getHorasMes } from "../utils/horas";
import { calcPago } from "../utils/tarifas";
import { formatCurrency } from "../utils/compensation";
import { mergeTierMembers } from "../utils/tiers";
import { normalizarNombre } from "../utils/racha";
import {
  Download,
  Filter,
  X,
  ChevronDown,
  DollarSign,
  Users,
  Building2,
  UserCog,
  AlertTriangle,
  CheckCircle,
  Search,
} from "lucide-react";

type TierFilter = "all" | "0" | "1" | "2";
type ContractFilter = "all" | "comercial" | "residencial";
type SortField = "nombreCompleto" | "horasMes" | "amountToBePaid" | "tier" | "supervisor";
type SortDirection = "asc" | "desc";

interface InvoiceRow {
  binanceId: string;
  amountToBePaid: number;
  horasMes: number;
  tier: "Tier 0" | "Tier 1" | "Tier 2" | "Tier 2 Pro" | "Tier 2 Elite";
  nombreCompleto: string;
  email: string;
  whatsapp: string;
  tipoContrato: string;
  supervisor: string;
  metaAlcanzada: boolean;
  tarifaEfectiva: number;
  pagoBase: number;
  pagoExcedente: number;
  ajusteHoras: number;
  ajusteDolares: number;
  ajusteConcepto: string;
  ajusteMonto: number;
  missingFields: string;
  hasMissingFields: boolean;
  rawMember: EquipoMember;
}

export default function InvoicePortal() {
  const [members, setMembers] = useState<EquipoMember[]>([]);
  const [monthlyHours, setMonthlyHours] = useState<any[]>([]);
  const [ajustes, setAjustes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtros
  const [tierFilter, setTierFilter] = useState<TierFilter>("all");
  const [contractFilter, setContractFilter] = useState<ContractFilter>("all");
  const [supervisorFilter, setSupervisorFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showMissingOnly, setShowMissingOnly] = useState(false);

  // Sort
  const [sortField, setSortField] = useState<SortField>("nombreCompleto");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  // UI state
  const [showFilters, setShowFilters] = useState(true);

  // Cargar datos
  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [liveMembers, mesRows, ajustesRows, newCodesRows] = await Promise.all([
        fetchMembersFromSupabase(),
        fetchPodioMes(),
        fetchAjustesManualesFromSupabase().catch(() => []),
        fetchNewCodesDaily(90).catch(() => []),
      ]);

      // Horas aceptadas de TTAI New Codes del mes corriente por ficha (solo
      // Tier 0). La RPC ya trae el nombre de la ficha (alias).
      const mesActual = new Date().toISOString().slice(0, 7);
      const newCodesPorNorm = new Map<string, number>();
      for (const r of newCodesRows) {
        const fecha = String(r.fecha || "");
        // El mes de la sesión es recorded_date; para el corte usamos el mes
        // calendario local del navegador (mismo criterio laxo que el resto
        // de InvoicePortal, que no maneja zona Caracas).
        const f = fecha ? new Date(`${fecha}T12:00:00Z`) : null;
        const mes = f ? `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, "0")}` : "";
        if (mes !== mesActual) continue;
        const clave = normalizarNombre(r.nombre || "");
        newCodesPorNorm.set(
          clave,
          (newCodesPorNorm.get(clave) ?? 0) + (Number(r.horas_aprobadas_dia ?? r.horas_del_dia) || 0)
        );
      }

      const unified = mergeTierMembers(liveMembers);
      const podioMembers = unified
        .filter((m) => !/\bcomercial\b/.test((m.nombre || "").toLowerCase()))
        .map((m) => ({ ...m, horasNewCodes: newCodesPorNorm.get(normalizarNombre(m.nombre)) ?? 0 }));

      setMembers(podioMembers);
      setMonthlyHours(mesRows);
      setAjustes(ajustesRows);
    } catch (err: any) {
      setError(err.message || "Error cargando datos");
      console.error("Error:", err);
    } finally {
      setLoading(false);
    }
  };

  // Cargar al montar
  if (typeof window !== "undefined") {
    useEffect(() => {
      loadData();
    }, []);
  }

  // Maps para lookup rápido
  const monthlyHoursMap = useMemo(() => {
    const map = new Map<string, any>();
    monthlyHours.forEach((row) => map.set(row.nombre, row));
    return map;
  }, [monthlyHours]);

  const tier2HorasMap = useMemo(() => {
    const map = new Map<string, string>();
    // Miembros con registro en equipo_tier2 (tierBase), incluso si el mes
    // cerraron en Tier 1: sus horas tier2_horas_aprobadas siguen siendo suyas.
    members.filter((m) => (m.tierBase ?? m.tier) === 2).forEach((m) => {
      if (m.tier2_horas_aprobadas) map.set(m.nombre, m.tier2_horas_aprobadas);
    });
    return map;
  }, [members]);

  const ajustesMap = useMemo(() => {
    const map = new Map<string, any>();
    ajustes.forEach((a) => map.set(normalizarNombre(a.nombre), a));
    return map;
  }, [ajustes]);

  // Supervisores únicos
  const supervisors = useMemo(() => {
    const sups = new Set<string>();
    members.forEach((m) => {
      if (m.supervisor) sups.add(m.supervisor);
    });
    return Array.from(sups).sort();
  }, [members]);

  // Calcular nómina
  const invoiceRows = useMemo((): InvoiceRow[] => {
    return members.map((member) => {
      const nombre = member.nombre;
      const tier = member.tier ?? 1;
      const horasMes = getHorasMes(member);
      const enRacha = false; // Simplificado

      let pago = calcPago(horasMes, enRacha, tier);

      // Ajustes manuales
      const ajuste = ajustesMap.get(normalizarNombre(nombre));
      let ajusteHoras = 0;
      let ajusteDolares = 0;
      let ajusteConcepto = "";
      let ajusteMonto = 0;

      if (ajuste) {
        const parseHoras = (v: any) => {
          if (!v) return 0;
          const n = parseFloat(String(v).trim().replace(",", "."));
          return isFinite(n) ? n : 0;
        };
        ajusteHoras = parseHoras(ajuste.ajuste_manual_monto);
        ajusteDolares = Number(ajuste.ajuste_manual_dolares) || 0;
        ajusteConcepto = ajuste.ajuste_manual_concepto || "";
        let pagoAjustado = calcPago(horasMes + ajusteHoras, enRacha, tier);
        if (ajusteDolares > 0) {
          pagoAjustado = {
            ...pagoAjustado,
            pagoTotal: pagoAjustado.pagoTotal + ajusteDolares,
          };
        }
        ajusteMonto = pagoAjustado.pagoTotal - pago.pagoTotal;
        pago = pagoAjustado;
      }

      // Campos derivados
      // Contactos/contrato: se resuelven desde el registro del roster al que
      // pertenece la persona (tierBase), no desde el tier efectivo del mes —
      // un Tier 2 Pro/Elite o un Tier 2 degradado conserva sus datos tier2.
      const tierBase = member.tierBase ?? tier;
      const binanceId = member.binance_id || member.binanceId || (tierBase === 2 ? member.tier2_binance_id || member.tier2_binanceId : "") || "";
      const whatsapp = member.whatsapp || member.telefono || member.phone || (tierBase === 2 ? member.tier2_whatsapp || member.tier2_telefono : "") || "";
      const tipoContrato = member.tipo_contrato || member.contract_type || (member.flag === "comercial" ? "Comercial" : member.flag === "residencial" ? "Residencial" : "") || (tierBase === 2 ? member.tier2_tipo_contrato || member.tier2_contract_type : "") || "";

      const hasMissing = !binanceId || !whatsapp || !tipoContrato;

      const rango = member.tierRango ?? "base";
      return {
        binanceId: binanceId || `⚠️ FALTA: Agregar binance_id a ${tierBase === 2 ? "equipo_tier2" : "equipo_empowerlink"} para "${nombre}"`,
        amountToBePaid: Number(pago.pagoTotal.toFixed(2)),
        horasMes: Number(horasMes.toFixed(2)),
        tier:
          tier === 2
            ? rango === "elite"
              ? "Tier 2 Elite"
              : rango === "pro"
              ? "Tier 2 Pro"
              : "Tier 2"
            : tier === 0
            ? "Tier 0"
            : "Tier 1",
        nombreCompleto: nombre,
        email: member.email || "",
        whatsapp: whatsapp || `⚠️ FALTA: Agregar whatsapp/telefono a ${tierBase === 2 ? "equipo_tier2" : "equipo_empowerlink"} para "${nombre}"`,
        tipoContrato: tipoContrato || `⚠️ FALTA: Agregar tipo_contrato a ${tierBase === 2 ? "equipo_tier2" : "equipo_empowerlink"} para "${nombre}"`,
        supervisor: member.supervisor || "—",
        metaAlcanzada: pago.metaAlcanzada,
        tarifaEfectiva: Number(pago.tarifaEfectiva.toFixed(4)),
        pagoBase: Number(pago.pagoBase.toFixed(2)),
        pagoExcedente: Number(pago.pagoExcedente.toFixed(2)),
        ajusteHoras: Number(ajusteHoras.toFixed(2)),
        ajusteDolares: Number(ajusteDolares.toFixed(2)),
        ajusteConcepto,
        ajusteMonto: Number(ajusteMonto.toFixed(2)),
        missingFields: [
          !binanceId && "binance_id",
          !whatsapp && "whatsapp",
          !tipoContrato && "tipo_contrato",
        ].filter(Boolean).join(", ") || "✅ Completo",
        hasMissingFields: hasMissing,
        rawMember: member,
      };
    });
  }, [members, monthlyHoursMap, tier2HorasMap, ajustesMap]);

  // Filtrar y ordenar
  const filteredRows = useMemo(() => {
    let rows = [...invoiceRows];

    // Search
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      rows = rows.filter(
        (r) =>
          r.nombreCompleto.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.supervisor.toLowerCase().includes(q) ||
          r.tipoContrato.toLowerCase().includes(q)
      );
    }

    // Tier filter (familia exacta: un Tier 2 Pro/Elite cuenta como Tier 2 y
    // un Tier 0 NO entra en "Solo Tier 1").
    if (tierFilter !== "all") {
      const familia = tierFilter === "2" ? /^Tier 2\b/ : tierFilter === "0" ? /^Tier 0\b/ : /^Tier 1\b/;
      rows = rows.filter((r) => familia.test(r.tier));
    }

    // Contract filter
    if (contractFilter !== "all") {
      rows = rows.filter((r) => r.tipoContrato.toLowerCase().includes(contractFilter));
    }

    // Supervisor filter
    if (supervisorFilter !== "all") {
      rows = rows.filter((r) => r.supervisor === supervisorFilter);
    }

    // Missing only
    if (showMissingOnly) {
      rows = rows.filter((r) => r.hasMissingFields);
    }

    // Sort
    rows.sort((a, b) => {
      let valA: any = a[sortField];
      let valB: any = b[sortField];
      if (typeof valA === "string") {
        valA = valA.toLowerCase();
        valB = valB.toLowerCase();
      }
      if (valA < valB) return sortDirection === "asc" ? -1 : 1;
      if (valA > valB) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });

    return rows;
  }, [invoiceRows, searchQuery, tierFilter, contractFilter, supervisorFilter, showMissingOnly, sortField, sortDirection]);

  // Totales
  const totals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => ({
        totalPago: acc.totalPago + r.amountToBePaid,
        totalHoras: acc.totalHoras + r.horasMes,
        totalBase: acc.totalBase + r.pagoBase,
        totalExcedente: acc.totalExcedente + r.pagoExcedente,
        totalAjuste: acc.totalAjuste + r.ajusteMonto,
        count: acc.count + 1,
        tier1Count: acc.tier1Count + (r.tier === "Tier 1" ? 1 : 0),
        tier2Count: acc.tier2Count + (r.tier === "Tier 2" ? 1 : 0),
        comercialCount: acc.comercialCount + (r.tipoContrato.toLowerCase().includes("comercial") ? 1 : 0),
        residencialCount: acc.residencialCount + (r.tipoContrato.toLowerCase().includes("residencial") ? 1 : 0),
        missingCount: acc.missingCount + (r.hasMissingFields ? 1 : 0),
      }),
      { totalPago: 0, totalHoras: 0, totalBase: 0, totalExcedente: 0, totalAjuste: 0, count: 0, tier1Count: 0, tier2Count: 0, comercialCount: 0, residencialCount: 0, missingCount: 0 }
    );
  }, [filteredRows]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const exportCSV = () => {
    const headers = [
      "Binance ID",
      "AMOUNT TO BE PAID",
      "Horas Mes",
      "Tier",
      "Nombre Completo",
      "Email",
      "WhatsApp",
      "Tipo Contrato",
      "Supervisor",
      "Meta Alcanzada",
      "Tarifa Efectiva",
      "Pago Base",
      "Pago Excedente",
      "Ajuste Horas",
      "Ajuste Concepto",
      "Ajuste Monto",
      "Campos Faltantes",
    ];
    const rows = filteredRows.map((r) => [
      r.binanceId,
      r.amountToBePaid,
      r.horasMes,
      r.tier,
      r.nombreCompleto,
      r.email,
      r.whatsapp,
      r.tipoContrato,
      r.supervisor,
      r.metaAlcanzada ? "SÍ" : "NO",
      r.tarifaEfectiva,
      r.pagoBase,
      r.pagoExcedente,
      r.ajusteHoras,
      r.ajusteDolares,
      r.ajusteConcepto,
      r.ajusteMonto,
      r.missingFields,
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `nomina-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F9FF] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-600 font-medium">Cargando nómina...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F6F9FF] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl border border-red-200 p-6 max-w-md text-center shadow-lg">
          <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-red-800 mb-2">Error cargando datos</h2>
          <p className="text-sm text-red-600 mb-4">{error}</p>
          <button onClick={loadData} className="px-4 py-2 bg-red-600 text-white rounded-full text-sm font-bold hover:bg-red-700">
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F9FF] pb-8">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-blue-100 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200 p-1 flex items-center justify-center shadow-xs">
                <DollarSign className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <h1 className="text-base font-black tracking-tight text-slate-900 leading-none">Portal de Nómina</h1>
                <span className="text-[10px] font-bold text-blue-600">Comunidad ByP · Cálculo automático Tier 1 & Tier 2</span>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button onClick={exportCSV} className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white text-xs font-bold rounded-full hover:bg-green-700 transition-colors shadow-xs">
                <Download className="w-3.5 h-3.5" />
                Exportar CSV
              </button>
              <button onClick={loadData} className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-full hover:bg-blue-700 transition-colors shadow-xs">
                <Users className="w-3.5 h-3.5" />
                Recargar
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Stats Bar */}
      <div className="max-w-7xl mx-auto px-4 py-3">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
          <StatCard label="Total a Pagar" value={formatCurrency(totals.totalPago)} icon={<DollarSign className="w-4 h-4 text-green-600" />} />
          <StatCard label="Total Horas" value={totals.totalHoras.toFixed(1)} icon={<Users className="w-4 h-4 text-blue-600" />} />
          <StatCard label="Tier 1" value={totals.tier1Count} icon={<Building2 className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Tier 2" value={totals.tier2Count} icon={<Building2 className="w-4 h-4 text-emerald-600" />} />
          <StatCard label="Comercial" value={totals.comercialCount} icon={<UserCog className="w-4 h-4 text-purple-600" />} />
          <StatCard label="Residencial" value={totals.residencialCount} icon={<Building2 className="w-4 h-4 text-sky-600" />} />
          <StatCard label="Faltantes" value={totals.missingCount} icon={<AlertTriangle className="w-4 h-4 text-red-600" />} />
        </div>
      </div>

      {/* Filters */}
      <div className="max-w-7xl mx-auto px-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <Filter className="w-4 h-4 text-blue-600" />
              Filtros
            </h3>
            <button onClick={() => setShowFilters(!showFilters)} className="text-xs text-slate-500 hover:text-slate-700 flex items-center gap-1">
              {showFilters ? "Ocultar" : "Mostrar"} <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFilters ? "rotate-180" : ""}`} />
            </button>
          </div>

          {showFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar nombre, email, supervisor..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-full pl-8 pr-8 py-1.5 text-xs font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-300/40 focus:border-blue-300"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Tier Filter */}
              <FilterSelect
                label="Tier"
                value={tierFilter}
                onChange={(v) => setTierFilter(v as TierFilter)}
                options={[
                  { value: "all", label: "Todos" },
                  { value: "0", label: "Solo Tier 0" },
                  { value: "1", label: "Solo Tier 1" },
                  { value: "2", label: "Solo Tier 2" },
                ]}
              />

              {/* Contract Filter */}
              <FilterSelect
                label="Contrato"
                value={contractFilter}
                onChange={(v) => setContractFilter(v as ContractFilter)}
                options={[
                  { value: "all", label: "Todos" },
                  { value: "comercial", label: "Solo Comercial" },
                  { value: "residencial", label: "Solo Residencial" },
                ]}
              />

              {/* Supervisor Filter */}
              <FilterSelect
                label="Supervisor"
                value={supervisorFilter}
                onChange={setSupervisorFilter}
                options={[{ value: "all", label: "Todos" }, ...supervisors.map((s) => ({ value: s, label: s }))]}
              />

              {/* Missing Only */}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showMissingOnly}
                  onChange={(e) => setShowMissingOnly(e.target.checked)}
                  className="w-4 h-4 text-blue-600 border-slate-300 rounded focus:ring-blue-500"
                />
                <span className="text-xs font-medium text-slate-700">Solo con campos faltantes</span>
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="max-w-7xl mx-auto px-4 py-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  {[
                    { key: "nombreCompleto", label: "Nombre" },
                    { key: "tier", label: "Tier" },
                    { key: "horasMes", label: "Horas" },
                    { key: "amountToBePaid", label: "A Pagar" },
                    { key: "tarifaEfectiva", label: "Tarifa/h" },
                    { key: "tipoContrato", label: "Contrato" },
                    { key: "supervisor", label: "Supervisor" },
                    { key: "binanceId", label: "Binance ID" },
                    { key: "whatsapp", label: "WhatsApp" },
                    { key: "email", label: "Email" },
                    { key: "metaAlcanzada", label: "Meta" },
                    { key: "pagoBase", label: "Base" },
                    { key: "pagoExcedente", label: "Excedente" },
                    { key: "ajusteHoras", label: "Ajuste H" },
                    { key: "ajusteMonto", label: "Ajuste $" },
                    { key: "missingFields", label: "Faltantes" },
                  ].map((col) => (
                    <th
                      key={col.key}
                      className="px-3 py-2 text-left font-bold text-slate-600 uppercase tracking-wider cursor-pointer hover:bg-slate-100 select-none"
                      onClick={() => handleSort(col.key as SortField)}
                    >
                      <div className="flex items-center gap-1">
                        {col.label}
                        {sortField === col.key && (
                          <span className="text-[9px]">{sortDirection === "asc" ? "↑" : "↓"}</span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={16} className="px-4 py-8 text-center text-slate-500">
                      No hay agentes que coincidan con los filtros
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, idx) => (
                    <tr key={row.nombreCompleto} className={`${row.hasMissingFields ? "bg-red-50/50" : idx % 2 === 0 ? "bg-slate-50/50" : "bg-white"} hover:bg-blue-50/50 transition-colors`}>
                      <td className="px-3 py-2 font-medium text-slate-800">{row.nombreCompleto}</td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold ${row.tier === "Tier 2" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                          {row.tier}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-700">{row.horasMes.toFixed(1)}</td>
                      <td className="px-3 py-2 font-bold text-green-700">{formatCurrency(row.amountToBePaid)}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">${row.tarifaEfectiva.toFixed(4)}</td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold ${row.tipoContrato.toLowerCase().includes("comercial") ? "bg-purple-100 text-purple-700" : row.tipoContrato.toLowerCase().includes("residencial") ? "bg-sky-100 text-sky-700" : "bg-slate-100 text-slate-600"}`}>
                          {row.tipoContrato}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{row.supervisor}</td>
                      <td className="px-3 py-2 font-mono text-xs text-slate-700 max-w-[120px] truncate">{row.binanceId}</td>
                      <td className="px-3 py-2 font-mono text-xs text-slate-700 max-w-[120px] truncate">{row.whatsapp}</td>
                      <td className="px-3 py-2 text-slate-600 max-w-[150px] truncate">{row.email}</td>
                      <td className="px-3 py-2 text-center">
                        {row.metaAlcanzada ? (
                          <CheckCircle className="w-4 h-4 text-green-600 mx-auto" />
                        ) : (
                          <span className="text-[9px] text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-600">{formatCurrency(row.pagoBase)}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">{formatCurrency(row.pagoExcedente)}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">{row.ajusteHoras > 0 ? "+" + row.ajusteHoras.toFixed(1) : "—"}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">{row.ajusteMonto !== 0 ? (row.ajusteMonto > 0 ? "+" : "") + formatCurrency(row.ajusteMonto) : "—"}</td>
                      <td className="px-3 py-2">
                        <span className={`text-[9px] ${row.hasMissingFields ? "text-red-600" : "text-green-600"}`}>
                          {row.missingFields}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-700">
                <tr>
                  <td className="px-3 py-2">TOTAL ({totals.count})</td>
                  <td className="px-3 py-2"></td>
                  <td className="px-3 py-2 font-mono">{totals.totalHoras.toFixed(1)}</td>
                  <td className="px-3 py-2 text-green-700">{formatCurrency(totals.totalPago)}</td>
                  <td className="px-3 py-2"></td>
                  <td className="px-3 py-2">T1: {totals.tier1Count} · T2: {totals.tier2Count}</td>
                  <td className="px-3 py-2">C: {totals.comercialCount} · R: {totals.residencialCount}</td>
                  <td className="px-3 py-2" colSpan={7}></td>
                  <td className="px-3 py-2 font-mono">{formatCurrency(totals.totalBase)}</td>
                  <td className="px-3 py-2 font-mono">{formatCurrency(totals.totalExcedente)}</td>
                  <td className="px-3 py-2"></td>
                  <td className="px-3 py-2 font-mono">{totals.totalAjuste !== 0 ? (totals.totalAjuste > 0 ? "+" : "") + formatCurrency(totals.totalAjuste) : "—"}</td>
                  <td className="px-3 py-2 text-red-600">{totals.missingCount} incompletos</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon }: { label: string; value: string | number; icon: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
      <div className="flex items-center gap-2 mb-1">
        {icon}
        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">{label}</span>
      </div>
      <div className="text-lg font-black text-slate-900">{value}</div>
    </div>
  );
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div>
      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1 block">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-300/40 focus:border-blue-300"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}