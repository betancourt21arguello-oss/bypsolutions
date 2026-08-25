import { motion } from "framer-motion";
import { getNeonLevel } from "../utils/neon";

interface RobotAvatarProps {
  horas: number;
  size?: number;
}

/**
 * Robot doméstico SVG que evoluciona:
 * <100h  : bot dormido (ojos cerrados, gris)
 * 100-139: visores azul neón encendidos, brazos en movimiento
 * 140-159: piezas holográficas + aura violeta
 * 160h+  : androide élite con aura dorada "Matriz Entrenada al 100%"
 */
export default function RobotAvatar({ horas, size = 130 }: RobotAvatarProps) {
  const lvl = getNeonLevel(horas);
  const awake = horas >= 100;
  const holo = horas >= 140;
  const elite = horas >= 160;

  const eyeColor = elite ? "#FFD54A" : holo ? "#C084FC" : awake ? "#22D3EE" : "#475569";
  const bodyFill = elite ? "#1C1917" : "#0F172A";
  const bodyStroke = elite ? "#F59E0B" : holo ? "#A855F7" : awake ? "#22D3EE" : "#334155";

  return (
    <div className="relative flex flex-col items-center" style={{ width: size }}>
      {/* AURA */}
      {awake && (
        <motion.div
          className="absolute rounded-full blur-2xl"
          style={{
            width: size * 0.95,
            height: size * 0.95,
            top: size * 0.05,
            backgroundColor: lvl.hex,
            opacity: 0.28,
          }}
          animate={{ scale: [1, 1.18, 1], opacity: [0.2, 0.4, 0.2] }}
          transition={{ duration: elite ? 1.6 : 2.4, repeat: Infinity, ease: "easeInOut" }}
        />
      )}

      {/* Cuerpo flotante */}
      <motion.svg
        viewBox="0 0 120 130"
        width={size}
        height={size * 1.05}
        animate={awake ? { y: [0, -5, 0] } : { y: [0, -1.5, 0] }}
        transition={{ duration: awake ? 2.2 : 4, repeat: Infinity, ease: "easeInOut" }}
        className="relative z-10"
      >
        {/* Antena */}
        <line x1="60" y1="14" x2="60" y2="26" stroke={bodyStroke} strokeWidth="3" strokeLinecap="round" />
        <motion.circle
          cx="60"
          cy="10"
          r="4.5"
          fill={awake ? lvl.hex : "#475569"}
          animate={awake ? { opacity: [1, 0.3, 1] } : {}}
          transition={{ duration: 1, repeat: Infinity }}
        />

        {/* Cabeza */}
        <rect x="30" y="26" width="60" height="42" rx="14" fill={bodyFill} stroke={bodyStroke} strokeWidth="2.5" />

        {/* Visor */}
        <rect x="38" y="36" width="44" height="20" rx="9" fill="#020617" stroke={awake ? lvl.hex : "#1E293B"} strokeWidth="1.5" />

        {/* Ojos */}
        {awake ? (
          <>
            <motion.circle cx="50" cy="46" r="4.5" fill={eyeColor}
              animate={{ opacity: [1, 0.55, 1] }} transition={{ duration: 1.6, repeat: Infinity }} />
            <motion.circle cx="70" cy="46" r="4.5" fill={eyeColor}
              animate={{ opacity: [1, 0.55, 1] }} transition={{ duration: 1.6, repeat: Infinity, delay: 0.2 }} />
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
          cx="60" cy="90" r="8"
          fill={awake ? lvl.hexSoft.replace("0.15", "0.4") : "#1E293B"}
          stroke={awake ? lvl.hex : "#334155"}
          strokeWidth="2"
          animate={awake ? { r: [8, 9.5, 8] } : {}}
          transition={{ duration: 1.4, repeat: Infinity }}
        />
        {elite && (
          <motion.circle cx="60" cy="90" r="3.5" fill="#FFD54A"
            animate={{ opacity: [1, 0.4, 1] }} transition={{ duration: 0.8, repeat: Infinity }} />
        )}

        {/* Brazos: se mueven si está despierto */}
        <motion.rect
          x="20" y="76" width="12" height="26" rx="6"
          fill={bodyFill} stroke={bodyStroke} strokeWidth="2.5"
          style={{ originX: "26px", originY: "78px" }}
          animate={awake ? { rotate: [0, 14, 0, -6, 0] } : {}}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.rect
          x="88" y="76" width="12" height="26" rx="6"
          fill={bodyFill} stroke={bodyStroke} strokeWidth="2.5"
          style={{ originX: "94px", originY: "78px" }}
          animate={awake ? { rotate: [0, -14, 0, 6, 0] } : {}}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
        />

        {/* Piezas holográficas (Nivel 2+) */}
        {holo && (
          <>
            <motion.path
              d="M24 60 L30 54 L36 60 L30 66 Z"
              fill="none" stroke={elite ? "#F59E0B" : "#C084FC"} strokeWidth="1.5"
              animate={{ opacity: [0.9, 0.2, 0.9], y: [0, -4, 0] }}
              transition={{ duration: 2, repeat: Infinity }}
            />
            <motion.path
              d="M84 58 L90 52 L96 58 L90 64 Z"
              fill="none" stroke={elite ? "#FFD54A" : "#A855F7"} strokeWidth="1.5"
              animate={{ opacity: [0.9, 0.2, 0.9], y: [0, -5, 0] }}
              transition={{ duration: 2.4, repeat: Infinity, delay: 0.5 }}
            />
            <motion.circle
              cx="60" cy="120" r="3" fill="none" stroke={elite ? "#F59E0B" : "#A855F7"} strokeWidth="1.5"
              animate={{ opacity: [0.7, 0.15, 0.7] }} transition={{ duration: 1.6, repeat: Infinity }}
            />
          </>
        )}

        {/* Base flotante */}
        <motion.ellipse
          cx="60" cy="122" rx={awake ? 24 : 18} ry="4"
          fill={awake ? lvl.hexSoft : "#1E293B"}
          animate={awake ? { rx: [22, 26, 22] } : {}}
          transition={{ duration: 2.2, repeat: Infinity }}
        />
      </motion.svg>

      {/* Badge Élite */}
      {elite && (
        <motion.span
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute -bottom-1 z-20 whitespace-nowrap text-[8.5px] font-black tracking-wider uppercase px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-[0_0_14px_rgba(255,183,3,0.5)]"
        >
          ⚡ Matriz Entrenada al 100%
        </motion.span>
      )}
    </div>
  );
}
