import type { RobotSceneModel } from "@/lib/robot-appearance";
import { CHIP_MARCAS } from "@/lib/lab-scene";
import {
  coordenadasCiudadSvg,
  ESEQUIBO_ETIQUETA_POS,
  ESEQUIBO_EXTERIOR_SVG_PATH,
  ESEQUIBO_SVG_PATH,
  FRONTERA_RECLAMACION_SVG_PATH,
  VENEZUELA_EXTERIOR_SVG_PATH,
  VENEZUELA_SVG_PATH,
} from "@/lib/venezuela-map";
import RobotStatic from "./robot-static";

const AZUL = "#7FB0DC";
const TINTA = "#5B7391";
const BORDE = "#D6E3F0";
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

function Chip({ model }: { model: RobotSceneModel }) {
  const { avatar } = model;
  const color = avatar.dispositivo ? CHIP_MARCAS[avatar.dispositivo].color : "#C7D9EA";
  const etiqueta = avatar.dispositivo ? CHIP_MARCAS[avatar.dispositivo].etiqueta : "Sin terminal";
  return (
    <svg viewBox="0 0 420 300" className="h-full w-full" role="img" aria-label={`Escena: insertando el chip de ${etiqueta} en el robot`}>
      <rect x="92" y="60" width="236" height="190" rx="52" fill="#FFFFFF" stroke={BORDE} strokeWidth="3" />
      <circle cx="210" cy="206" r="42" fill="#F4F9FD" stroke={BORDE} strokeWidth="2" />
      <rect x="160" y="192" width="100" height="28" rx="14" fill="#EAF2FB" stroke={BORDE} strokeWidth="2" />
      <g fill="none" stroke="#C2D4E6" strokeWidth="3" strokeLinecap="round">
        <path d="M158 96q52-34 104 0" />
      </g>
      {/* Chip */}
      <g transform={avatar.chipValidado ? "translate(210 206)" : "translate(330 128) rotate(18)"}>
        <rect x="-46" y="-24" width="92" height="48" rx="10" fill={color} fillOpacity="0.92" stroke="#FFFFFF" strokeWidth="2" />
        {[-1, 1].map((lado) => (
          <rect key={lado} x={lado * 52 - 6} y="-12" width="12" height="24" rx="3" fill="#C2D4E6" />
        ))}
        <circle cx="0" cy="0" r="7" fill="#FFFFFF" fillOpacity="0.9" />
      </g>
      {!avatar.chipValidado && (
        <path d="M286 146 Q250 180 232 194" fill="none" stroke="#C7D9EA" strokeWidth="2.5" strokeDasharray="6 7" strokeLinecap="round" />
      )}
      <g fontFamily={MONO} fontSize="12" fill={avatar.chipValidado ? "#0F7A5C" : TINTA}>
        <rect x="132" y="34" width="156" height="30" rx="15" fill="#FFFFFF" stroke={BORDE} />
        <text x="210" y="53" textAnchor="middle">
          {avatar.chipValidado ? "chip verificado" : etiqueta.toLowerCase()}
        </text>
      </g>
      <circle cx="210" cy="206" r="4" fill={azulActivo(avatar.chipValidado)} />
    </svg>
  );
}

function azulActivo(validado: boolean) {
  return validado ? "#63C2A1" : AZUL;
}

function Terminos({ model }: { model: RobotSceneModel }) {
  const { avatar } = model;
  const aceptado = avatar.terminosAceptados === true;
  const rechazado = avatar.terminosAceptados === false;
  const tinta = rechazado ? "#A33A55" : aceptado ? "#0F7A5C" : AZUL;
  return (
    <svg viewBox="0 0 420 300" className="h-full w-full" role="img" aria-label="Escena: el robot presenta la confirmación legal">
      <rect x="150" y="42" width="120" height="216" rx="26" fill="#FFFFFF" stroke={tinta} strokeWidth="3" />
      <g stroke={BORDE} strokeWidth="5" strokeLinecap="round">
        <path d="M170 82h80M170 108h80M170 134h64M170 160h80M170 186h52" />
      </g>
      <g transform={`translate(238 214)`}>
        <circle r="22" fill={aceptado ? "#E8F6F0" : rechazado ? "#FBEAEE" : "#F4F9FD"} stroke={tinta} strokeWidth="2.5" />
        <text y="5" textAnchor="middle" fontFamily={MONO} fontSize="13" fill={tinta}>
          {aceptado ? "18+" : rechazado ? "—" : "18+"}
        </text>
      </g>
      {/* Mano del robot */}
      <g fill="#F4F9FD" stroke={BORDE} strokeWidth="3">
        <rect x="88" y="150" width="56" height="26" rx="13" />
        <circle cx="80" cy="163" r="19" />
      </g>
      <g transform="translate(210 34)" fontFamily={MONO} fontSize="11" fill={tinta} textAnchor="middle">
        <text y="0">{aceptado ? "confirmación registrada" : "confirmación de mayoría de edad"}</text>
      </g>
      <ellipse cx="210" cy="272" rx="96" ry="12" fill="#E4EDF7" />
    </svg>
  );
}

function Mapa({ model }: { model: RobotSceneModel }) {
  const { avatar } = model;
  const trazo = avatar.gateFallido ? "#C98D9E" : "#6fa3d6";
  const relleno = avatar.gateFallido ? "#F9ECF0" : "#EAF3FC";
  const pin = coordenadasCiudadSvg(avatar.ciudadNombre);
  const labelX = Math.min(ESEQUIBO_ETIQUETA_POS.x - 3, 333);
  const labelY = ESEQUIBO_ETIQUETA_POS.y;
  return (
    <svg
      viewBox="0 0 420 300"
      className="h-full w-full"
      role="img"
      aria-label="Escena: mapa de Venezuela y Guayana Esequiba con marcador dinámico"
    >
      <defs>
        <pattern id="esequibo-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke={trazo} strokeWidth="1.2" strokeOpacity="0.55" />
        </pattern>
      </defs>

      {/* Cuadrícula discreta */}
      <g stroke="#DCE8F4" strokeOpacity="0.6" strokeWidth="1">
        {[60, 120, 180, 240, 300, 360].map((x) => (
          <line key={`vx-${x}`} x1={x} y1="16" x2={x} y2="262" strokeDasharray="3 7" />
        ))}
        {[50, 100, 150, 200, 250].map((y) => (
          <line key={`hy-${y}`} x1="24" y1={y} x2="396" y2={y} strokeDasharray="3 7" />
        ))}
      </g>

      {/* Sombra inferior sutil */}
      <ellipse cx="180" cy="259" rx="146" ry="13" fill="#D9E6F4" fillOpacity="0.65" />

      {/* Zona en Reclamación (Guayana Esequiba) con rayado oblicuo */}
      <path d={ESEQUIBO_SVG_PATH} fill="url(#esequibo-hatch)" stroke="none" />
      <path
        d={ESEQUIBO_EXTERIOR_SVG_PATH}
        fill="none"
        stroke={trazo}
        strokeWidth="1.75"
        strokeOpacity="0.88"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Silueta real de Venezuela generada desde GeoJSON con d3-geo */}
      <path d={VENEZUELA_SVG_PATH} fill={relleno} stroke="none" />
      <path
        d={VENEZUELA_EXTERIOR_SVG_PATH}
        fill="none"
        stroke={trazo}
        strokeWidth="2.3"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Frontera interna de reclamación ligeramente punteada */}
      <path
        d={FRONTERA_RECLAMACION_SVG_PATH}
        fill="none"
        stroke={trazo}
        strokeWidth="1.45"
        strokeDasharray="3.5 2.5"
        strokeOpacity="0.85"
        strokeLinecap="round"
      />

      {/* Etiqueta discreta junto a la zona en reclamación */}
      <g>
        <text x={labelX} y={labelY} fontSize="8.8" fontWeight="500" fill="#647D99">
          Guayana Esequiba
        </text>
        <text x={labelX} y={labelY + 11} fontSize="7.2" fill="#7D94AD">
          (Zona en reclamación)
        </text>
      </g>

      {/* Marcador dinámico con transición suave hacia las coordenadas proyectadas */}
      <g
        style={{
          transform: `translate(${pin.x}px, ${pin.y}px)`,
          transition: "transform 440ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease",
          opacity: avatar.ciudadElegida ? 1 : 0,
        }}
      >
        <circle r="15" fill={trazo} fillOpacity="0.18" />
        <circle r="8.5" fill="#FFFFFF" stroke="#3F74A8" strokeWidth="2.5" />
        <circle r="3.8" fill="#3F74A8" />
      </g>

      <g fontFamily={MONO} fontSize="11" fill={TINTA} textAnchor="middle">
        <text x="210" y="287">
          {avatar.ciudadElegida && avatar.ciudadNombre
            ? avatar.ciudadNombre.toLowerCase()
            : "selecciona tu ciudad"}
        </text>
      </g>
    </svg>
  );
}

function Medidor({ model }: { model: RobotSceneModel }) {
  const nivel = Math.max(0.05, Math.min(1, model.nivelConexion));
  const lleno = nivel >= 0.8;
  const color = lleno ? "#8FCFB6" : nivel >= 0.4 ? "#EFCE93" : "#E9A6B6";
  const alto = 150 * nivel;
  const aguja = -135 + nivel * 270;
  return (
    <svg viewBox="0 0 420 300" className="h-full w-full" role="img" aria-label={`Escena: medición de conexión, nivel ${Math.round(nivel * 100)} por ciento`}>
      {/* Varilla / tanque */}
      <g transform="translate(140 40)">
        <rect x="0" y="0" width="62" height="210" rx="31" fill="#FFFFFF" stroke={BORDE} strokeWidth="3" />
        <rect x="6" y={210 - alto - 4} width="50" height={alto} rx="24" fill={color} fillOpacity="0.85" />
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M42 ${44 + i * 36} h20`} stroke="#C2D4E6" strokeWidth="3" strokeLinecap="round" />
        ))}
      </g>
      {/* Dial */}
      <g transform="translate(280 140)">
        <circle r="66" fill="#FFFFFF" stroke={BORDE} strokeWidth="3" />
        {[...Array(9)].map((_, i) => {
          const ang = (-135 + (i * 270) / 8) * (Math.PI / 180);
          return (
            <path
              key={i}
              d={`M${Math.sin(ang) * 54} ${-Math.cos(ang) * 54} L${Math.sin(ang) * 64} ${-Math.cos(ang) * 64}`}
              stroke="#C2D4E6"
              strokeWidth="3"
              strokeLinecap="round"
            />
          );
        })}
        <g transform={`rotate(${aguja})`}>
          <path d="M0 0 L0 -52" stroke="#3F74A8" strokeWidth="4" strokeLinecap="round" />
        </g>
        <circle r="8" fill="#3F74A8" />
      </g>
      <g fontFamily={MONO} fontSize="11" fill={TINTA} textAnchor="middle">
        <text x="210" y="282">{lleno ? "fibra óptica detectada" : nivel > 0 ? "conexión por debajo del mínimo" : "midiendo conexión"}</text>
      </g>
    </svg>
  );
}

/** Respaldo SVG de la escena cuando no hay WebGL, gama baja o movimiento reducido. */
export default function SceneStatic({ model }: { model: RobotSceneModel }) {
  if (model.escena === "chip") return <Chip model={model} />;
  if (model.escena === "terminos") return <Terminos model={model} />;
  if (model.escena === "mapa") return <Mapa model={model} />;
  if (model.escena === "medidor") return <Medidor model={model} />;
  return <RobotStatic model={model} />;
}
