"use client";

import {
  ETIQUETA_MARCA,
  MARCA_DE_CHOICE,
  mensajeBloqueo,
  tituloBloqueo,
  type DeviceDetection,
  type EquipoVeredicto,
  type PhoneChoice,
} from "@/lib/device-check";

/** Mensaje obligatorio del filtro estricto de compatibilidad. */
export const MENSAJE_DISPOSITIVO_COMPATIBLE =
  "Por favor completa este formulario desde el dispositivo compatible que vas a usar.";

const NOTA_TIEMPO =
  "Un dato para cuidarte el tiempo: la app con la que se recogen los datos reconoce el equipo real. Por eso el registro se hace desde tu propio celular: así tus horas se pueden revisar y pagar sin tropiezos.";

/* ------------------------------ Verificando… ------------------------------ */

export function DeviceChecking({ declarado }: { declarado: PhoneChoice }) {
  return (
    <div className="animate-step mx-auto w-full max-w-2xl rounded-3xl border border-slate-200/80 bg-white p-8 shadow-sm md:p-12">
      <div className="flex items-center gap-4">
        <span className="h-10 w-10 shrink-0 animate-spin rounded-full border-4 border-sky-100 border-t-sky-500" />
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 md:text-2xl">
            Verificando tu equipo…
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Estamos comparando tu {ETIQUETA_MARCA[MARCA_DE_CHOICE[declarado]]} con el equipo desde
            el que estás entrando. Toma un segundo.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ----------------- Filtro estricto: el equipo no coincide ---------------- */

export function DeviceBlocked({
  declarado,
  det,
  veredicto,
  onRetry,
  onExit,
}: {
  declarado: PhoneChoice;
  det: DeviceDetection;
  veredicto: EquipoVeredicto;
  /** Volver a elegir el modelo (paso 1). */
  onRetry: () => void;
  /** Salir del proceso: no tiene el equipo compatible. */
  onExit: () => void;
}) {
  const etiqueta = ETIQUETA_MARCA[MARCA_DE_CHOICE[declarado]];
  const detectado = det.modelo || veredicto.detalle;

  return (
    <div className="animate-step mx-auto w-full max-w-2xl rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm md:p-10">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-4xl">
        📵
      </div>

      <h2 className="text-2xl font-bold leading-tight tracking-tight text-slate-900 md:text-3xl">
        {tituloBloqueo(veredicto)}
      </h2>

      {/* Mensaje obligatorio del filtro estricto */}
      <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-5">
        <p className="text-base font-bold leading-relaxed text-rose-800">
          {MENSAJE_DISPOSITIVO_COMPATIBLE}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-rose-700/90">
          Es un filtro estricto: la app con la que recolectamos los datos funciona con iPhone 12,
          Samsung Galaxy S21 o Google Pixel 6 en adelante, y reconoce el equipo real. Si el celular
          desde el que entras no es el mismo con el que vas a grabar, tu trabajo no se puede validar
          ni pagar.
        </p>
      </div>

      <p className="mt-5 text-sm leading-relaxed text-slate-600">
        {mensajeBloqueo(declarado, veredicto)}
      </p>

      {detectado && (
        <p className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-500">
          <span>Detectamos:</span>
          <span className="rounded-md bg-white px-2 py-0.5 font-mono text-slate-700 ring-1 ring-slate-200">
            {detectado}
          </span>
          <span className="font-normal">
            · Elegiste: <strong className="font-semibold">{etiqueta}</strong>
          </span>
        </p>
      )}

      <div className="mt-7 grid gap-3">
        <button
          onClick={onRetry}
          className="w-full rounded-2xl bg-gradient-to-r from-sky-500 to-blue-500 px-6 py-4 text-base font-bold text-white shadow-lg shadow-sky-500/25 transition hover:from-sky-600 hover:to-blue-600"
        >
          Volver a elegir mi equipo
        </button>
        <button
          onClick={onExit}
          className="w-full rounded-2xl border border-slate-200 bg-white px-6 py-4 text-sm font-semibold text-slate-500 transition hover:bg-slate-50"
        >
          No tengo un equipo compatible
        </button>
      </div>

      <p className="mt-6 text-xs leading-relaxed text-slate-400">{NOTA_TIEMPO}</p>
    </div>
  );
}

/* ---------------- Confirmación del modelo real del iPhone ---------------- */

export function DeviceIphoneConfirm({
  onYes,
  onNo,
  onBack,
}: {
  onYes: () => void;
  onNo: () => void;
  onBack: () => void;
}) {
  return (
    <div className="animate-step mx-auto w-full max-w-2xl rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm md:p-10">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-600">
        Confirma tu modelo
      </p>
      <h2 className="mt-2 text-2xl font-bold leading-tight tracking-tight text-slate-900 md:text-3xl">
        ¿Tu iPhone es 12 o más nuevo?
      </h2>
      <p className="mt-3 text-base leading-relaxed text-slate-600">
        Solo necesitamos saber si es lo suficientemente reciente. El iPhone no expone su modelo al
        navegador, así que esta parte la confirmamos contigo.
      </p>

      <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-relaxed text-amber-900">
        Sirve <strong>iPhone 12 en adelante</strong> (12, 13, 14, 15 o más). Si no tienes el
        celular, por favor no apliques: así no te hacemos perder el tiempo.
      </div>

      <div className="mt-6 grid gap-3">
        <button
          onClick={onYes}
          className="w-full rounded-2xl bg-gradient-to-r from-sky-500 to-blue-500 px-6 py-4 text-base font-bold text-white shadow-lg shadow-sky-500/25 transition hover:from-sky-600 hover:to-blue-600"
        >
          Sí, es un iPhone 12 o más nuevo
        </button>
        <button
          onClick={onNo}
          className="w-full rounded-2xl border border-slate-200 bg-white px-6 py-4 text-sm font-semibold text-slate-500 transition hover:bg-slate-50"
        >
          No, es un modelo más antiguo
        </button>
        <button
          onClick={onBack}
          className="w-full rounded-2xl border border-transparent bg-transparent px-6 py-2 text-xs font-semibold text-slate-400 transition hover:text-slate-600"
        >
          ↺ Cambiar de equipo
        </button>
      </div>
    </div>
  );
}
