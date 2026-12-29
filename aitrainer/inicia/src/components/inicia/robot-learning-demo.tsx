"use client";

import { useEffect, useId, useRef } from "react";
import styles from "./robot-learning-demo.module.css";

/**
 * Adaptación ligera de la escena AURA-12 del ZIP recibido.
 *
 * El ZIP original usa Three.js, texturas procedurales, audio y un bucle WebGL
 * permanente. Para este espacio del landing se conserva la idea (POV + robot
 * ejecutando una tarea) con SVG y CSS: no descarga dependencias, no reproduce
 * audio y no consume CPU con un renderer 3D fuera de pantalla.
 */
export function RobotLearningDemo() {
  const rootRef = useRef<HTMLElement | null>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;

    let inView = false;
    let documentVisible = document.visibilityState === "visible";
    let observer: IntersectionObserver | undefined;

    // El estado inicial es pausa: la ilustración también queda estática si el
    // navegador no ejecuta JS. El observer solo altera una clase del DOM.
    const syncAnimationState = () => {
      node.classList.toggle(styles.paused, !inView || !documentVisible);
    };
    const onVisibilityChange = () => {
      documentVisible = document.visibilityState === "visible";
      syncAnimationState();
    };

    if (typeof IntersectionObserver === "undefined") {
      inView = true;
    } else {
      observer = new IntersectionObserver(
        ([entry]) => {
          inView = entry.isIntersecting;
          syncAnimationState();
        },
        { threshold: 0.15 },
      );
      observer.observe(node);
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    syncAnimationState();

    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const id = (name: string) => `${uid}-${name}`;

  return (
    <figure
      ref={rootRef}
      className={`${styles.demo} ${styles.paused}`}
      aria-label="Animación ilustrativa: una persona limpia una mesa en primera persona y un robot realiza el mismo movimiento"
    >
      <div className={styles.stage}>
        <svg
          className={styles.scene}
          viewBox="0 0 960 540"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id={id("background")} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f8fbff" />
              <stop offset="1" stopColor="#e8f2fc" />
            </linearGradient>
            <linearGradient id={id("robotBackground")} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#eef6ff" />
              <stop offset="1" stopColor="#dcebf8" />
            </linearGradient>
            <linearGradient id={id("counter")} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#d5e8f4" />
              <stop offset="1" stopColor="#b8d3e5" />
            </linearGradient>
            <linearGradient id={id("metal")} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.55" stopColor="#e7edf3" />
              <stop offset="1" stopColor="#c4d0dc" />
            </linearGradient>
            <linearGradient id={id("cloth")} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#7dd3fc" />
              <stop offset="1" stopColor="#38bdf8" />
            </linearGradient>
          </defs>

          {/* Fondo y división de las dos perspectivas. */}
          <rect width="960" height="540" fill={`url(#${id("background")})`} />
          <rect x="480" width="480" height="540" fill={`url(#${id("robotBackground")})`} />
          <path d="M480 0V540" stroke="#c7d8e8" strokeWidth="2" />
          <path d="M0 438H960" stroke="#c7d8e8" strokeWidth="2" opacity="0.65" />

          {/* POV: ventana, mesa y manos en primera persona. */}
          <rect x="48" y="104" width="184" height="154" rx="22" fill="#dbeafe" />
          <rect x="62" y="118" width="156" height="126" rx="14" fill="#eff8ff" />
          <path d="M140 118V244M62 181H218" stroke="#bfdbfe" strokeWidth="8" />
          <circle cx="346" cy="154" r="38" fill="#f0f9ff" />
          <path d="M328 154h36M346 136v36" stroke="#bae6fd" strokeWidth="7" strokeLinecap="round" />

          <rect x="34" y="302" width="412" height="42" rx="14" fill={`url(#${id("counter")})`} />
          <rect x="34" y="344" width="412" height="142" rx="14" fill="#f8fbfe" />
          <path d="M34 366H446" stroke="#e2edf5" strokeWidth="3" />

          {/* Taza estática para dar contexto de cocina. */}
          <rect x="72" y="250" width="62" height="58" rx="12" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="3" />
          <path d="M134 266h18c22 0 22 30 0 30h-18" fill="none" stroke="#cbd5e1" strokeWidth="7" />

          {/* La tela y las manos se mueven juntos, con una trayectoria corta. */}
          <g className={styles.povMotion}>
            <path d="M104 520C120 438 146 386 190 344L222 374C184 420 164 466 158 520Z" fill="#93c5fd" />
            <path d="M356 520C340 438 314 386 270 344L238 374C276 420 296 466 302 520Z" fill="#93c5fd" />
            <path d="M174 338C158 322 164 298 184 292L211 300L220 334L198 354Z" fill="#f3c5a5" />
            <path d="M286 338C302 322 296 298 276 292L249 300L240 334L262 354Z" fill="#f3c5a5" />
            <rect x="174" y="282" width="132" height="66" rx="14" fill={`url(#${id("cloth")})`} />
            <path d="M190 300H290M190 318H290M190 336H290" stroke="#bae6fd" strokeWidth="4" strokeLinecap="round" opacity="0.75" />
            <path d="M176 294L158 282M304 294L322 282" stroke="#f3c5a5" strokeWidth="16" strokeLinecap="round" />
          </g>

          {/* Mesa del robot, con la misma tarea y paleta visual. */}
          <rect x="514" y="302" width="412" height="42" rx="14" fill={`url(#${id("counter")})`} />
          <rect x="514" y="344" width="412" height="142" rx="14" fill="#f8fbfe" />
          <path d="M514 366H926" stroke="#e2edf5" strokeWidth="3" />

          {/* Robot: cabeza, headmount y cuerpo del modelo AURA-12. */}
          <g>
            <rect x="650" y="102" width="154" height="120" rx="42" fill={`url(#${id("metal")})`} stroke="#a9b9c9" strokeWidth="3" />
            <rect x="674" y="136" width="106" height="44" rx="18" fill="#203b59" />
            <circle cx="706" cy="158" r="7" fill="#67e8f9" />
            <circle cx="748" cy="158" r="7" fill="#67e8f9" />
            <rect x="624" y="126" width="30" height="64" rx="9" fill="#334155" />
            <rect x="630" y="140" width="18" height="34" rx="5" fill="#38bdf8" opacity="0.85" />
            <path d="M650 102L638 78M804 102L816 78" stroke="#94a3b8" strokeWidth="7" strokeLinecap="round" />
            <circle cx="638" cy="76" r="8" fill="#38bdf8" />
            <circle cx="816" cy="76" r="8" fill="#38bdf8" />
            <path d="M614 232C614 214 632 202 650 202H764C782 202 800 214 800 232V382H614Z" fill={`url(#${id("metal")})`} stroke="#a9b9c9" strokeWidth="3" />
            <rect x="664" y="230" width="70" height="28" rx="12" fill="#203b59" />
            <circle cx="699" cy="244" r="6" fill="#67e8f9" />
            <path d="M644 382V438M754 382V438" stroke="#94a3b8" strokeWidth="28" strokeLinecap="round" />
          </g>

          {/* Brazo articulado: movimiento lento, corto y sin renderer 3D. */}
          <g transform="translate(700 258)">
            <circle cx="0" cy="0" r="30" fill="#c4d0dc" stroke="#94a3b8" strokeWidth="3" />
            <g className={styles.robotMotion}>
              <path d="M0 0L48 66" stroke="#c4d0dc" strokeWidth="38" strokeLinecap="round" />
              <path d="M0 0L48 66" stroke={`url(#${id("metal")})`} strokeWidth="28" strokeLinecap="round" />
              <circle cx="48" cy="66" r="20" fill="#c4d0dc" stroke="#94a3b8" strokeWidth="3" />
              <path d="M48 66L82 122" stroke="#c4d0dc" strokeWidth="30" strokeLinecap="round" />
              <path d="M48 66L82 122" stroke={`url(#${id("metal")})`} strokeWidth="20" strokeLinecap="round" />
              <path d="M82 122C76 134 90 142 104 132" fill="none" stroke="#94a3b8" strokeWidth="16" strokeLinecap="round" />
              <rect x="40" y="122" width="104" height="56" rx="13" fill={`url(#${id("cloth")})`} />
              <path d="M56 140H128M56 158H128" stroke="#bae6fd" strokeWidth="4" strokeLinecap="round" opacity="0.75" />
            </g>
          </g>

          {/* Enlace visual entre la observación y la acción. */}
          <g transform="translate(480 270)">
            <circle r="30" fill="#ffffff" stroke="#bfdbfe" strokeWidth="2" />
            <path d="M-14 0H14M-14 0L-7-7M-14 0L-7 7M14 0L7-7M14 0L7 7" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </svg>

        <div className={`${styles.label} ${styles.labelLeft}`} aria-hidden="true">
          <span className={styles.labelDot} />
          <strong>TU POV</strong>
          <small>primera persona</small>
        </div>
        <div className={`${styles.label} ${styles.labelRight}`} aria-hidden="true">
          <span className={styles.labelDot} />
          <strong>EL ROBOT</strong>
          <small>misma tarea</small>
        </div>
      </div>

      <figcaption className={styles.caption}>
        <span className={styles.captionIcon} aria-hidden="true">↔</span>
        <span><strong>La misma tarea.</strong> Tu grabación guía al robot.</span>
        <span className={styles.captionMeta}>Animación ilustrativa</span>
      </figcaption>
    </figure>
  );
}
