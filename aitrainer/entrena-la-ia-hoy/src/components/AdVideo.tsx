import { useState } from "react";
import { useTimecode } from "../hooks";
import { Reveal, Tag } from "./ui";

const VIDEO_ID = "M4BOnCVBnpI";

export default function AdVideo() {
  const [playing, setPlaying] = useState(false);
  const [posterQ, setPosterQ] = useState("maxresdefault");
  const tc = useTimecode();

  return (
    <section className="relative overflow-hidden bg-ink py-14 text-cream sm:py-20">
      {/* líneas de escaneo sutiles */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, transparent 0 3px, rgba(255,255,255,0.018) 3px 4px)",
        }}
      />
      <div className="relative mx-auto max-w-4xl px-4">
        <Reveal>
          <div className="flex items-center justify-between gap-3">
            <Tag className="text-signal">TRANSMISIÓN 01 · VÍDEO DE RECLUTAMIENTO</Tag>
            <span className="flex items-center gap-2 font-mono text-[10px] tabular-nums text-cream/60">
              <span className="rec-dot size-2 rounded-full bg-signal" />
              REC {tc}
            </span>
          </div>

          <div className="relative mt-5 aspect-video overflow-hidden rounded-md border border-cream/20 bg-ink2">
            {/* esquinas de visor */}
            <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 z-10 h-5 w-5 border-l-2 border-t-2 border-cream/70" />
            <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-2.5 z-10 h-5 w-5 border-r-2 border-t-2 border-cream/70" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 h-5 w-5 border-b-2 border-l-2 border-cream/70" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 h-5 w-5 border-b-2 border-r-2 border-cream/70" />

            {playing ? (
              <iframe
                className="absolute inset-0 h-full w-full"
                src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}?autoplay=1&playsinline=1&rel=0`}
                title="Video de reclutamiento — entrena a la IA con tu rutina"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              />
            ) : (
              <button
                type="button"
                onClick={() => setPlaying(true)}
                className="group absolute inset-0 block h-full w-full"
                aria-label="Reproducir video de motivación"
              >
                <img
                  src={`https://i.ytimg.com/vi/${VIDEO_ID}/${posterQ}.jpg`}
                  onError={() => setPosterQ("hqdefault")}
                  alt="Video: convierte tu rutina en ingresos entrenando IA"
                  loading="lazy"
                  className="h-full w-full object-cover opacity-75 transition-opacity duration-500 group-hover:opacity-55"
                />
                <span aria-hidden="true" className="scanline" />
                <span className="absolute inset-0 grid place-items-center">
                  <span className="relative grid size-16 place-items-center sm:size-20">
                    <span aria-hidden="true" className="ring-pulse absolute inset-0 rounded-full border-2 border-signal" />
                    <span className="relative grid size-16 place-items-center rounded-full bg-signal text-cream shadow-[0_12px_36px_-8px_rgba(236,74,13,0.8)] transition-transform duration-300 group-hover:scale-105 sm:size-20">
                      <svg viewBox="0 0 24 24" className="ml-1 size-6 fill-current sm:size-7" aria-hidden="true">
                        <path d="M7 4.5v15l13-7.5z" />
                      </svg>
                    </span>
                  </span>
                </span>
                <span className="absolute bottom-3 left-3 font-mono text-[9px] tracking-[0.18em] text-cream/75 sm:text-[10px]">
                  POV_45°_DEMO · 1080P/30
                </span>
                <span className="absolute bottom-3 right-3 font-mono text-[9px] tracking-[0.18em] text-cream/75 sm:text-[10px]">
                  ▸ INTRO — APLICA HOY
                </span>
              </button>
            )}
          </div>

          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-cream/65">
            La cámara ve lo que tú ves. Así es como los robots aprenden a moverse por el mundo real
            — y así es como tú conviertes tu rutina en ingresos.{" "}
            <span className="font-medium text-cream">Míralo 45 segundos. Después decide.</span>
          </p>
        </Reveal>
      </div>
    </section>
  );
}
