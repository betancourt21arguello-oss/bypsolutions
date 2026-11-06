import { motion } from "framer-motion";
import { getNeonLevel } from "../utils/neon";
import { getTierMeta } from "../utils/tiers";
import type { MemberTier } from "../types";

interface RobotAvatarProps {
  horas: number;
  /** Racha semanal activa (25h+). Con racha el bot NUNCA se muestra en reposo. */
  enRacha?: boolean;
  size?: number;
  /** Semanas verdes consecutivas, para el badge motivador. */
  semanasEnRacha?: number;
  /** Tier del miembro: cambia el umbral de "meta" (100h T1 / 81h T2). */
  tier?: MemberTier;
  /** Baila feliz al ritmo de la música (por defecto: sí). */
  bailando?: boolean;
}

/** Brazo articulado: gira desde el hombro con SMIL (origen exacto en el SVG). */
function Arm({
  x,
  flip,
  values,
  dur,
  animated,
  trim,
}: {
  x: number;
  flip?: boolean;
  values: number[];
  dur: number;
  animated: boolean;
  trim: string;
}) {
  const n = values.length;
  const keyTimes = values.map((_, i) => (i / (n - 1)).toFixed(3)).join(";");
  const keySplines = Array.from({ length: n - 1 }, () => "0.45 0 0.25 1").join(";");
  return (
    <g transform={`translate(${x} 142) scale(${flip ? -1 : 1} 1)`}>
      <g transform={`rotate(${values[0]})`}>
        {animated && (
          <animateTransform
            attributeName="transform"
            type="rotate"
            values={values.map((v) => `${v} 0 0`).join(";")}
            keyTimes={keyTimes}
            keySplines={keySplines}
            calcMode="spline"
            dur={`${dur}s`}
            repeatCount="indefinite"
          />
        )}
        {/* brazo */}
        <line x1="0" y1="0" x2="-16" y2="34" stroke={trim} strokeWidth="17" strokeLinecap="round" />
        <line x1="0" y1="0" x2="-16" y2="34" stroke="url(#shell)" strokeWidth="12.5" strokeLinecap="round" />
        {/* mano */}
        <circle cx="-17" cy="38" r="13" fill="url(#shell)" stroke={trim} strokeWidth="2.4" />
        <circle cx="-17" cy="38" r="6.5" fill="url(#orbGlow)" filter="url(#softGlow)" />
        <circle cx="-19" cy="36" r="1.8" fill="white" opacity={0.95} />
      </g>
    </g>
  );
}

/**
 * NOVA v2 — Robot alegre y avanzado, ¡bailando feliz!
 * - Rebote elástico al compás (squash & stretch), balanceo de cadera,
 *   brazos que alternan, cabeza que se mueve, notas musicales y ecualizador.
 * - META: risa cerrada feliz, confeti, corona dorada. Baile eufórico.
 * - RACHA: ojazos que parpadean, baile enérgico.
 * - REPOSO: baile suave y relajado con ojitos felices.
 */
export default function RobotAvatarTier2({
  horas,
  enRacha = false,
  size = 200,
  semanasEnRacha = 0,
  tier = 1,
  bailando = true,
}: RobotAvatarProps) {
  const lvl = getNeonLevel(horas, enRacha, tier);
  const metaHoras = getTierMeta(tier).metaHoras;
  const meta = horas >= metaHoras;
  const racha = !meta && enRacha;
  const despierto = meta || racha;
  const estado = meta ? "meta" : racha ? "racha" : "reposo";

  const trim = meta ? "#F59E0B" : racha ? "#10B981" : "#94A3B8";
  const trimDark = meta ? "#B45309" : racha ? "#047857" : "#64748B";
  const accent = meta ? "#FBBF24" : racha ? "#34D399" : "#7DD3FC";
  const blushOp = meta ? 0.9 : racha ? 0.8 : 0.55;
  const progress = Math.min(1, horas / metaHoras);

  // ── Coreografía ──────────────────────────────────────────────
  const beat = meta ? 0.46 : racha ? 0.54 : 0.72; // segundos por compás
  const amp = meta ? 1 : racha ? 0.9 : 0.65; // intensidad del baile
  const scaleArm = (v: number) => Math.round(25 + (v - 25) * amp);
  const armL = [25, 115, 40, 115, 25, 115, 115, 115, 25].map(scaleArm);
  const armR = [25, 40, 115, 40, 25, 115, 115, 115, 25].map(scaleArm);
  const armDur = beat * 4;
  const headDur = beat * 2;

  const notes = ["♪", "♫", "♬", "♪", "♫"];
  const noteColors = ["#FDE68A", "#6EE7B7", "#7DD3FC", "#F9A8D4", "#C4B5FD"];

  return (
    <div className="relative flex flex-col items-center select-none" style={{ width: size }}>
      {/* AURA */}
      <div className="absolute inset-0 flex items-start justify-center pointer-events-none">
        <motion.div
          className="rounded-full blur-3xl"
          style={{
            width: size * 0.9,
            height: size * 0.9,
            marginTop: size * 0.05,
            background: `radial-gradient(circle, ${lvl.hex}55 0%, ${lvl.hexSoft} 45%, transparent 70%)`,
          }}
          animate={
            bailando
              ? { scale: [1, 1.2, 1], opacity: [0.6, 1, 0.6] }
              : despierto
                ? { scale: [1, 1.18, 1], opacity: [0.7, 1, 0.7] }
                : { scale: [1, 1.06, 1], opacity: [0.45, 0.6, 0.45] }
          }
          transition={{
            duration: bailando ? beat : meta ? 1.8 : racha ? 2.2 : 4.5,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      </div>

      {/* Notas musicales flotando */}
      {bailando &&
        notes.map((n, i) => (
          <motion.span
            key={`note-${i}`}
            className="absolute z-30 font-black pointer-events-none"
            style={{
              left: i % 2 === 0 ? `${-2 + i * 4}%` : undefined,
              right: i % 2 === 1 ? `${-2 + i * 3}%` : undefined,
              top: `${42 - i * 5}%`,
              fontSize: size * (0.13 + (i % 3) * 0.02),
              color: noteColors[i],
              textShadow: `0 0 12px ${noteColors[i]}`,
            }}
            animate={{
              y: [0, -size * 0.55],
              x: [0, i % 2 === 0 ? -12 : 12, i % 2 === 0 ? 4 : -4],
              rotate: [0, i % 2 === 0 ? -18 : 18, 0],
              opacity: [0, 1, 0],
              scale: [0.6, 1.1, 0.8],
            }}
            transition={{ duration: 2.4 + i * 0.25, repeat: Infinity, delay: i * 0.5, ease: "easeOut" }}
          >
            {n}
          </motion.span>
        ))}

      {/* Confeti de meta */}
      {meta &&
        [0, 1, 2, 3, 4, 5].map((i) => (
          <motion.span
            key={`conf-${i}`}
            className="absolute z-30 rounded-[2px]"
            style={{
              width: 6,
              height: i % 2 === 0 ? 9 : 6,
              left: `${12 + i * 13}%`,
              top: size * 0.08,
              backgroundColor: ["#FBBF24", "#34D399", "#38BDF8", "#FB7185", "#A78BFA", "#FDE68A"][i],
              boxShadow: "0 0 8px rgba(255,255,255,0.5)",
            }}
            animate={{ y: [0, size * 0.75], x: [0, i % 2 === 0 ? 14 : -14], rotate: [0, 360], opacity: [0, 1, 1, 0] }}
            transition={{ duration: 2.4 + i * 0.3, repeat: Infinity, delay: i * 0.35, ease: "easeIn" }}
          />
        ))}

      {/* Brasas de racha */}
      {racha &&
        [0, 1, 2, 3].map((i) => (
          <motion.span
            key={`ember-${i}`}
            className="absolute z-20 rounded-full"
            style={{
              width: 6 - i * 0.7,
              height: 6 - i * 0.7,
              left: `${22 + i * 18}%`,
              bottom: size * 0.32,
              backgroundColor: i % 2 === 0 ? "#6EE7B7" : "#FDE68A",
              boxShadow: "0 0 10px rgba(52,211,153,0.9)",
            }}
            animate={{ y: [0, -size * 0.72], opacity: [0, 1, 0], scale: [0.6, 1.25, 0.6] }}
            transition={{ duration: 2 + i * 0.35, repeat: Infinity, delay: i * 0.4, ease: "easeOut" }}
          />
        ))}

      {/* Corazones felices */}
      {(despierto || bailando) &&
        [0, 1].map((i) => (
          <motion.svg
            key={`heart-${i}`}
            viewBox="0 0 24 24"
            className="absolute z-30"
            style={{ width: 13 - i * 3, left: i === 0 ? "8%" : "86%", top: "28%" }}
            animate={{ y: [0, -16, 0], scale: [0.9, 1.2, 0.9], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: bailando ? beat * 2 : 1.8 + i * 0.5, repeat: Infinity, delay: i * 0.3 }}
          >
            <path
              d="M12 21s-7.5-4.9-10-9.3C.4 8.6 2.3 5 5.7 5c2 0 3.4 1.1 4.1 2.3h4.4C15 6.1 16.4 5 18.4 5c3.4 0 5.3 3.6 3.6 6.7C19.5 16.1 12 21 12 21z"
              fill={meta ? "#FB7185" : racha ? "#6EE7B7" : "#F9A8D4"}
              opacity={0.95}
              transform="scale(0.9)"
            />
          </motion.svg>
        ))}

      {/* Zzz — solo si NO baila y está en reposo */}
      {!despierto &&
        !bailando &&
        [0, 1, 2].map((i) => (
          <motion.span
            key={`zzz-${i}`}
            className="absolute z-20 font-black"
            style={{
              right: `${6 + i * 5}%`,
              top: `${4 + i * 6}%`,
              fontSize: 16 - i * 3,
              color: ["#BAE6FD", "#7DD3FC", "#475569"][i],
              textShadow: "0 0 12px rgba(125,211,252,0.6)",
            }}
            animate={{ y: [0, -10, 0], opacity: [0.35, 1, 0.35], scale: [0.9, 1.1, 0.9] }}
            transition={{ duration: 2.8, repeat: Infinity, delay: i * 0.55 }}
          >
            z
          </motion.span>
        ))}

      {/* BALANCEO DE CADERA (envoltorio) */}
      <motion.div
        className="relative z-10"
        style={{ transformOrigin: "50% 92%" }}
        animate={
          bailando
            ? { rotate: [-5 * amp, 5 * amp, -5 * amp], x: [-size * 0.05 * amp, size * 0.05 * amp, -size * 0.05 * amp] }
            : { rotate: 0, x: 0 }
        }
        transition={{ duration: headDur, repeat: Infinity, ease: "easeInOut" }}
      >
        {/* CUERPO — rebote elástico al compás */}
        <motion.svg
          viewBox="0 0 200 232"
          width={size}
          height={size * 1.16}
          className="overflow-visible block"
          style={{ transformOrigin: "50% 92%" }}
          animate={
            bailando
              ? {
                  y: [0, -15 * amp, 0],
                  scaleY: [0.95, 1.04, 0.95],
                  scaleX: [1.03, 0.985, 1.03],
                }
              : meta
                ? { y: [0, -9, 0] }
                : racha
                  ? { y: [0, -10, 0] }
                  : { y: [0, -3, 0] }
          }
          transition={{
            duration: bailando ? beat : meta ? 1.9 : racha ? 1.5 : 4.2,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        >
          <defs>
            <linearGradient id="shell" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#F1F5F9" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </linearGradient>
            <linearGradient id="shellShadow" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.35" />
            </linearGradient>
            <linearGradient id="visor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0B1226" />
              <stop offset="55%" stopColor="#111C3A" />
              <stop offset="100%" stopColor="#020617" />
            </linearGradient>
            <linearGradient id="goldCore" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="50%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#F97316" />
            </linearGradient>
            <linearGradient id="mintCore" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#D1FAE5" />
              <stop offset="50%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#0EA5E9" />
            </linearGradient>
            <linearGradient id="holo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accent} stopOpacity="0.35" />
              <stop offset="100%" stopColor={accent} stopOpacity="0" />
            </linearGradient>
            <radialGradient id="orbGlow" cx="0.5" cy="0.4" r="0.7">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="35%" stopColor={accent} />
              <stop offset="100%" stopColor={trimDark} />
            </radialGradient>
            <filter id="softGlow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="3.2" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Anillos orbitales (racha / meta / baile) */}
          {(despierto || bailando) && (
            <g opacity={despierto ? 1 : 0.7}>
              <circle cx="100" cy="150" r="78" fill="none" stroke={accent} strokeWidth="1.8" strokeDasharray="12 16" opacity={0.65}>
                <animateTransform attributeName="transform" type="rotate" from="0 100 150" to="360 100 150" dur={meta ? "6s" : "9s"} repeatCount="indefinite" />
              </circle>
              <circle cx="100" cy="72" r="3.2" fill={accent} filter="url(#softGlow)">
                <animateTransform attributeName="transform" type="rotate" from="0 100 150" to="360 100 150" dur={meta ? "6s" : "9s"} repeatCount="indefinite" />
              </circle>
              <circle cx="100" cy="150" r="88" fill="none" stroke={accent} strokeWidth="1" strokeDasharray="4 14" opacity={0.35}>
                <animateTransform attributeName="transform" type="rotate" from="360 100 150" to="0 100 150" dur={meta ? "9s" : "13s"} repeatCount="indefinite" />
              </circle>
            </g>
          )}

          {/* Destellos radiales en meta */}
          {meta &&
            [0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => (
              <g key={a} transform={`rotate(${a} 100 150)`}>
                <line x1="100" y1="6" x2="100" y2="18" stroke="#FDE68A" strokeWidth="3" strokeLinecap="round">
                  <animate attributeName="opacity" values="0;1;0" dur={`${beat * 3}s`} begin={`${i * 0.12}s`} repeatCount="indefinite" />
                </line>
              </g>
            ))}

          {/* Cono holográfico + ecualizador + base */}
          <polygon points="78,182 122,182 142,214 58,214" fill="url(#holo)" opacity={despierto || bailando ? 0.9 : 0.35} />
          {[0, 1, 2].map((i) => (
            <line
              key={i}
              x1={70 + i * 6}
              y1={192 + i * 7}
              x2={130 - i * 6}
              y2={192 + i * 7}
              stroke={accent}
              strokeWidth="1"
              opacity={despierto || bailando ? 0.5 - i * 0.12 : 0.2}
            />
          ))}
          <motion.ellipse
            cx="100"
            cy="216"
            rx={despierto ? 36 : 28}
            ry="7"
            fill={despierto ? lvl.hexSoft : "#1E293B"}
            stroke={despierto || bailando ? accent : "#334155"}
            strokeWidth="1.5"
            animate={despierto || bailando ? { rx: [32, 40, 32], opacity: [0.7, 1, 0.7] } : { opacity: [0.5, 0.7, 0.5] }}
            transition={{ duration: bailando ? beat : meta ? 1.4 : racha ? 1.6 : 3.5, repeat: Infinity }}
          />
          <ellipse cx="100" cy="216" rx="18" ry="3.2" fill={accent} opacity={despierto || bailando ? 0.55 : 0.18} />
          {bailando &&
            [0, 1, 2, 3, 4, 5, 6].map((i) => {
              const hs = [
                "6;18;8;14;6",
                "12;6;20;8;12",
                "8;22;10;18;8",
                "18;8;14;24;18",
                "8;20;6;16;8",
                "14;6;18;10;14",
                "6;14;8;20;6",
              ][i].split(";");
              const ys = hs.map((h) => String(228 - Number(h))).join(";");
              return (
                <rect key={i} x={70 + i * 9.4} width="5" rx="2.5" fill={accent} opacity={0.85}>
                  <animate attributeName="height" values={hs.join(";")} dur={`${beat * 2}s`} begin={`${i * 0.07}s`} repeatCount="indefinite" />
                  <animate attributeName="y" values={ys} dur={`${beat * 2}s`} begin={`${i * 0.07}s`} repeatCount="indefinite" />
                </rect>
              );
            })}

          {/* BRAZOS (detrás del torso) */}
          <Arm x={64} values={armL} dur={armDur} animated={bailando} trim={trim} />
          <Arm x={136} flip values={armR} dur={armDur} animated={bailando} trim={trim} />

          {/* TORSO */}
          <g>
            <rect x="62" y="124" width="76" height="60" rx="24" fill="url(#shell)" stroke={trim} strokeWidth="3" />
            <rect x="62" y="124" width="76" height="60" rx="24" fill="url(#shellShadow)" opacity={0.5} />
            <rect x="72" y="130" width="30" height="7" rx="3.5" fill="white" opacity={0.85} />
            <rect x="58" y="130" width="12" height="8" rx="4" fill={trim} opacity={0.9} />
            <rect x="130" y="130" width="12" height="8" rx="4" fill={trim} opacity={0.9} />
            <path d="M70 168 h10 l4 -4 h6" stroke={trim} strokeWidth="1.4" fill="none" opacity={0.55} strokeLinecap="round" />
            <path d="M130 168 h-10 l-4 -4 h-6" stroke={trim} strokeWidth="1.4" fill="none" opacity={0.55} strokeLinecap="round" />
            <circle cx="70" cy="168" r="1.8" fill={trim} opacity={0.7} />
            <circle cx="130" cy="168" r="1.8" fill={trim} opacity={0.7} />

            {/* Núcleo pecho (late con el ritmo) */}
            <motion.g
              style={{ transformOrigin: "100px 152px" }}
              animate={bailando ? { scale: [1, 1.12, 1] } : despierto ? { scale: [1, 1.07, 1] } : { scale: [1, 1.02, 1] }}
              transition={{ duration: bailando ? beat : meta ? 0.9 : racha ? 1 : 3, repeat: Infinity }}
            >
              <circle cx="100" cy="152" r="15" fill={despierto ? lvl.hexSoft : "#E2E8F0"} stroke={despierto || bailando ? accent : "#CBD5E1"} strokeWidth="2.2" />
              <circle
                cx="100"
                cy="152"
                r="9.5"
                fill={meta ? "url(#goldCore)" : racha || bailando ? "url(#mintCore)" : "#F1F5F9"}
                stroke={despierto || bailando ? accent : "#CBD5E1"}
                strokeWidth="1.5"
                filter={despierto || bailando ? "url(#softGlow)" : undefined}
              />
              <motion.circle
                cx="100"
                cy="152"
                r="4"
                fill={despierto || bailando ? "#FFFFFF" : "#CBD5E1"}
                animate={despierto || bailando ? { opacity: [1, 0.45, 1] } : {}}
                transition={{ duration: bailando ? beat : 0.9, repeat: Infinity }}
              />
            </motion.g>
            {(despierto || bailando) && (
              <circle cx="100" cy="152" r="19" fill="none" stroke={accent} strokeWidth="1.2" strokeDasharray="6 7" opacity={0.7}>
                <animateTransform attributeName="transform" type="rotate" from="0 100 152" to="360 100 152" dur="4s" repeatCount="indefinite" />
              </circle>
            )}

            {/* Barra de progreso */}
            <rect x="76" y="172" width="48" height="7" rx="3.5" fill="#0F172A" opacity={0.12} />
            <rect x="76" y="172" width={48 * progress} height="7" rx="3.5" fill={meta ? "url(#goldCore)" : "url(#mintCore)"} />
            <circle cx={76 + 48 * progress} cy="175.5" r="4" fill="white" stroke={trim} strokeWidth="1.6" />
          </g>

          {/* PODS LATERALES (pulsan al ritmo) */}
          <g>
            <circle cx="36" cy="80" r="12" fill="url(#shell)" stroke={trim} strokeWidth="2.5" />
            <circle cx="164" cy="80" r="12" fill="url(#shell)" stroke={trim} strokeWidth="2.5" />
            <motion.circle
              cx="36"
              cy="80"
              r="5.5"
              fill={accent}
              filter="url(#softGlow)"
              animate={bailando ? { opacity: [1, 0.3, 1] } : despierto ? { opacity: [1, 0.4, 1] } : { opacity: [0.5, 0.35, 0.5] }}
              transition={{ duration: bailando ? beat : meta ? 0.8 : racha ? 1 : 3, repeat: Infinity }}
            />
            <motion.circle
              cx="164"
              cy="80"
              r="5.5"
              fill={accent}
              filter="url(#softGlow)"
              animate={bailando ? { opacity: [0.3, 1, 0.3] } : despierto ? { opacity: [1, 0.4, 1] } : { opacity: [0.5, 0.35, 0.5] }}
              transition={{ duration: bailando ? beat : meta ? 0.8 : racha ? 1 : 3, repeat: Infinity }}
            />
          </g>

          {/* CUELLO */}
          <rect x="90" y="116" width="20" height="10" rx="4" fill="#CBD5E1" stroke={trim} strokeWidth="1.5" />

          {/* CABEZA — se inclina de lado a lado al bailar */}
          <g>
            {bailando && (
              <animateTransform
                attributeName="transform"
                type="rotate"
                values={`${-6 * amp} 100 120;${6 * amp} 100 120;${-6 * amp} 100 120`}
                keyTimes="0;0.5;1"
                calcMode="spline"
                keySplines="0.45 0 0.25 1;0.45 0 0.25 1"
                dur={`${headDur}s`}
                repeatCount="indefinite"
              />
            )}

            {/* corona dorada */}
            {meta && (
              <motion.g animate={{ y: [0, -4, 0] }} transition={{ duration: beat, repeat: Infinity }}>
                <path d="M78 22 L82 8 L90 16 L100 4 L110 16 L118 8 L122 22 Z" fill="url(#goldCore)" stroke="#B45309" strokeWidth="1.6" strokeLinejoin="round" />
                <circle cx="100" cy="12" r="2.6" fill="#fff" opacity={0.95} />
                <circle cx="82" cy="8" r="1.8" fill="#FDE68A" />
                <circle cx="118" cy="8" r="1.8" fill="#FDE68A" />
                <rect x="78" y="22" width="44" height="5" rx="2.5" fill="#B45309" />
              </motion.g>
            )}

            {/* antena */}
            <line x1="100" y1={meta ? 30 : 44} x2="100" y2="30" stroke={trim} strokeWidth="3.2" strokeLinecap="round" />
            {!meta && (
              <g>
                <ellipse cx="100" cy="24" rx="11" ry="4.5" fill="none" stroke={accent} strokeWidth="1.2" strokeDasharray="3 4" opacity={0.7}>
                  <animateTransform attributeName="transform" type="rotate" from="0 100 24" to="360 100 24" dur="5s" repeatCount="indefinite" />
                </ellipse>
                <circle cx="111" cy="24" r="2.2" fill={accent}>
                  <animateTransform attributeName="transform" type="rotate" from="0 100 24" to="360 100 24" dur="5s" repeatCount="indefinite" />
                </circle>
              </g>
            )}
            <motion.circle
              cx="100"
              cy={meta ? 27 : 22}
              r={meta ? 5 : 6.5}
              fill="url(#orbGlow)"
              stroke="white"
              strokeWidth="1.2"
              filter="url(#softGlow)"
              animate={bailando ? { opacity: [1, 0.55, 1] } : despierto ? { opacity: [1, 0.6, 1] } : {}}
              transition={{ duration: bailando ? beat : 1, repeat: Infinity }}
            />
            <circle cx="98" cy={meta ? 25 : 20} r="1.6" fill="white" opacity={0.95} />

            {/* casco */}
            <rect x="42" y="42" width="116" height="78" rx="32" fill="url(#shell)" stroke={trim} strokeWidth="3.2" />
            <rect x="42" y="42" width="116" height="78" rx="32" fill="url(#shellShadow)" opacity={0.35} />
            <ellipse cx="68" cy="54" rx="18" ry="6" fill="white" opacity={0.9} transform="rotate(-14 68 54)" />
            <g opacity={0.9}>
              <circle cx="84" cy="50" r="1.6" fill={despierto || bailando ? accent : "#CBD5E1"} />
              <circle cx="92" cy="50" r="1.6" fill={despierto || bailando ? accent : "#CBD5E1"} opacity={0.7} />
              <circle cx="100" cy="50" r="1.6" fill={despierto || bailando ? accent : "#CBD5E1"} opacity={0.5} />
            </g>

            {/* visor */}
            <rect x="54" y="58" width="92" height="50" rx="20" fill="url(#visor)" stroke={despierto || bailando ? accent : "#334155"} strokeWidth="1.8" />
            <path d="M62 66 Q70 62 82 62" stroke="white" strokeWidth="2.2" strokeLinecap="round" opacity={despierto || bailando ? 0.35 : 0.15} fill="none" />
            {(despierto || bailando) && (
              <rect x="58" y="62" width="84" height="2" rx="1" fill={accent} opacity={0.4}>
                <animate attributeName="y" values="62;100;62" dur="2.8s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0;0.55;0" dur="2.8s" repeatCount="indefinite" />
              </rect>
            )}

            {/* CEJAS */}
            {estado === "reposo" && !bailando ? (
              <>
                <line x1="70" y1="71" x2="86" y2="72.5" stroke="#64748B" strokeWidth="2" strokeLinecap="round" opacity={0.6} />
                <line x1="114" y1="72.5" x2="130" y2="71" stroke="#64748B" strokeWidth="2" strokeLinecap="round" opacity={0.6} />
              </>
            ) : (
              <>
                <motion.path
                  d="M69 68 Q78 63 87 67"
                  stroke={meta ? "#B45309" : racha ? "#047857" : "#0369A1"}
                  strokeWidth="2.4"
                  fill="none"
                  strokeLinecap="round"
                  animate={{ y: [0, -2, 0] }}
                  transition={{ duration: beat, repeat: Infinity }}
                />
                <motion.path
                  d="M113 67 Q122 63 131 68"
                  stroke={meta ? "#B45309" : racha ? "#047857" : "#0369A1"}
                  strokeWidth="2.4"
                  fill="none"
                  strokeLinecap="round"
                  animate={{ y: [0, -2, 0] }}
                  transition={{ duration: beat, repeat: Infinity }}
                />
              </>
            )}

            {/* OJOS */}
            {meta ? (
              <>
                <motion.path d="M67 84 Q78 70 89 84" stroke="#B45309" strokeWidth="4" fill="none" strokeLinecap="round" animate={{ y: [0, 1.5, 0] }} transition={{ duration: beat, repeat: Infinity }} />
                <motion.path d="M111 84 Q122 70 133 84" stroke="#B45309" strokeWidth="4" fill="none" strokeLinecap="round" animate={{ y: [0, 1.5, 0] }} transition={{ duration: beat, repeat: Infinity }} />
                <circle cx="92" cy="72" r="1.8" fill="white" opacity={0.95}>
                  <animate attributeName="opacity" values="0;1;0" dur="1.2s" repeatCount="indefinite" />
                </circle>
                <circle cx="110" cy="70" r="1.3" fill="#FDE68A" opacity={0.9}>
                  <animate attributeName="opacity" values="0;1;0" dur="1s" repeatCount="indefinite" />
                </circle>
              </>
            ) : racha ? (
              <>
                <motion.g
                  animate={{ scaleY: [1, 1, 0.08, 1, 1] }}
                  transition={{ duration: 3.2, repeat: Infinity, times: [0, 0.9, 0.93, 0.96, 1] }}
                  style={{ transformOrigin: "100px 81px" }}
                >
                  <ellipse cx="78" cy="81" rx="12.5" ry="14" fill="#ECFDF5" stroke="#6EE7B7" strokeWidth="1.6" />
                  <ellipse cx="122" cy="81" rx="12.5" ry="14" fill="#ECFDF5" stroke="#6EE7B7" strokeWidth="1.6" />
                  <motion.circle cx="78" cy="83" r="6.5" fill="#065F46" animate={{ x: [-2, 2, -2] }} transition={{ duration: headDur, repeat: Infinity, ease: "easeInOut" }} />
                  <motion.circle cx="122" cy="83" r="6.5" fill="#065F46" animate={{ x: [-2, 2, -2] }} transition={{ duration: headDur, repeat: Infinity, ease: "easeInOut" }} />
                  <motion.circle cx="78" cy="83" r="3.2" fill="#34D399" animate={{ x: [-2, 2, -2] }} transition={{ duration: headDur, repeat: Infinity, ease: "easeInOut" }} />
                  <motion.circle cx="122" cy="83" r="3.2" fill="#34D399" animate={{ x: [-2, 2, -2] }} transition={{ duration: headDur, repeat: Infinity, ease: "easeInOut" }} />
                  <circle cx="76" cy="80.5" r="2" fill="white" />
                  <circle cx="120" cy="80.5" r="2" fill="white" />
                  <circle cx="80.5" cy="86" r="1" fill="white" opacity={0.8} />
                  <circle cx="124.5" cy="86" r="1" fill="white" opacity={0.8} />
                </motion.g>
                <motion.path
                  d="M100 66 l1.2 2.8 2.8 1.2 -2.8 1.2 -1.2 2.8 -1.2 -2.8 -2.8 -1.2 2.8 -1.2z"
                  fill="#FDE68A"
                  animate={{ opacity: [0, 1, 0], scale: [0.6, 1.1, 0.6] }}
                  transition={{ duration: 1.4, repeat: Infinity }}
                  style={{ transformOrigin: "100px 71px" }}
                />
              </>
            ) : bailando ? (
              <>
                {/* reposo bailando: ojitos felices ^ ^ suaves */}
                <motion.path d="M68 84 Q78 72 88 84" stroke="#38BDF8" strokeWidth="3.6" fill="none" strokeLinecap="round" animate={{ y: [0, 1.5, 0] }} transition={{ duration: beat, repeat: Infinity }} />
                <motion.path d="M112 84 Q122 72 132 84" stroke="#38BDF8" strokeWidth="3.6" fill="none" strokeLinecap="round" animate={{ y: [0, 1.5, 0] }} transition={{ duration: beat, repeat: Infinity }} />
                <circle cx="92" cy="73" r="1.5" fill="white" opacity={0.9}>
                  <animate attributeName="opacity" values="0;1;0" dur="1.4s" repeatCount="indefinite" />
                </circle>
              </>
            ) : (
              <>
                <path d="M68 82 Q78 87 88 82" stroke="#475569" strokeWidth="3" fill="none" strokeLinecap="round" />
                <path d="M112 82 Q122 87 132 82" stroke="#475569" strokeWidth="3" fill="none" strokeLinecap="round" />
                <path d="M84 84 l-2.5 2 M116 84 l2.5 2" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" opacity={0.6} />
              </>
            )}

            {/* SONROJO */}
            <ellipse cx="66" cy="96" rx="7" ry="4.2" fill="#FB7185" opacity={blushOp * 0.55} />
            <ellipse cx="134" cy="96" rx="7" ry="4.2" fill="#FB7185" opacity={blushOp * 0.55} />
            <circle cx="64" cy="95" r="1" fill="white" opacity={0.6} />
            <circle cx="132" cy="95" r="1" fill="white" opacity={0.6} />

            {/* BOCA */}
            {meta ? (
              <motion.g animate={{ scale: [1, 1.1, 1] }} transition={{ duration: beat, repeat: Infinity }} style={{ transformOrigin: "100px 96px" }}>
                <ellipse cx="100" cy="96" rx="13" ry="11" fill="#431407" stroke="#B45309" strokeWidth="1.6" />
                <path d="M89 92 Q100 90 111 92 L110 96 Q100 94 90 96 Z" fill="white" />
                <ellipse cx="100" cy="101" rx="6.5" ry="4.5" fill="#FB7185" />
                <ellipse cx="100" cy="99.5" rx="3" ry="1.6" fill="#FDA4AF" />
              </motion.g>
            ) : racha ? (
              <motion.g animate={{ scale: [1, 1.08, 1] }} transition={{ duration: beat, repeat: Infinity }} style={{ transformOrigin: "100px 96px" }}>
                <path d="M88 93 Q100 93 112 93 Q112 104 100 105 Q88 104 88 93" fill="#12372A" stroke="#047857" strokeWidth="1.5" />
                <path d="M91 94.5 Q100 94 109 94.5 L108.5 97 Q100 96 91.5 97 Z" fill="white" />
                <ellipse cx="100" cy="102" rx="5" ry="2.8" fill="#FB7185" />
              </motion.g>
            ) : bailando ? (
              <motion.g animate={{ scale: [1, 1.07, 1] }} transition={{ duration: beat, repeat: Infinity }} style={{ transformOrigin: "100px 96px" }}>
                <path d="M89 93 Q100 93 111 93 Q111 104 100 104.5 Q89 104 89 93" fill="#0C2A43" stroke="#0369A1" strokeWidth="1.5" />
                <path d="M92 94.5 Q100 94 108 94.5 L107.5 97 Q100 96 92.5 97 Z" fill="white" />
                <ellipse cx="100" cy="101.5" rx="4.6" ry="2.6" fill="#FB7185" />
              </motion.g>
            ) : (
              <path d="M92 96 Q100 100.5 108 96" stroke="#64748B" strokeWidth="2.6" fill="none" strokeLinecap="round" />
            )}
          </g>

          {/* chispas de alegría */}
          {(despierto || bailando) &&
            [0, 1, 2].map((i) => (
              <motion.circle
                key={i}
                cx={52 + i * 48}
                cy={36 + (i % 2) * 8}
                r={1.8}
                fill="white"
                animate={{ opacity: [0, 1, 0], y: [0, -8, -14] }}
                transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.4 }}
              />
            ))}
        </motion.svg>
      </motion.div>

      {/* BADGES */}
      <div className="h-8 mt-1 flex items-center justify-center">
        {meta && (
          <motion.span
            initial={{ opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="whitespace-nowrap text-[10px] font-black tracking-[0.12em] uppercase px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-amber-950 shadow-[0_0_20px_rgba(251,191,36,0.6)] border border-amber-200 flex items-center gap-1.5"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-950 animate-ping" />
            Meta {metaHoras}h · $2.50 + extra
          </motion.span>
        )}
        {racha && (
          <motion.span
            initial={{ opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="whitespace-nowrap text-[10px] font-black tracking-[0.12em] uppercase px-3 py-1.5 rounded-full bg-gradient-to-r from-emerald-300 via-teal-300 to-emerald-400 text-emerald-950 shadow-[0_0_20px_rgba(52,211,153,0.6)] border border-emerald-200 flex items-center gap-1.5"
          >
            <span className="relative flex w-1.5 h-1.5">
              <span className="absolute inline-flex w-full h-full rounded-full bg-emerald-900 opacity-60 animate-ping" />
              <span className="relative inline-flex w-1.5 h-1.5 rounded-full bg-emerald-950" />
            </span>
            Racha activa{semanasEnRacha > 1 ? ` · ${semanasEnRacha} verdes` : ""} · $2.00/h
          </motion.span>
        )}
        {!despierto && (
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="whitespace-nowrap text-[10px] font-bold tracking-[0.14em] uppercase px-3 py-1.5 rounded-full bg-slate-800/80 text-slate-300 border border-slate-700 flex items-center gap-1.5"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
            {bailando ? "♪ Bailando suave · " : "Reposo · "}$2.00/h base
          </motion.span>
        )}
      </div>
    </div>
  );
}
