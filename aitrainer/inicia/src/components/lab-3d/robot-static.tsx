/**
 * Fallback estático (SVG) del laboratorio: sin WebGL, equipo de gama baja o
 * prefers-reduced-motion. No carga Three.js. Mismas props que la escena 3D.
 */
import type { SceneProps } from "./robot-scene";

export default function RobotStatic({ color, accesorio, partes, portal }: SceneProps) {
  const on = (v: boolean) => (v ? 1 : 0.18);
  return (
    <svg viewBox="-160 -170 320 340" className="h-full w-full" aria-hidden="true" role="presentation">
      {portal && (
        <g fill="none" stroke="#22D3EE" strokeOpacity="0.5" strokeWidth="1.5">
          <circle cx="0" cy="-10" r="130" />
          <circle cx="0" cy="-10" r="112" />
        </g>
      )}
      {accesorio === "halo" && <ellipse cx="0" cy="-118" rx="58" ry="10" fill="none" stroke={color} strokeWidth="4" />}
      {accesorio === "drones" && (
        <g fill={color}>
          <circle cx="-118" cy="-80" r="8" />
          <circle cx="118" cy="-80" r="8" />
        </g>
      )}
      {/* Brazos y piernas */}
      <g fill="#1E293B">
        <rect x="-106" y="-30" width="24" height="110" rx="12" />
        <rect x="82" y="-30" width="24" height="110" rx="12" />
        <rect x="-44" y="80" width="26" height="90" rx="12" />
        <rect x="18" y="80" width="26" height="90" rx="12" />
      </g>
      {accesorio === "cuchillas" && (
        <g fill="#CBD5E1">
          <rect x="-150" y="72" width="70" height="8" rx="3" />
          <rect x="80" y="72" width="70" height="8" rx="3" />
        </g>
      )}
      {/* Anillos de encaje en brazos */}
      <g fill="none" stroke="#FDE68A" strokeWidth="5" opacity={on(partes.brazos)}>
        <circle cx="-94" cy="50" r="14" />
        <circle cx="94" cy="50" r="14" />
      </g>
      {/* Torso y cabeza */}
      <rect x="-62" y="-70" width="124" height="150" rx="50" fill={color} />
      <rect x="-40" y="-40" width="80" height="50" rx="10" fill="#1E293B" />
      <circle cx="0" cy="-15" r="14" fill="#FFFFFF" opacity={on(partes.nucleo)} />
      <rect x="-30" y="-50" width="60" height="26" rx="6" fill="#1E293B" />
      <circle cx="0" cy="-120" r="50" fill={color} />
      <rect x="-34" y="-128" width="68" height="18" rx="6" fill="#0F172A" opacity={on(partes.visor)} />
      <rect x="-30" y="-128" width="60" height="18" rx="6" fill="#22D3EE" opacity={partes.visor ? 0.7 : 0} />
      {/* Batería y base */}
      <rect x="-20" y="-20" width="40" height="30" rx="6" fill="#34D399" opacity={on(partes.bateria)} />
      <ellipse cx="0" cy="168" rx="120" ry="14" fill="#1E293B" />
      <ellipse cx="0" cy="168" rx="118" ry="10" fill="none" stroke="#22D3EE" strokeWidth="3" opacity={on(partes.base)} />
    </svg>
  );
}
