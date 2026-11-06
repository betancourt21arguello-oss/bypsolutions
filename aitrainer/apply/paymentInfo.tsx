// ============================================================
// Metodo de pago: copy, validacion y presentacion
// ------------------------------------------------------------
// Este modulo es la UNICA fuente de la copy y de las reglas del pago, y lo
// usan los dos sitios que la muestran:
//
//   - el paso 5 del formulario (`/aitrainer/apply/`), y
//   - el portal suelto (`/aitrainer/apply/addpaymentmethod?id=...&t=...`).
//
// Que esten aqui y no duplicados es a proposito: si el texto del pago cambia
// un dia (el dia de corte cambia, o el plazo de pago), tiene que cambiar en
// los dos sitios a la vez. Si estuviera copiado en cada componente, tarde o
// temprano uno de los dos se queda viejo y el candidato lee dos reglas
// distintas.
//
// La validacion del Binance ID vive aqui tambien, por el mismo motivo: el
// portal tiene que rechazar exactamente lo mismo que el formulario, o el
// candidato podria pasar un valor aqui que el otro sitio no acepta.
// ============================================================

import { CalendarDays, Clock, Wallet } from "lucide-react";

/** Copy del paso de pago. Se renderiza en el wizard y en el portal. */
export const PAYMENT_COPY = {
  title: "Método de pago",
  intro:
    "Te pagamos por Binance. Registra aquí tu Binance ID para que el pago llegue directo a tu cuenta.",
  rulesTitle: "Pago mensual",
  rules: [
    "Se realiza entre el 5 y el 10 de cada mes.",
    "Se paga todo lo generado en el mes calendario: del primer día al último día del mes.",
    "El corte cierra el último día a las 8:00 p. m. y el nuevo período arranca el primer día a las 8:01 p. m.",
  ],
  badge: "Entre el 5 y el 10 de cada mes",
  fieldLabel: "Binance ID",
  fieldPh: "Ej: 43803038",
  whereToFind:
    "En la app de Binance: Wallet → Pay → Binance ID. Es el número que aparece arriba, no tu correo.",
  skipLabel: "Lo lleno en otro momento",
  skipHint:
    "No pasa nada: guárdalo y tu reclutador te enviará un enlace para agregarlo después.",
  confirmLabel:
    "Confirmo que este Binance ID es mío y que está verificado con mi número de teléfono.",
  submit: "Guardar mi Binance ID",
  submitting: "Guardando…",
} as const;

/**
 * Normaliza lo que escribe el candidato para comparar o guardar.
 *
 * Binance muestra el ID como "4380 3038" y mucha gente lo copia con el
 * espacio o con un guion. El RPC normaliza igual, pero hacerlo aqui tambien
 * evita mandar basura y hace que el campo se vea limpio al escribir.
 */
export function normalizeBinanceId(value: string): string {
  return (value || "").replace(/[\s-]+/g, "").trim();
}

/**
 * Valida el Binance ID.
 *
 * Deliberadamente PERMISIVA. Binance usa dos formatos segun la antiguedad de
 * la cuenta: el numerico corto (`43803038`) y el legacy `usuario@12345678`.
 * Aceptamos ambos y solo exigimos 6 caracteres, porque el costo de rechazar a
 * alguien que si tiene la cuenta correcta es alto (no cobra, pierde el
 * trabajo) mientras que el de aceptar un valor raro es cero: el pago se
 * revisa antes de enviarse.
 */
export function validateBinanceId(value: string): string | null {
  const id = normalizeBinanceId(value);
  if (!id) return "Ingresa tu Binance ID.";
  if (id.length < 6) return "Tu Binance ID es demasiado corto. Verifícalo en la app de Binance.";
  if (!/^[a-zA-Z0-9@._-]+$/.test(id)) {
    return "El Binance ID solo puede tener letras, números y el símbolo @.";
  }
  return null;
}

/** Enmascara un ID para mostrarlo sin exponerlo entero. */
export function maskBinanceId(value: string | null | undefined): string | null {
  const id = normalizeBinanceId(value || "");
  if (!id) return null;
  return `******* ${id.slice(-4)}`;
}

/**
 * Tarjeta con las reglas del pago. Se usa tal cual en el wizard y en el
 * portal, para que las dos pantallas sean literalmente la misma explicacion.
 */
export function PaymentRules() {
  return (
    <div
      className="rounded-2xl p-4"
      style={{
        background: "rgba(255,255,255,0.7)",
        border: "1px solid var(--line)",
      }}
    >
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <span className="chip">
          <Wallet size={13} aria-hidden /> {PAYMENT_COPY.badge}
        </span>
      </div>

      <p className="text-sm font-bold flex items-center gap-2">
        <CalendarDays size={14} aria-hidden /> {PAYMENT_COPY.rulesTitle}
      </p>

      <ul className="mt-2 space-y-2">
        {PAYMENT_COPY.rules.map((rule) => (
          <li key={rule} className="flex items-start gap-2 text-sm">
            <span
              aria-hidden
              className="mt-2 shrink-0 h-1.5 w-1.5 rounded-full"
              style={{ background: "var(--accent-2)" }}
            />
            <span style={{ color: "var(--text)" }}>{rule}</span>
          </li>
        ))}
      </ul>

      <p
        className="mt-3 pt-3 text-xs flex items-start gap-1.5"
        style={{ borderTop: "1px solid var(--line)", color: "var(--muted)" }}
      >
        <Clock size={12} className="mt-0.5 shrink-0" aria-hidden />
        Lo generado hasta el cierre del mes se paga entre el 5 y el 10 del
        siguiente.
      </p>
    </div>
  );
}

/**
 * Campo del Binance ID con su boton de "Pegar".
 *
 * El boton existe por una razon muy concreta: el Binance ID esta en la app de
 * Binance, y en un celular lo normal es copiarlo ahi y pegarlo aca. Sin el
 * boton, el candidato tiene que pasar del otro lado a escribirlo a mano, que
 * es justo donde se cuelan los errores de tecleo.
 */
export function BinanceIdField({
  value,
  onChange,
  disabled,
  error,
  id = "binance-id",
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  error?: string | null;
  id?: string;
}) {
  return (
    <div>
      <label className="label block mb-1" htmlFor={id}>
        {PAYMENT_COPY.fieldLabel}
      </label>
      <div className="relative">
        <Wallet
          size={16}
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
          style={{ color: "var(--muted)" }}
        />
        <input
          id={id}
          className="field mono"
          style={{ paddingLeft: 38, paddingRight: 74 }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={PAYMENT_COPY.fieldPh}
          inputMode="numeric"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={async () => {
            try {
              const text = await navigator.clipboard.readText();
              if (text) onChange(normalizeBinanceId(text));
            } catch {
              // Sin permiso de portapapeles (pasa en http:// o sin permiso).
              // No es un error: el campo sigue escribiendose a mano.
            }
          }}
          className="btn btn-ghost absolute right-1.5 top-1/2 -translate-y-1/2 text-xs"
          style={{ padding: "6px 10px" }}
        >
          Pegar
        </button>
      </div>

      <p className="mt-1.5 text-xs" style={{ color: "var(--muted)" }}>
        {PAYMENT_COPY.whereToFind}
      </p>

      {error && (
        <p
          id={`${id}-error`}
          className="mt-2 text-xs font-semibold"
          style={{ color: "var(--bad)" }}
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}
