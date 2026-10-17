interface SparklineProps {
  datos: { fecha: string; horas: number }[];
  width?: number;
  height?: number;
  color?: string;
}

export default function Sparkline({
  datos,
  width = 200,
  height = 40,
  color = "#2563eb",
}: SparklineProps) {
  if (datos.length === 0) {
    return (
      <div className="w-full h-10 flex items-center justify-center text-[10px] text-slate-400 italic">
        Sin datos
      </div>
    );
  }

  const maxHoras = Math.max(...datos.map((d) => d.horas), 0.01);
  const minHoras = Math.min(...datos.map((d) => d.horas), 0);

  const puntos = datos.map((d, i) => {
    const x = (i / Math.max(datos.length - 1, 1)) * 100;
    const y =
      maxHoras === minHoras
        ? 50
        : 100 - ((d.horas - minHoras) / (maxHoras - minHoras)) * 100;
    return { x, y, valor: d.horas, fecha: d.fecha };
  });

  const pathD = puntos
    .map((p, i) => {
      const prev = puntos[i - 1];
      const cx1 = prev ? prev.x + (p.x - prev.x) * 0.35 : p.x;
      const cy1 = prev ? prev.y : p.y;
      const cx2 = p.x - (p.x - (prev ? prev.x : p.x)) * 0.35;
      const cy2 = p.y;
      return i === 0 ? `M ${p.x} ${p.y}` : `C ${cx1} ${cy1} ${cx2} ${cy2} ${p.x} ${p.y}`;
    })
    .join(" ");

  const areaPoints = [
    { x: 0, y: 100 },
    ...puntos,
    { x: puntos[puntos.length - 1].x, y: 100 },
  ];
  const areaD = areaPoints
    .map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`))
    .join(" ") + " Z";

  const ultimo = puntos[puntos.length - 1];
  const primero = puntos[0];

  return (
    <div className="w-full h-10 flex flex-col gap-1">
      <svg
        width={width}
        height={height}
        className="block w-full h-full"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="grad-spark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d={areaD}
          fill="url(#grad-spark)"
          className="transition-all duration-300"
        />
        <path
          d={pathD}
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="transition-all duration-300"
        />
        {puntos.map((p) => (
          <circle
            key={p.fecha}
            cx={p.x}
            cy={p.y}
            r={2}
            fill={color}
            className="transition-all duration-300"
          />
        ))}
        <circle
          cx={ultimo.x}
          cy={ultimo.y}
          r={3.5}
          fill="#ffffff"
          stroke={color}
          strokeWidth="2"
        />
      </svg>
      <div className="flex justify-between text-[9px] font-mono font-bold text-slate-500">
        <span>{primero.valor.toFixed(1)}h</span>
        <span>{ultimo.valor.toFixed(1)}h</span>
      </div>
    </div>
  );
}
