import { useEffect, useState } from "react";
import { BypLogo, EmpowerLinkLogo } from "./components/primitives";
import { LogoProvider } from "./components/LogoProvider";
import { meta, toc } from "./data/report";
import { Cover, SectionCharter, SectionProcurement } from "./sections/PartOne";
import {
  ClosingSheet,
  SectionIncentives,
  SectionRaci,
  SectionRisks,
  SectionStatus,
} from "./sections/PartTwo";

function useScrollSpy(ids: string[]) {
  const [active, setActive] = useState<string>(ids[0] ?? "");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-96px 0px -65% 0px", threshold: [0, 0.1] },
    );

    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [ids]);

  return active;
}

function useReadingProgress() {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement;
      const total = h.scrollHeight - h.clientHeight;
      setProgress(total > 0 ? Math.min(100, (h.scrollTop / total) * 100) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return progress;
}

function PrintIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 8V3h8v5" />
      <rect x="3.5" y="8" width="13" height="6" rx="1.5" />
      <path d="M6 12.5h8V17H6z" />
    </svg>
  );
}

const SECTION_IDS = ["portada", ...toc.map((t) => t.id)];

export default function App() {
  return (
    <LogoProvider>
      <ReportDocument />
    </LogoProvider>
  );
}

function ReportDocument() {
  const active = useScrollSpy(SECTION_IDS);
  const progress = useReadingProgress();
  const [navOpen, setNavOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#eef5fc]">
      {/* Barra superior */}
      <header className="no-print sticky top-0 z-40 border-b border-brand-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1400px] items-center gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <BypLogo className="h-8" />
            <span className="hidden h-6 w-px bg-brand-200 sm:block" />
            <EmpowerLinkLogo className="hidden h-7 sm:block" />
          </div>

          <div className="ml-2 hidden min-w-0 flex-1 md:block">
            <p className="truncate text-[12.5px] font-semibold tracking-tight text-brand-900">
              {meta.docTitle}
            </p>
            <p className="truncate text-[11px] text-ink-400">
              {meta.project} · {meta.id} · v{meta.version}
            </p>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNavOpen((v) => !v)}
              className="inline-flex items-center gap-2 rounded-lg border border-brand-200 bg-white px-3 py-2 text-[12px] font-medium text-brand-700 transition-colors hover:bg-brand-50 lg:hidden"
            >
              Índice
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-3.5 py-2 text-[12px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-800"
            >
              <PrintIcon />
              <span className="hidden sm:inline">Imprimir / PDF</span>
              <span className="sm:hidden">PDF</span>
            </button>
          </div>
        </div>

        <div className="h-0.5 w-full bg-brand-100">
          <div
            className="h-full bg-gradient-to-r from-brand-400 to-brand-700 transition-[width] duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Índice móvil */}
        {navOpen ? (
          <nav className="border-t border-brand-150 bg-white px-4 py-3 lg:hidden">
            <ul className="grid gap-1 sm:grid-cols-2">
              {toc.map((t) => (
                <li key={t.id}>
                  <a
                    href={`#${t.id}`}
                    onClick={() => setNavOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[12.5px] text-ink-700 hover:bg-brand-50"
                  >
                    <span className="text-[11px] font-semibold text-brand-500">{t.num}</span>
                    {t.short}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </header>

      <div className="mx-auto flex max-w-[1400px] gap-8 px-4 py-8 sm:px-6">
        {/* Índice lateral */}
        <aside className="no-print hidden w-64 shrink-0 lg:block">
          <div className="sticky top-28">
            <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-500">
              Contenido
            </p>
            <nav>
              <ul className="space-y-0.5">
                <li>
                  <a
                    href="#portada"
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-[12.5px] transition-colors ${
                      active === "portada"
                        ? "bg-white font-semibold text-brand-800 shadow-sm"
                        : "text-ink-500 hover:bg-white/70 hover:text-brand-700"
                    }`}
                  >
                    <span className="text-[11px] font-semibold text-brand-400">—</span>
                    Portada e índice
                  </a>
                </li>
                {toc.map((t) => {
                  const isActive = active === t.id;
                  return (
                    <li key={t.id}>
                      <a
                        href={`#${t.id}`}
                        className={`flex items-start gap-3 rounded-lg px-3 py-2 text-[12.5px] leading-snug transition-colors ${
                          isActive
                            ? "bg-white font-semibold text-brand-800 shadow-sm"
                            : "text-ink-500 hover:bg-white/70 hover:text-brand-700"
                        }`}
                      >
                        <span
                          className={`mt-px text-[11px] font-semibold ${
                            isActive ? "text-brand-600" : "text-brand-400"
                          }`}
                        >
                          {t.num}
                        </span>
                        {t.short}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="mt-6 rounded-xl border border-brand-200 bg-white p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-500">
                Clasificación
              </p>
              <p className="mt-1 text-[12px] font-medium text-brand-900">{meta.classification}</p>
              <p className="mt-3 text-[11.5px] leading-relaxed text-ink-400">
                Emitido el {meta.date} por la PMO de {meta.executor} para {meta.sponsor}.
              </p>
            </div>
          </div>
        </aside>

        {/* Documento */}
        <main className="print-full min-w-0 flex-1">
          <div className="mx-auto max-w-[62rem]">
            <Cover />
            <SectionCharter />
            <SectionProcurement />
            <SectionRisks />
            <SectionRaci />
            <SectionIncentives />
            <SectionStatus />
            <ClosingSheet />

            <p className="no-print mt-6 mb-4 text-center text-[11.5px] text-ink-400">
              Documento generado en formato digital · Optimizado para impresión y exportación a PDF (A4).
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
