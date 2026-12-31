import { useId } from "react";
import type { RobotSceneModel } from "@/lib/robot-appearance";
import { COLOR_COMERCIAL } from "@/lib/robot-appearance";
import { CAMINO_META } from "@/lib/rules";
import type { ActividadId } from "@/lib/survey-questions";

/**
 * Avatar SVG pastel (modo ligero y respaldo sin WebGL). Sin antenas ni cuernos.
 * Accesorios que cambian con cada decisión: actividad principal, experiencia validada,
 * Bóveda activa, flujo comercial y ruta asignada.
 */

/** Icono del núcleo del pecho según la actividad (coordenadas relativas al núcleo). */
function IconoPecho({ actividad, color }: { actividad: ActividadId | null; color: string }) {
  if (actividad === "diligencias") return <polygon points="3,-10 -5,1 0,1 -3,10 5,-1 0,-1" fill={color} />;
  if (actividad === "hogar") return <polygon points="0,-9 9,-1 9,8 -9,8 -9,-1" fill={color} />;
  if (actividad === "mantenimiento") {
    return (
      <g fill="none" stroke={color} strokeWidth="2.4">
        <circle r="8" strokeDasharray="4 3" />
        <circle r="3" fill={color} stroke="none" />
      </g>
    );
  }
  if (actividad === "oficios") return <polygon points="0,-10 8,0 0,10 -8,0" fill={color} />;
  return <circle r="5" fill={color} fillOpacity="0.85" />;
}

export default function RobotStatic({ model }: { model: RobotSceneModel }) {
  const uid = useId().replace(/:/g, "");
  const { avatar } = model;
  const dorado = COLOR_COMERCIAL;
  const acento = avatar.comercial ? dorado : avatar.camino ? CAMINO_META[avatar.camino].color : "#7FB0DC";
  const bloqueado = avatar.gateFallido;
  const trazo = bloqueado ? "#E9A6B6" : "#C2D4E6";

  const anillos = [0, 1, 2, 3].map((i) => avatar.anillosGate > i);
  const celdas = [
    avatar.rangoHoras !== null,
    avatar.cuentas !== null,
    avatar.headmount !== null,
    avatar.actividad !== null,
    avatar.experienciaPrevia !== null,
    avatar.prioridad !== null || avatar.camino !== null,
  ];
  const multiCuentas = avatar.cuentas === "2-3" || avatar.camino === "OVERCLOCK";
  const esStalker = avatar.camino === "STRIKER";
  const esVanguardia = avatar.camino === "VANGUARDIA";
  const headmountVisible = avatar.headmount !== null || avatar.headmountValidado || avatar.contratoFirmado;
  const actividad = avatar.actividad;

  return (
    <svg
      viewBox="0 0 420 420"
      className="h-full w-full"
      role="img"
      aria-label={`Avatar: ${avatar.camino ?? (avatar.comercial ? "flujo comercial" : "perfil en construcción")}, ${avatar.anillosGate} de 4 requisitos, ${celdas.filter(Boolean).length} de 6 módulos`}
    >
      <defs>
        <radialGradient id={`${uid}-halo`} cx="50%" cy="46%" r="54%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="62%" stopColor={acento} stopOpacity={avatar.camino || avatar.comercial ? 0.14 : 0.07} />
          <stop offset="100%" stopColor={acento} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-cuerpo`} x1="16%" y1="0%" x2="84%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="60%" stopColor="#f2f8fd" />
          <stop offset="100%" stopColor="#dde9f5" />
        </linearGradient>
        <linearGradient id={`${uid}-visor`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#cfe0ef" />
          <stop offset="50%" stopColor={acento} stopOpacity="0.85" />
          <stop offset="100%" stopColor="#cfe0ef" />
        </linearGradient>
      </defs>

      <circle cx="210" cy="200" r="184" fill={`url(#${uid}-halo)`} />

      {/* Anillos de acceso (4 requisitos). Dorados en el flujo comercial. */}
      <g fill="none">
        {anillos.map((activo, i) => (
          <circle
            key={i}
            cx="210"
            cy="200"
            r={172 - i * 13}
            stroke={bloqueado ? "#E9A6B6" : activo ? acento : "#D6E3F0"}
            strokeOpacity={activo ? 0.85 : 0.6}
            strokeWidth={activo ? 2.4 : 1.2}
            strokeDasharray={i % 2 === 0 ? undefined : "4 8"}
          />
        ))}
      </g>

      {/* Bóveda activa: aro dorado y candado */}
      {avatar.bovedaActiva && (
        <g>
          <circle cx="210" cy="200" r="188" fill="none" stroke={dorado} strokeWidth="3" strokeDasharray="10 6" />
          <g transform="translate(344 66)">
            <rect x="-9" y="-3" width="18" height="14" rx="3" fill={dorado} />
            <path d="M-5 -3 V-8 a5 5 0 0 1 10 0 V-3" fill="none" stroke={dorado} strokeWidth="2.5" />
          </g>
        </g>
      )}

      {/* Halo VANGUARDIA */}
      {esVanguardia && (
        <g fill="none" stroke="#63C6DC">
          <ellipse cx="210" cy="76" rx="66" ry="13" strokeWidth="4" strokeOpacity="0.9" />
          <ellipse cx="210" cy="76" rx="82" ry="18" strokeWidth="1.4" strokeOpacity="0.45" strokeDasharray="7 6" />
        </g>
      )}

      {/* Drones OVERCLOCK / varias cuentas */}
      {multiCuentas && (
        <g>
          {[
            { x: 62, y: 150 },
            { x: 358, y: 150 },
          ].map((d) => (
            <g key={d.x} transform={`translate(${d.x} ${d.y})`}>
              <polygon points="0,-15 13,0 0,15 -13,0" fill="#FCF1DE" stroke="#E8B25F" strokeWidth="2" />
              <circle cx="0" cy="0" r="4.5" fill="#E8B25F" />
            </g>
          ))}
        </g>
      )}

      {/* Base */}
      <g>
        <ellipse cx="210" cy="356" rx="104" ry="15" fill="#DCE8F4" />
        <ellipse
          cx="210"
          cy="354"
          rx="86"
          ry="9"
          fill="none"
          stroke={avatar.selloActivacion ? "#63C2A1" : acento}
          strokeOpacity={avatar.selloActivacion ? 0.9 : 0.55}
          strokeWidth="2.4"
        />
      </g>

      {/* Piernas */}
      <g fill="#E4EDF7" stroke={trazo} strokeWidth="1.6">
        <rect x="174" y="284" width="24" height="54" rx="11" />
        <rect x="222" y="284" width="24" height="54" rx="11" />
        <rect x="166" y="328" width="40" height="18" rx="8" />
        <rect x="214" y="328" width="40" height="18" rx="8" />
      </g>

      {/* Brazos */}
      <g fill={`url(#${uid}-cuerpo)`} stroke={trazo} strokeWidth="1.6">
        <circle cx="126" cy="188" r="17" />
        <circle cx="294" cy="188" r="17" />
        <rect x="113" y="196" width="26" height="76" rx="13" />
        <rect x="281" y="196" width="26" height="76" rx="13" />
        <circle cx="126" cy="278" r="12" fill="#F4F9FD" />
        <circle cx="294" cy="278" r="12" fill="#F4F9FD" />
      </g>

      {/* Hojas de precisión STRIKER */}
      {esStalker && (
        <g fill="#E4F5EE" stroke="#63C2A1" strokeWidth="1.8">
          <path d="M108 288 L54 300 L104 306 Z" />
          <path d="M312 288 L366 300 L316 306 Z" />
        </g>
      )}

      {/* Accesorio de mano según la actividad principal */}
      {actividad === "diligencias" && (
        <g>
          <rect x="277" y="262" width="34" height="26" rx="5" fill="#FFFFFF" stroke="#63C2A1" strokeWidth="2" />
          <line x1="294" y1="262" x2="294" y2="288" stroke="#63C2A1" strokeWidth="3" />
        </g>
      )}
      {actividad === "hogar" && (
        <g fill="none" stroke="#E8A05F" strokeWidth="2.4" strokeLinecap="round">
          <rect x="110" y="268" width="24" height="22" rx="6" fill="#FFFFFF" />
          <path d="M134 274 q9 0 9 6 q0 6 -9 6" />
        </g>
      )}
      {actividad === "mantenimiento" && (
        <g fill="#E8B25F">
          <ellipse cx="126" cy="287" rx="8" ry="6.5" />
          <circle cx="115" cy="274" r="3" />
          <circle cx="126" cy="268" r="3" />
          <circle cx="137" cy="274" r="3" />
        </g>
      )}

      {/* Óptica doble por experiencia previa */}
      {avatar.experienciaPrevia === true && (
        <g fill="#63C2A1" fillOpacity="0.85">
          <circle cx="96" cy="152" r="4" />
          <circle cx="324" cy="152" r="4" />
        </g>
      )}

      {/* Torso */}
      <path d="M152 186q58-22 116 0l-9 92q-49 22-98 0z" fill={`url(#${uid}-cuerpo)`} stroke={trazo} strokeWidth="1.8" />
      <rect x="176" y="204" width="68" height="54" rx="14" fill="#F6FAFD" stroke="#CBDAEA" strokeWidth="1.4" />

      {/* Núcleo: escala según el ritmo mensual; el icono cambia con la actividad */}
      <g transform={`translate(210 231) scale(${avatar.rangoHoras === "101mas" ? 1.18 : avatar.rangoHoras === "51a100" ? 1.08 : 1})`}>
        <polygon
          points="0,-19 16,-9.5 16,9.5 0,19 -16,9.5 -16,-9.5"
          fill={avatar.rangoHoras ? "#EAF4FB" : "#F1F6FB"}
          stroke={bloqueado ? "#E9A6B6" : acento}
          strokeOpacity={avatar.rangoHoras || avatar.anillosGate > 0 ? 0.9 : 0.45}
          strokeWidth="2.2"
        />
        <IconoPecho actividad={actividad} color={acento} />
      </g>

      {/* Módulos de batería (6) */}
      <g transform="translate(178 268)">
        {celdas.map((activa, i) => (
          <rect
            key={i}
            x={i * 11}
            width="8"
            height="12"
            rx="2.5"
            fill={activa ? "#A8D9C6" : "#DDE8F3"}
            stroke={activa ? "#63C2A1" : "#CBDAEA"}
            strokeWidth="1"
          />
        ))}
      </g>

      {/* 4 indicadores de requisito */}
      <g transform="translate(183 190)">
        {anillos.map((activo, i) => (
          <circle key={i} cx={i * 18} cy="0" r="3.6" fill={activo ? acento : "#DCE8F4"} />
        ))}
      </g>

      {/* Cabeza */}
      <g>
        <rect x="196" y="146" width="28" height="16" rx="7" fill="#E4EDF7" stroke={trazo} strokeWidth="1.4" />
        {/* Marca del terminal declarado: arco liso (iPhone), lente (Samsung) o píldora (Pixel) */}
        {avatar.dispositivo === "iphone" && (
          <path d="M166 96q44-40 88 0" fill="none" stroke="#8FBEE4" strokeWidth="4" strokeLinecap="round" />
        )}
        {avatar.dispositivo === "pixel" && (
          <rect x="176" y="76" width="68" height="12" rx="6" fill="#E4F5EE" stroke="#8FCFB6" strokeWidth="2" />
        )}
        <rect x="158" y="92" width="104" height="70" rx="30" fill={`url(#${uid}-cuerpo)`} stroke={trazo} strokeWidth="1.8" />
        {avatar.dispositivo === "samsung" && (
          <circle cx="210" cy="99" r="6" fill="#FFFFFF" stroke="#B6A8E8" strokeWidth="2.5" />
        )}
        <rect x="170" y="112" width="80" height="32" rx="13" fill="#F4F9FD" stroke="#CBDAEA" strokeWidth="1.4" />
        <rect
          x="178"
          y="120"
          width="64"
          height="16"
          rx="8"
          fill={`url(#${uid}-visor)`}
          fillOpacity={avatar.anillosGate > 0 || avatar.camino ? 0.95 : 0.45}
        />
        {avatar.experienciaPrevia === true ? (
          <>
            <circle cx="196" cy="128" r="4.5" fill="#ffffff" fillOpacity="0.9" />
            <circle cx="224" cy="128" r="4.5" fill="#63C2A1" />
          </>
        ) : (
          <circle cx="210" cy="128" r="4.5" fill="#ffffff" fillOpacity="0.9" />
        )}

        {/* Headmount */}
        {headmountVisible && (
          <g>
            <path
              d="M152 118q58-46 116 0"
              fill="none"
              strokeWidth="5"
              strokeLinecap="round"
              stroke={avatar.headmount === "compra" || avatar.headmountValidado ? "#E8B25F" : avatar.headmount === "comodato" ? "#D9A45B" : "#B9D3EA"}
            />
            <g fill="#F6FAFD" stroke="#B9D3EA" strokeWidth="2">
              <rect x="140" y="106" width="16" height="30" rx="7" />
              <rect x="264" y="106" width="16" height="30" rx="7" />
            </g>
            {(avatar.headmount === "compra" || avatar.headmountValidado) && (
              <polygon points="210,66 218,78 210,90 202,78" fill="#F3D08A" stroke="#E8B25F" strokeWidth="1.6" />
            )}
          </g>
        )}

        {/* Casco de obra del flujo comercial (oficios) */}
        {avatar.comercial && (
          <g>
            <path d="M160 92 Q210 44 260 92 Z" fill="#F3D08A" stroke="#E8B25F" strokeWidth="2" />
            <rect x="148" y="88" width="124" height="10" rx="5" fill="#E8B25F" />
          </g>
        )}
      </g>

      {/* Sello de experiencia validada: check junto al hombro derecho */}
      {avatar.experienciaValidada && (
        <g transform="translate(334 150)">
          <circle r="14" fill="#E8F6F0" stroke="#63C2A1" strokeWidth="2" />
          <path d="M-6 0 L-2 4 L7 -5" fill="none" stroke="#0F7A5C" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {/* Sello de activación */}
      {avatar.selloActivacion && (
        <g>
          <circle cx="210" cy="356" r="26" fill="#E8F6F0" stroke="#63C2A1" strokeWidth="2" />
          <path d="M199 356l8 8 15-16" fill="none" stroke="#0F7A5C" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}
