import { useCountUp, useScramble } from "../hooks";
import { ArrowRight, ArrowUpRight, CornerTicks, LiveDot, Reveal, Tag } from "./ui";

const TITLE = "Proyecto Remoto de Recolección de Datos: Participante de Captura Visual (IA)";

const CHIPS = ["DESDE $2.00 / HORA APROBADA", "HEADMOUNT GRATIS", "SIN JORNADA MÍNIMA", "100% REMOTO · VENEZUELA"];

export default function Hero({
  count,
  onDossier,
}: {
  count: number | null;
  onDossier: () => void;
}) {
  const title = useScramble(TITLE);
  const shown = useCountUp(count);

  return (
    <section className="mx-auto max-w-6xl px-4 pb-12 pt-10 sm:pb-16 sm:pt-14">
      <div className="max-w-3xl">
        <Tag className="flex items-center gap-2.5">
          <LiveDot /> [ CONVOCATORIA EN VIVO · PRIMERA PERSONA ]
        </Tag>

        <h1 className="mt-4 font-display text-[2.3rem] font-bold leading-[1.04] tracking-tight sm:text-5xl lg:text-[3.4rem]">
          {title}
        </h1>

        <p className="text-base font-medium text-mute sm:text-lg">
          Participa en un programa operativo capturando rutinas en primera persona. Tus métricas de video entrenan a la próxima generación de robótica doméstica
        </p>

        <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-mute sm:text-base">
          Buscamos personas <strong className="font-semibold text-ink">serias y constantes</strong> para
          documentar sus rutinas diarias en video (limpiar, cocinar, organizar). Te enviamos el
          headmount sin costo; tú pones el tiempo, un teléfono compatible y decides cuánto participar
          para escalar tus ingresos mediante bonos de volumen.
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <a
            href="#formulario"
            className="group inline-flex items-center justify-center gap-2.5 rounded-md bg-ink px-6 py-4 font-display text-[15px] font-semibold text-cream shadow-[0_10px_28px_-12px_rgba(23,19,11,0.6)] transition-all duration-300 hover:bg-signal active:scale-[0.98]"
          >
            Enviar preselección técnica <ArrowRight />
          </a>
          <button
            type="button"
            onClick={onDossier}
            className="group inline-flex items-center justify-center gap-2 rounded-md border border-ink/25 px-6 py-4 font-display text-[15px] font-semibold text-ink transition-all duration-300 hover:border-ink hover:bg-cream active:scale-[0.98]"
          >
            Dossier del proyecto <ArrowUpRight />
          </button>
          <p className="text-[11px] font-mono tracking-[0.12em] text-mute">
            Alianza operativa con <span className="text-signal">Empowerlink BPO</span>
          </p>
        </div>
      </div>

      {/* Contador en vivo (equipo_empowerlink) */}
      <Reveal className="mt-10">
        <div className="relative overflow-hidden rounded-lg bg-ink p-5 text-cream sm:p-6">
          <CornerTicks className="text-cream/40" />
          <span className="absolute right-6 top-6">
            <LiveDot />
          </span>
          <p className="font-mono text-[10px] tracking-[0.22em] text-cream/50">
            SEÑAL EN VIVO · EQUIPO ACTUAL
          </p>
          <p className="mt-3 text-sm text-cream/75">En este momento ya hay</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-display text-5xl font-bold tabular-nums tracking-tight sm:text-6xl">
              {shown ?? "—"}
            </span>
            <span className="max-w-[17rem] text-sm leading-snug text-cream/75">
              personas entrenando a la IA con nosotros
            </span>
          </div>
          <p className="mt-4 border-t border-cream/15 pt-3 font-mono text-[10px] tracking-[0.14em] text-cream/40">
            {count == null
              ? "SIN SEÑAL · SINCRONIZANDO CON EL SERVIDOR…"
                : "FUENTE: REGISTRO OPERATIVO DEL PROYECTO · ACTUALIZACIÓN AUTOMÁTICA"}
          </p>
        </div>
      </Reveal>

      <Reveal delay={120}>
        <div className="mt-5 flex flex-wrap gap-2">
          {CHIPS.map((c) => (
            <span
              key={c}
              className="rounded-full border border-line bg-cream px-3 py-1.5 font-mono text-[10px] tracking-[0.14em] text-ink"
            >
              {c}
            </span>
          ))}
        </div>
      </Reveal>
    </section>
  );
}
