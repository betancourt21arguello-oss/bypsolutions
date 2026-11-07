import { CatalogBrowser } from "@/components/catalog/CatalogBrowser";
import { TOTAL_ACTIVITIES } from "@/lib/catalog";
import type { Metadata } from "next";
import Link from "next/link";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "Catálogo de actividades | ByP Solutions",
  description:
    "77 actividades en 13 categorías con demanda activa para entrenamiento de Inteligencia Artificial. Si su empresa ya realiza alguna, puede generar $3 USD por hora aprobada.",
};

export default function CatalogPage() {
  return (
    <main className="min-h-screen bg-[#e7f4f9] px-4 py-6 text-[#14313e]">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3">
            <img src={`${basePath}/brand/logo.png`} alt="ByP Solutions" className="h-10 w-auto sm:h-12" />
          </Link>
          <Link
            href="/"
            className="rounded-full bg-[#1a4254] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14313e]"
          >
            Evaluar si mi empresa califica
          </Link>
        </header>

        <section className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4f9dbb]">
            Catálogo de actividades
          </p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">
            ¿Su empresa ya hace alguna de estas actividades?
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-[#4a6d7c]">
            {TOTAL_ACTIVITIES} actividades en 13 categorías con demanda activa. Si su equipo ya realiza una
            o varias, su empresa puede enseñarle a la Inteligencia Artificial cómo se hace el trabajo
            real y recibir $3 USD por cada hora grabada y aprobada.
          </p>
        </section>

        <section className="mt-6">
          <CatalogBrowser />
        </section>

        <section className="mt-10 rounded-[24px] bg-[#1a4254] p-6 text-white">
          <h2 className="text-xl font-semibold">Solo trabajamos con empresas que aceptan reglas claras.</h2>
          <p className="mt-2 text-sm text-white/80">
            Participación voluntaria de los trabajadores, trabajo real sin actuaciones y privacidad
            estricta. Evaluamos cada solicitud antes de integrarla.
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#1a4254]"
          >
            Quiero evaluar si mi empresa califica
          </Link>
        </section>

        <footer className="py-8 text-center text-xs text-[#5a7c8c]">
          ByP Solutions · Catálogo de actividades
        </footer>
      </div>
    </main>
  );
}
