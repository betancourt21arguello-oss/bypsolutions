"use client";

import { useMemo, useState } from "react";
import { TARIFAS, num, usd, mesEstable } from "@/lib/comision";
import { Card, Stat } from "@/components/ui";

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-[11px] tape text-slate-400">
        <span>{label}</span>
        <span className="acid tabular-nums">
          {value}
          {suffix}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-lime-400"
      />
    </label>
  );
}

export default function CalculadoraVendedor() {
  const [agentes, setAgentes] = useState(20);
  const [horasAgente, setHorasAgente] = useState(100);
  const [negocios, setNegocios] = useState(2);
  const [empleados, setEmpleados] = useState(10);
  const [horasEmpleado, setHorasEmpleado] = useState(100);
  const [retencion, setRetencion] = useState(85);

  const b2c = useMemo(() => mesEstable(agentes, "B2C", horasAgente), [agentes, horasAgente]);
  const b2b = useMemo(
    () => mesEstable(negocios, "B2B", horasEmpleado, empleados),
    [negocios, horasEmpleado, empleados],
  );

  const b2cReal = b2c.pago * (retencion / 100);
  const b2bReal = b2b.pago * (retencion / 100);
  const total = b2cReal + b2bReal;
  const horasTotales = Math.round(b2c.horas * (retencion / 100) + b2b.horas * (retencion / 100));
  const anual = total * 12;
  const porDiaLaboral = total / 26;

  const escenariosB2C = [10, 20, 35, 50, 80].map((n) => ({
    n,
    pago: mesEstable(n, "B2C", 100).pago,
  }));
  const escenariosB2B = [1, 2, 5, 10].map((n) => ({
    n,
    pago: mesEstable(n, "B2B", 100, 10).pago,
  }));

  return (
    <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
      <Card>
        <p className="text-[10px] tape acid">Panel de control · mueve y ve tu cheque</p>
        <div className="mt-5 space-y-5">
          <div className="space-y-4 rounded-lg border border-lime-400/20 bg-lime-400/[0.04] p-4">
            <p className="text-[10px] tape text-lime-300">Cartera B2C · agentes POV · $0.15/h</p>
            <Slider label="Agentes activos" value={agentes} min={0} max={100} onChange={setAgentes} />
            <Slider
              label="Horas aprobadas por agente"
              value={horasAgente}
              min={0}
              max={160}
              step={5}
              suffix="h"
              onChange={setHorasAgente}
            />
          </div>

          <div className="space-y-4 rounded-lg border border-sky-400/20 bg-sky-400/[0.04] p-4">
            <p className="text-[10px] tape text-sky-300">
              Cartera B2B · negocios · $0.50/h por empleado
            </p>
            <Slider label="Negocios cerrados" value={negocios} min={0} max={20} onChange={setNegocios} />
            <Slider
              label="Empleados grabando por negocio"
              value={empleados}
              min={1}
              max={40}
              onChange={setEmpleados}
            />
            <Slider
              label="Horas por empleado"
              value={horasEmpleado}
              min={0}
              max={160}
              step={5}
              suffix="h"
              onChange={setHorasEmpleado}
            />
          </div>

          <Slider
            label="Retención real de horas (conservador)"
            value={retencion}
            min={50}
            max={100}
            suffix="%"
            onChange={setRetencion}
          />
          <p className="text-xs text-slate-500">
            La retención descuenta agentes que se retiran o clips rechazados. Vender sin cuidar la
            cartera es regalar dinero.
          </p>
        </div>
      </Card>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Comisión B2C / mes" value={usd(b2cReal)} sub={`${num(b2c.horas)} h × $${TARIFAS.B2C_POR_HORA}`} />
          <Stat label="Comisión B2B / mes" value={usd(b2bReal)} sub={`${num(b2b.horas)} h × $${TARIFAS.B2B_POR_HORA}`} tone="sky" />
          <Stat label="Horas aprobadas totales" value={`${num(horasTotales)} h`} sub="mes cerrado" tone="amber" />
          <Stat label="Equivalente diario" value={usd(porDiaLaboral)} sub="26 días laborados" tone="amber" />
        </div>

        <div className="panel scan relative overflow-hidden rounded-xl p-5">
          <p className="text-[10px] tape text-slate-500">Potencial mensual residual</p>
          <p className="mt-1 text-5xl font-black tabular-nums acid">{usd(total)}</p>
          <p className="mt-2 text-xs text-slate-400">
            Cada mes que tu cartera produce. {usd(anual)} al año con la misma cartera.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Card className="!p-4">
            <p className="text-[10px] tape text-lime-300">Escalera B2C (100 h/agente)</p>
            <ul className="mt-3 space-y-1.5 text-xs tabular-nums">
              {escenariosB2C.map((e) => (
                <li key={e.n} className="flex justify-between border-b border-[#131b24] pb-1">
                  <span className="text-slate-400">{e.n} agentes</span>
                  <span className="text-white">{usd(e.pago)}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="!p-4">
            <p className="text-[10px] tape text-sky-300">Escalera B2B (10 emp. × 100 h)</p>
            <ul className="mt-3 space-y-1.5 text-xs tabular-nums">
              {escenariosB2B.map((e) => (
                <li key={e.n} className="flex justify-between border-b border-[#131b24] pb-1">
                  <span className="text-slate-400">{e.n} negocios</span>
                  <span className="text-white">{usd(e.pago)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="rounded-xl border border-amber-400/30 bg-amber-400/[0.06] p-4 text-sm text-amber-200">
          <p className="text-[10px] tape text-amber-300">La cuenta que debe doler</p>
          <p className="mt-2">
            1 hora B2B = <strong>{(TARIFAS.B2B_POR_HORA / TARIFAS.B2C_POR_HORA).toFixed(2)} horas B2C</strong>.
            Un negocio de 10 empleados a 100 h equivale a{" "}
            <strong>
              {usd(mesEstable(1, "B2B", 100, 10).pago / TARIFAS.B2C_POR_HORA / 100, 0)} agentes B2C
            </strong>{" "}
            completando su meta. Prioriza B2B, llena el resto con B2C.
          </p>
        </div>
      </div>
    </div>
  );
}
