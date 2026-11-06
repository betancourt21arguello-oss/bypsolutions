"use client";

export default function NoAplica({ onRestart }: { onRestart: () => void }) {
  return (
    <div className="animate-step mx-auto w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm md:p-12">
      <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-50 text-4xl">
        🙏
      </div>
      <h2 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
        Gracias por tu interés
      </h2>
      <p className="mt-4 text-base leading-relaxed text-slate-600">
        En este momento no cuentas con los requisitos mínimos para participar en el estudio de
        recolección de datos para Inteligencia Artificial.{" "}
        <strong className="text-slate-900">Pero aún hay 2 formas de ganar con nosotros:</strong>
      </p>

      <div className="mt-8 space-y-4">
        <a
          href="https://bypsolutionsbpo.com/form/"
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 transition hover:border-sky-300 hover:bg-sky-50"
        >
          <span className="text-3xl">💼</span>
          <span>
            <span className="block font-bold text-slate-900 group-hover:text-sky-600">
              Postular a otras vacantes
            </span>
            <span className="block text-sm text-slate-500">
              Completa este formulario y te avisamos cuando haya una vacante compatible contigo.
            </span>
          </span>
        </a>

        <a
          href="https://bypsolutionsbpo.com/aitrainer/gana-con-ia"
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 transition hover:border-sky-300 hover:bg-sky-50"
        >
          <span className="text-3xl">💰</span>
          <span>
            <span className="block font-bold text-slate-900 group-hover:text-sky-600">
              Ganar refiriendo comercios
            </span>
            <span className="block text-sm text-slate-500">
              Gana ingresos por referirnos comercios que quieran participar en el estudio. Conoce
              todas las actividades comerciales compatibles en este quiz interactivo.
            </span>
          </span>
        </a>

        <a
          href="https://wa.me/584128913842?text=Hola%20Ra%C3%BAl%2C%20quiero%20referir%20comercios%20para%20el%20estudio%20de%20recolecci%C3%B3n%20de%20datos%20para%20IA."
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-4 rounded-2xl border border-sky-200 bg-sky-50 p-5 transition hover:border-sky-300"
        >
          <span className="text-3xl">📱</span>
          <span>
            <span className="block font-bold text-sky-700">¿Quieres referir comercios?</span>
            <span className="block text-sm text-slate-600">
              Contacta por WhatsApp al <strong>+58 412 8913842</strong> con Raúl para obtener más
              información.
            </span>
          </span>
        </a>
      </div>

      <button
        onClick={onRestart}
        className="mt-8 w-full rounded-2xl border border-slate-200 bg-white py-4 text-sm font-semibold text-slate-500 transition hover:bg-slate-50"
      >
        ↺ Volver al inicio del quiz
      </button>
    </div>
  );
}
