export type SuccessMode = "comodato" | "compra" | "propio" | "propio_exp";
export type MinuteState = "idle" | "pending" | "ok" | "error";

const APP_URL = "https://bypsolutionsbpo.com/aitrainer/app/";

export function SuccessStep({
  mode,
  name,
  minute,
  minuteState,
}: {
  mode: SuccessMode;
  name: string;
  minute: { email: string; password: string } | null;
  minuteState: MinuteState;
}) {
  const primerNombre = name.trim().split(/\s+/)[0] ?? "";
  return (
    <div className="mx-auto w-full max-w-2xl animate-step">
      <div className="rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-sm md:p-10">
        <p className="text-5xl">🎉</p>
        <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
          {primerNombre ? `¡${primerNombre}, haz aplicado correctamente!` : "¡Haz aplicado correctamente!"}
        </h2>

        {mode === "comodato" && (
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-slate-600">
            Tu solicitud de headmount en comodato quedó registrada. Un supervisor revisará tu postulación y te
            contactará por WhatsApp.
          </p>
        )}

        {mode === "compra" && (
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-slate-600">
            Una vez que recibas el headmount que compraste, recibirás el acceso para iniciar a grabar. Para más
            información, contacta a tu asesor de ventas por Mercado Libre, de donde compraste el headmount.
          </p>
        )}

        {mode === "propio" && (
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-slate-600">
            Tu postulación quedó registrada. Un supervisor te contactará por WhatsApp para activar tu acceso.
          </p>
        )}

        {mode === "propio_exp" && (
          <div className="mt-6 space-y-5 text-left">
            {minuteState === "pending" && (
              <p className="text-center text-sm font-semibold text-sky-700">Creando tu cuenta de grabación…</p>
            )}

            {minuteState === "ok" && minute && (
              <>
                <p className="text-center text-xl font-bold text-sky-700">Ya puedes iniciar a grabar</p>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Tus credenciales de grabación</p>
                  <p className="mt-3 text-sm text-slate-600">Correo de grabación</p>
                  <p className="break-all font-mono text-base font-semibold text-slate-900">{minute.email}</p>
                  <p className="mt-3 text-sm text-slate-600">Clave de grabación</p>
                  <p className="break-all font-mono text-base font-semibold text-slate-900">{minute.password}</p>
                </div>
              </>
            )}

            {minuteState === "error" && (
              <p className="text-center text-sm font-semibold text-amber-700">
                Tu acceso se está configurando. Si ya tienes cuenta de grabación, usa tu clave actual; si necesitas
                ayuda, escríbenos por WhatsApp.
              </p>
            )}

            <a
              href={APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center rounded-2xl bg-gradient-to-r from-sky-500 to-blue-500 px-6 py-4 text-lg font-bold text-white shadow-lg shadow-sky-500/25"
            >
              Ir a tu App interna →
            </a>
            <p className="text-center text-xs text-slate-500">
              Con tus mismas credenciales de grabación configuras tu método de pago y controlas tus sesiones de
              grabación.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
