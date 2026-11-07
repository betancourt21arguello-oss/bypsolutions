import { motion } from "framer-motion";
import { getNeonLevel } from "../utils/neon";
import { getTierMeta } from "../utils/tiers";
import { MemberTier } from "../types";

interface RobotAvatarProps {
  horas: number;
  /** Racha semanal activa (25h+). Con racha el bot NUNCA se muestra en reposo. */
  enRacha?: boolean;
  size?: number;
  /** Semanas verdes consecutivas, para el badge motivador. */
  semanasEnRacha?: number;
  /** Tier del miembro: cambia el umbral de "meta" (100h T1 / 81h T2). */
  tier?: MemberTier;
}

/**
 * Robot doméstico SVG con tres estados:
 *  - META 100h+  : androide iluminado, aura dorada, anillo giratorio,
 *                  "⚡ Meta 100h alcanzada" ($2.50/h + $3.3344/h extra).
 *  - RACHA       : robot motivado (nunca en reposo): aura esmeralda, brasas
 *                  subiendo, rayos, anillo de energía y ojos de racha.
 *                  Reconocimiento visual: aquí la tarifa sigue en $2.00/h.
 *  - REPOSO      : ojos cerrados + Zzz y tarifa base $2.00/h.
 */
export default function RobotAvatar({
  horas,
  enRacha = false,
  size = 130,
  semanasEnRacha = 0,
  tier = 1,
}: RobotAvatarProps) {
  const lvl = getNeonLevel(horas, enRacha, tier);
  const metaHoras = getTierMeta(tier).metaHoras;
  const meta = horas >= metaHoras;
  const racha = !meta && enRacha;
  const despierto = meta || racha;

  const eyeColor = meta ? "#FFD54A" : racha ? "#A7F3D0" : "#475569";
  const bodyFill = meta ? "#1C1917" : "#0F172A";
  const bodyStroke = meta ? "#F59E0B" : racha ? "#10B981" : "#334155";

  return (
    <div className="relative flex flex-col items-center" style={{ width: size }}>
      {/* AURA */}
      {despierto && (
        <motion.div
          className="absolute rounded-full blur-2xl"
          style={{
            width: size * 0.95,
            height: size * 0.95,
            top: size * 0.05,
            backgroundColor: lvl.hex,
            opacity: 0.28,
          }}
          animate={{ scale: [1, 1.18, 1], opacity: [0.2, 0.42, 0.2] }}
          transition={{ duration: meta ? 1.6 : 2.2, repeat: Infinity, ease: "easeInOut" }}
        />
      )}

      {/* Brasas / chispas de racha subiendo */}
      {racha &&
        [0, 1, 2, 3].map((i) => (
          <motion.span
            key={i}
            className="absolute z-20 rounded-full"
            style={{
              width: 5 - i * 0.5,
              height: 5 - i * 0.5,
              left: `${18 + i * 20}%`,
              bottom: size * 0.3,
              backgroundColor: i % 2 === 0 ? "#34D399" : "#FBBF24",
              boxShadow: "0 0 8px rgba(52,211,153,0.85)",
            }}
            animate={{ y: [0, -size * 0.7], opacity: [0, 0.95, 0], scale: [0.7, 1.15, 0.6] }}
            transition={{ duration: 2.2 + i * 0.35, repeat: Infinity, delay: i * 0.45, ease: "easeOut" }}
          />
        ))}

      {/* Cuerpo flotante */}
      <motion.svg
        viewBox="0 0 120 130"
        width={size}
        height={size * 1.05}
        animate={
          meta
            ? { y: [0, -6, 0] }
            : racha
            ? { y: [0, -7, 0], rotate: [-1.5, 1.5, -1.5] }
            : { y: [0, -1.5, 0] }
        }
        transition={{
          duration: meta ? 2 : racha ? 1.5 : 4,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="relative z-10"
        style={{ transformOrigin: "60px 100px" }}
      >
        {/* Anillo de energía giratorio (racha / meta) */}
        {despierto && (
          <motion.g
            style={{ transformOrigin: "60px 100px" }}
            animate={{ rotate: 360 }}
            transition={{ duration: meta ? 5 : 8, repeat: Infinity, ease: "linear" }}
          >
            <motion.circle
              cx="60"
              cy="100"
              r="46"
              fill="none"
              stroke={meta ? "#F59E0B" : "#34D399"}
              strokeWidth="1.6"
              strokeDasharray="10 14"
              animate={{ opacity: [0.35, 0.9, 0.35] }}
              transition={{ duration: 2.4, repeat: Infinity }}
            />
          </motion.g>
        )}

        {/* Rayos de racha */}
        {racha &&
          [0, 60, 120, 180, 240, 300].map((g, i) => (
            <motion.line
              key={g}
              x1="60"
              y1="4"
              x2="60"
              y2="16"
              stroke="#FBBF24"
              strokeWidth="2.4"
              strokeLinecap="round"
              style={{ transformOrigin: "60px 100px", transform: `rotate(${g}deg)` }}
              animate={{ opacity: [0, 1, 0] }}
              transition={{ duration: 1.6, repeat: Infinity, delay: i * 0.18 }}
            />
          ))}

        {/* Antena */}
        <line x1="60" y1="14" x2="60" y2="26" stroke={bodyStroke} strokeWidth="3" strokeLinecap="round" />
        <motion.circle
          cx="60"
          cy="10"
          r="4.5"
          fill={despierto ? lvl.hex : "#475569"}
          animate={despierto ? { opacity: [1, 0.3, 1] } : {}}
          transition={{ duration: racha ? 0.8 : 1, repeat: Infinity }}
        />

        {/* Cabeza */}
        <rect x="30" y="26" width="60" height="42" rx="14" fill={bodyFill} stroke={bodyStroke} strokeWidth="2.5" />

        {/* Visor */}
        <rect
          x="38"
          y="36"
          width="44"
          height="20"
          rx="9"
          fill="#020617"
          stroke={despierto ? lvl.hex : "#1E293B"}
          strokeWidth="1.5"
        />

        {/* Ojos */}
        {meta ? (
          <>
            <motion.circle
              cx="50"
              cy="46"
              r="4.5"
              fill={eyeColor}
              animate={{ opacity: [1, 0.55, 1] }}
              transition={{ duration: 1.6, repeat: Infinity }}
            />
            <motion.circle
              cx="70"
              cy="46"
              r="4.5"
              fill={eyeColor}
              animate={{ opacity: [1, 0.55, 1] }}
              transition={{ duration: 1.6, repeat: Infinity, delay: 0.2 }}
            />
          </>
        ) : racha ? (
          <>
            {/* Ojos de racha: sonrisa con brillo */}
            <motion.path
              d="M45 47 Q50 41 55 47"
              stroke={eyeColor}
              strokeWidth="2.6"
              fill="none"
              strokeLinecap="round"
              animate={{ opacity: [1, 0.6, 1] }}
              transition={{ duration: 1, repeat: Infinity }}
            />
            <motion.path
              d="M65 47 Q70 41 75 47"
              stroke={eyeColor}
              strokeWidth="2.6"
              fill="none"
              strokeLinecap="round"
              animate={{ opacity: [1, 0.6, 1] }}
              transition={{ duration: 1, repeat: Infinity, delay: 0.25 }}
            />
            <motion.circle
              cx="58"
              cy="41"
              r="1.6"
              fill="#FBBF24"
              animate={{ opacity: [0, 1, 0] }}
              transition={{ duration: 1.4, repeat: Infinity }}
            />
          </>
        ) : (
          <>
            {/* Ojos dormidos: líneas cerradas */}
            <path d="M45 46 Q50 49 55 46" stroke="#64748B" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <path d="M65 46 Q70 49 75 46" stroke="#64748B" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            {/* Zzz */}
            <text x="88" y="34" fill="#475569" fontSize="11" fontWeight="bold">z</text>
            <text x="95" y="26" fill="#334155" fontSize="8" fontWeight="bold">z</text>
          </>
        )}

        {/* Torso */}
        <rect x="36" y="72" width="48" height="36" rx="12" fill={bodyFill} stroke={bodyStroke} strokeWidth="2.5" />

        {/* Núcleo del pecho */}
        <motion.circle
          cx="60"
          cy="90"
          r="8"
          fill={despierto ? lvl.hexSoft.replace("0.16", "0.45").replace("0.18", "0.45") : "#1E293B"}
          stroke={despierto ? lvl.hex : "#334155"}
          strokeWidth="2"
          animate={despierto ? { r: racha ? [8, 10.5, 8] : [8, 9.5, 8] } : {}}
          transition={{ duration: racha ? 1 : 1.4, repeat: Infinity }}
        />
        {(meta || racha) && (
          <motion.circle
            cx="60"
            cy="90"
            r="3.5"
            fill={meta ? "#FFD54A" : "#34D399"}
            animate={{ opacity: [1, 0.4, 1] }}
            transition={{ duration: meta ? 0.8 : 0.7, repeat: Infinity }}
          />
        )}

        {/* Brazos: celebran si hay racha */}
        <motion.rect
          x="20"
          y="76"
          width="12"
          height="26"
          rx="6"
          fill={bodyFill}
          stroke={bodyStroke}
          strokeWidth="2.5"
          style={{ originX: "26px", originY: "78px" }}
          animate={
            racha ? { rotate: [0, -55, 0, -55, 0] } : despierto ? { rotate: [0, 14, 0, -6, 0] } : {}
          }
          transition={{ duration: racha ? 1.4 : 1.8, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.rect
          x="88"
          y="76"
          width="12"
          height="26"
          rx="6"
          fill={bodyFill}
          stroke={bodyStroke}
          strokeWidth="2.5"
          style={{ originX: "94px", originY: "78px" }}
          animate={
            racha ? { rotate: [0, 55, 0, 55, 0] } : despierto ? { rotate: [0, -14, 0, 6, 0] } : {}
          }
          transition={{
            duration: racha ? 1.4 : 1.8,
            repeat: Infinity,
            ease: "easeInOut",
            delay: racha ? 0.1 : 0.3,
          }}
        />

        {/* Base flotante */}
        <motion.ellipse
          cx="60"
          cy="122"
          rx={despierto ? 24 : 18}
          ry="4"
          fill={despierto ? lvl.hexSoft : "#1E293B"}
          animate={despierto ? { rx: racha ? [22, 27, 22] : [22, 26, 22] } : {}}
          transition={{ duration: racha ? 1.4 : 2.2, repeat: Infinity }}
        />
      </motion.svg>

      {/* Badges de estado */}
      {meta && (
        <motion.span
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute -bottom-1 z-20 whitespace-nowrap text-[8.5px] font-black tracking-wider uppercase px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-[0_0_14px_rgba(255,183,3,0.5)]"
        >
          ⚡ Meta {metaHoras}h alcanzada
        </motion.span>
      )}
      {racha && (
        <motion.span
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute -bottom-1 z-20 whitespace-nowrap text-[8.5px] font-black tracking-wider uppercase px-2.5 py-1 rounded-full bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.55)]"
        >
          🔥 Racha activa{semanasEnRacha > 1 ? ` · ${semanasEnRacha} verdes` : ""}
        </motion.span>
      )}
    </div>
  );
}

