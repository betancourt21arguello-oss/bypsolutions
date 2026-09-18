import type { FormErrors, FormState, MetodoPago } from "../types";
import { Field, TextInput } from "./Field";

type Metodo = Exclude<MetodoPago, "">;

const OPCIONES: {
  id: Metodo;
  badge: string;
  titulo: string;
  subtitulo: string;
  descripcion: string;
}[] = [
  {
    id: "binance",
    badge: "BN",
    titulo: "Binance",
    subtitulo: "Binance ID",
    descripcion: "Pago a tu cuenta Binance (USDt / USDC).",
  },
  {
    id: "usdt",
    badge: "₮",
    titulo: "USDt",
    subtitulo: "Wallet red ERC20",
    descripcion: "Transferencia USDt a tu wallet ERC20.",
  },
  {
    id: "pago_movil",
    badge: "PM",
    titulo: "Pago Móvil",
    subtitulo: "Tasa Binance",
    descripcion: "Pago en bolívares a la tasa Binance del día.",
  },
];

interface Props {
  form: FormState;
  errors: FormErrors;
  setField: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
}

/** Selección del método de pago + campos condicionales de cada método. */
export default function MetodoPagoFields({ form, errors, setField }: Props) {
  const seleccionado = form.metodoPago as Metodo | "";

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-3">
        {OPCIONES.map((opcion) => {
          const activo = seleccionado === opcion.id;
          return (
            <button
              key={opcion.id}
              type="button"
              aria-pressed={activo}
              onClick={() => setField("metodoPago", opcion.id)}
              className={`flex h-full flex-col items-start gap-2 rounded-2xl border-[1.5px] p-4 text-left transition ${
                activo
                  ? "border-[#d4a017] bg-[#d4a017]/10 shadow-[0_6px_20px_rgba(212,160,23,0.16)]"
                  : "border-slate-200 bg-white hover:border-[#1a2b5e]/30"
              }`}
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-xl text-[13px] font-extrabold ${
                  activo ? "bg-[#1a2b5e] text-[#e8c252]" : "bg-slate-100 text-[#1a2b5e]"
                }`}
              >
                {opcion.badge}
              </span>
              <span className="text-[15px] font-extrabold text-[#1a2b5e]">{opcion.titulo}</span>
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#d4a017]">
                {opcion.subtitulo}
              </span>
              <span className="text-[12px] leading-5 text-slate-500">{opcion.descripcion}</span>
            </button>
          );
        })}
      </div>

      {errors.metodoPago ? (
        <p className="mt-2 text-[11px] font-semibold text-red-600">{errors.metodoPago}</p>
      ) : null}

      {seleccionado === "binance" ? (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
          <Field
            label="Binance ID"
            htmlFor="binanceId"
            required
            error={errors.binanceId}
            hint="Lo encuentras en Binance → Perfil → ID (solo números)."
          >
            <TextInput
              id="binanceId"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Ej: 123456789"
              value={form.binanceId}
              invalid={Boolean(errors.binanceId)}
              onChange={(e) => setField("binanceId", e.target.value)}
            />
          </Field>
        </div>
      ) : null}

      {seleccionado === "usdt" ? (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
          <Field
            label="Wallet USDt (ERC20)"
            htmlFor="usdtWallet"
            required
            error={errors.usdtWallet}
            hint="Dirección de tu wallet en la red Ethereum (ERC20). Verifica la red antes de enviarla."
          >
            <TextInput
              id="usdtWallet"
              autoComplete="off"
              spellCheck={false}
              placeholder="0x..."
              value={form.usdtWallet}
              invalid={Boolean(errors.usdtWallet)}
              onChange={(e) => setField("usdtWallet", e.target.value)}
            />
          </Field>
        </div>
      ) : null}

      {seleccionado === "pago_movil" ? (
        <div className="mt-4 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-3">
          <Field label="Celular" htmlFor="pmCelular" required error={errors.pmCelular}>
            <TextInput
              id="pmCelular"
              inputMode="tel"
              placeholder="0412xxxxxxx"
              value={form.pmCelular}
              invalid={Boolean(errors.pmCelular)}
              onChange={(e) => setField("pmCelular", e.target.value)}
            />
          </Field>
          <Field label="Banco" htmlFor="pmBanco" required error={errors.pmBanco}>
            <TextInput
              id="pmBanco"
              placeholder="Ej: Banesco"
              value={form.pmBanco}
              invalid={Boolean(errors.pmBanco)}
              onChange={(e) => setField("pmBanco", e.target.value)}
            />
          </Field>
          <Field label="Cédula del titular" htmlFor="pmCedula" required error={errors.pmCedula}>
            <TextInput
              id="pmCedula"
              inputMode="numeric"
              placeholder="V-12345678"
              value={form.pmCedula}
              invalid={Boolean(errors.pmCedula)}
              onChange={(e) => setField("pmCedula", e.target.value)}
            />
          </Field>
          <p className="text-[11px] text-slate-400 sm:col-span-3">
            El pago móvil se calcula a la tasa Binance del día de pago.
          </p>
        </div>
      ) : null}
    </div>
  );
}