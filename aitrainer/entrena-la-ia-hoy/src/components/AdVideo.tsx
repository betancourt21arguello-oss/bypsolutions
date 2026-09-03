import { useRef } from "react";
import { useTimecode } from "../hooks";
import { Reveal, Tag } from "./ui";

const VIDEO_SRC = "/images/tasks.mp4";
const POSTER_SRC = `${VIDEO_SRC}#t=0.1`;

export default function AdVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const tc = useTimecode();

  const handlePlay = () => {
    videoRef.current?.play();
  };

  return (
    <section className="relative overflow-hidden bg-ink py-14 text-cream sm:py-20">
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
            <Tag className="text-signal">TRANSMISIÓN 01 · VÍDEO DEL PROYECTO</Tag>
            <span className="flex items-center gap-2 font-mono text-[10px] tabular-nums text-cream/60">
              <span className="rec-dot size-2 rounded-full bg-signal" />
              REC {tc}
            </span>
          </div>

          <div className="relative mt-5 aspect-video overflow-hidden rounded-md border border-cream/20 bg-ink2">
            <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 z-10 h-5 w-5 border-l-2 border-t-2 border-cream/70" />
            <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-2.5 z-10 h-5 w-5 border-r-2 border-t-2 border-cream/70" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 h-5 w-5 border-b-2 border-l-2 border-cream/70" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 h-5 w-5 border-b-2 border-r-2 border-cream/70" />

            <video
              ref={videoRef}
              className="absolute inset-0 h-full w-full object-cover"
              src={VIDEO_SRC}
              poster={POSTER_SRC}
              controls
              playsInline
              preload="metadata"
              onPlay={handlePlay}
            >
              Tu navegador no soporta la reproducción de video HTML5.
            </video>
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