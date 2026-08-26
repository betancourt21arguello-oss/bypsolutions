"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Prospect } from "@/db/schema";
import { ETAPAS, ETAPA_STYLE, usd } from "@/lib/comision";
import { INDUSTRIAS } from "@/lib/contenido";
import { Badge, Card, Stat } from "@/components/ui";

type NotasMap = Record<number, { id: number; cuerpo: string; createdAt: string }[]>;

const inputCls =
  "w-full rounded-lg border border-[#1b2531] bg-black/40 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-600 focus:border-lime-400/60";

export default function Pipeline() {
  const [rows, setRows] = useState<Prospect[]>([]);
  const [notas, setNotas] = useState<NotasMap>({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [notaActual, setNotaActual] = useState<Record<number, string>>({});

  const [form, setForm] = useState({
    tipo: "B2C",
    nombre: "",
    contacto: "",
    zona: "",
    industria: "",
    empleados: 10,
    horasEstimadas: 100,
    tieneHardware: true,
    notas: "",
  });

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const res = await fetch("/api/prospects", { cache: "no-store" });
      const data = await res.json();
      setRows(data.prospects ?? []);
      setNotas(data.notas ?? {});
      setError("");
    } catch {
      setError("No se pudo cargar la bitácora.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/prospects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? "Error al guardar");
      return;
    }
    setForm({ ...form, nombre: "", contacto: "", zona: "", notas: "" });
    setAbierto(false);
    await cargar();
  }

  async function actualizar(id: number, patch: Record<string, unknown>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } as Prospect : r)));
    await fetch(`/api/prospects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    await cargar();
  }

  async function eliminar(id: number) {
    setRows((prev) => prev.filter((r) => r.id !== id));
    await fetch(`/api/prospects/${id}`, { method: "DELETE" });
  }

  async function agregarNota(id: number) {
    const nota = (notaActual[id] ?? "").trim();
    if (!nota) return;
    setNotaActual((p) => ({ ...p, [id]: "" }));
    await fetch(`/api/prospects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nota }),
    });
    await cargar();
  }

  const resumen = useMemo(() => {
    const cerrados = rows.filter((r) => r.etapa === "CERRADO");
    const activos = rows.filter((r) => !["CERRADO", "PERDIDO"].includes(r.etapa));
    const mensual = cerrados.reduce((a, r) => a + Number(r.comisionEstimada), 0);
    const pipeline = activos.reduce((a, r) => a + Number(r.comisionEstimada), 0);
    const horas = rows
      .filter((r) => r.etapa !== "PERDIDO")
      .reduce(
        (a, r) => a + r.horasEstimadas * (r.tipo === "B2B" ? Math.max(1, r.empleados) : 1),
        0,
      );
    return { cerrados: cerrados.length, mensual, pipeline, horas, activos: activos.length };
  }, [rows]);

  const previewComision =
    form.tipo === "B2C"
      ? form.horasEstimadas * 0.15
      : form.horasEstimadas * Math.max(1, form.empleados) * 0.5;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Comisión mensual cerrada" value={usd(resumen.mensual)} sub={`${resumen.cerrados} negocios/agentes activados`} />
        <Stat label="Pipeline potencial / mes" value={usd(resumen.pipeline)} sub="si todo lo abierto cierra" tone="sky" />
        <Stat label="Horas en juego" value={`${resumen.horas.toLocaleString("en-US")} h`} sub="estimadas en cartera" tone="amber" />
        <Stat label="Prospectos activos" value={String(resumen.activos)} sub="sin cerrar ni perder" />
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] tape acid">Nuevo registro</p>
            <p className="mt-1 text-sm text-slate-400">
              Todo lo que no registras, se pierde. Carga cada contacto el mismo día.
            </p>
          </div>
          <button
            onClick={() => setAbierto((v) => !v)}
            className="rounded bg-acid px-4 py-2 text-[11px] font-bold tape text-black"
          >
            {abierto ? "Cerrar formulario" : "+ Registrar contacto"}
          </button>
        </div>

        {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}

        {abierto && (
          <form onSubmit={crear} className="mt-5 space-y-4">
            <div className="flex gap-2">
              {["B2C", "B2B"].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setForm({ ...form, tipo: t })}
                  className={`rounded border px-4 py-2 text-[11px] tape ${
                    form.tipo === t
                      ? "border-lime-400 bg-lime-400/15 text-lime-300"
                      : "border-[#1b2531] text-slate-400"
                  }`}
                >
                  {t === "B2C" ? "B2C · Agente POV" : "B2B · Negocio"}
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                className={inputCls}
                placeholder={form.tipo === "B2C" ? "Nombre del agente *" : "Nombre del negocio *"}
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                required
              />
              <input
                className={inputCls}
                placeholder="WhatsApp / teléfono"
                value={form.contacto}
                onChange={(e) => setForm({ ...form, contacto: e.target.value })}
              />
              <input
                className={inputCls}
                placeholder="Zona / dirección"
                value={form.zona}
                onChange={(e) => setForm({ ...form, zona: e.target.value })}
              />
              {form.tipo === "B2B" ? (
                <select
                  className={inputCls}
                  value={form.industria}
                  onChange={(e) => setForm({ ...form, industria: e.target.value })}
                >
                  <option value="">Industria / sector…</option>
                  {INDUSTRIAS.map((i) => (
                    <option key={i.n} value={i.nombre}>
                      {i.nombre}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className={inputCls}
                  placeholder="Modelo de teléfono (iPhone 12+ / S22+ / Pixel 6+)"
                  value={form.industria}
                  onChange={(e) => setForm({ ...form, industria: e.target.value })}
                />
              )}
              {form.tipo === "B2B" && (
                <label className="block">
                  <span className="text-[10px] tape text-slate-500">Empleados que graban</span>
                  <input
                    type="number"
                    min={1}
                    className={inputCls}
                    value={form.empleados}
                    onChange={(e) => setForm({ ...form, empleados: Number(e.target.value) })}
                  />
                </label>
              )}
              <label className="block">
                <span className="text-[10px] tape text-slate-500">Horas estimadas por {form.tipo === "B2C" ? "agente" : "empleado"}</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  className={inputCls}
                  value={form.horasEstimadas}
                  onChange={(e) => setForm({ ...form, horasEstimadas: Number(e.target.value) })}
                />
              </label>
              <textarea
                className={`${inputCls} sm:col-span-2`}
                rows={2}
                placeholder="Notas: qué dijo, qué falta, próximo paso"
                value={form.notas}
                onChange={(e) => setForm({ ...form, notas: e.target.value })}
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-400">
              <input
                type="checkbox"
                checked={form.tieneHardware}
                onChange={(e) => setForm({ ...form, tieneHardware: e.target.checked })}
                className="h-4 w-4 accent-lime-400"
              />
              Pasó el filtro de hardware / entorno
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="rounded bg-acid px-5 py-2 text-[11px] font-bold tape text-black"
              >
                Guardar en bitácora
              </button>
              <span className="text-xs text-slate-400">
                Comisión estimada si cierra:{" "}
                <strong className="acid">{usd(previewComision)}</strong> / mes
              </span>
            </div>
          </form>
        )}
      </Card>

      {cargando ? (
        <p className="text-xs tape text-slate-500">Cargando bitácora…</p>
      ) : (
        <div className="space-y-3">
          {rows.length === 0 && (
            <Card>
              <p className="text-sm text-slate-400">
                Bitácora vacía. Registra tu primer contacto del día.
              </p>
            </Card>
          )}

          {rows.map((r) => (
            <div key={r.id} className="panel rounded-xl p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-[220px]">
                  <div className="flex items-center gap-2">
                    <Badge tone={r.tipo === "B2B" ? "sky" : "acid"}>{r.tipo}</Badge>
                    <h3 className="text-sm font-semibold text-white">{r.nombre}</h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {[r.contacto, r.zona, r.industria].filter(Boolean).join(" · ") || "Sin datos de contacto"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] tape text-slate-500">Comisión / mes</p>
                  <p className="text-lg font-bold tabular-nums acid">
                    {usd(Number(r.comisionEstimada))}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  value={r.etapa}
                  onChange={(e) => actualizar(r.id, { etapa: e.target.value })}
                  className={`rounded border bg-black/40 px-3 py-1.5 text-[11px] tape ${
                    ETAPA_STYLE[r.etapa] ?? "border-[#1b2531] text-slate-300"
                  }`}
                >
                  {ETAPAS.map((e) => (
                    <option key={e} value={e}>
                      {e}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-slate-500">
                  {r.tipo === "B2C"
                    ? `${r.horasEstimadas} h estimadas`
                    : `${r.empleados} empleados × ${r.horasEstimadas} h`}
                </span>
                <span
                  className={`rounded border px-2 py-1 text-[10px] tape ${
                    r.tieneHardware
                      ? "border-lime-400/40 text-lime-300"
                      : "border-rose-500/40 text-rose-300"
                  }`}
                >
                  {r.tieneHardware ? "Hardware OK" : "Falta filtro"}
                </span>
                <button
                  onClick={() => eliminar(r.id)}
                  className="ml-auto text-[10px] tape text-slate-500 hover:text-rose-400"
                >
                  Eliminar
                </button>
              </div>

              {r.notas && <p className="mt-3 text-xs text-slate-400">📝 {r.notas}</p>}

              {notas[r.id]?.length > 0 && (
                <ul className="mt-2 space-y-1 border-l border-[#1b2531] pl-3">
                  {notas[r.id].map((n) => (
                    <li key={n.id} className="text-[11px] text-slate-500">
                      <span className="text-slate-600">
                        {new Date(n.createdAt).toLocaleDateString("es-VE")}
                      </span>{" "}
                      · {n.cuerpo}
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-3 flex gap-2">
                <input
                  className={inputCls}
                  placeholder="Registrar visita / llamada…"
                  value={notaActual[r.id] ?? ""}
                  onChange={(e) => setNotaActual({ ...notaActual, [r.id]: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void agregarNota(r.id);
                  }}
                />
                <button
                  onClick={() => agregarNota(r.id)}
                  className="shrink-0 rounded border border-[#1b2531] px-3 py-2 text-[10px] tape text-slate-300 hover:border-lime-400/50 hover:text-lime-300"
                >
                  Añadir
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
