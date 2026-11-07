// ============================================================
// Wallet USDT (BEP-20)
// ------------------------------------------------------------
// El Tier 2 cobra en USDT por BNB Smart Chain, asi que ademas del Binance ID
// se pide la wallet. La validacion es estricta a proposito: una direccion mal
// escrita manda el pago a una cuenta que no existe y no se puede recuperar.
//
// 0x + 40 caracteres hexadecimales. Se acepta mayusculas y minusculas (no se
// valida checksum EIP-55 porque el candidato suele copiar en minusculas).
// ============================================================

import { Copy, Wallet } from "lucide-react";

export function normalizeWallet(value: string): string {
  return (value || "").trim();
}

export function validateUsdtWallet(value: string): string | null {
  const wallet = normalizeWallet(value);
  if (!wallet) return "Ingresa tu wallet USDT.";
  if (!/^0x[a-fA-F0-9]{40}$/.test(wallet)) {
    return "La wallet debe ser una dirección BEP-20 válida (0x + 40 caracteres).";
  }
  return null;
}

export function UsdtWalletField({
  value,
  onChange,
  disabled,
  error,
  id = "usdt-wallet",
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
        Wallet USDT (BEP-20)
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
          placeholder="Ej: 0x1234..."
          inputMode="text"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={async () => {
            try {
              const text = await navigator.clipboard.readText();
              if (text) onChange(normalizeWallet(text));
            } catch {
              /* sin permiso de portapapeles: se escribe a mano */
            }
          }}
          className="btn btn-ghost absolute right-1.5 top-1/2 -translate-y-1/2 text-xs"
          style={{ padding: "6px 10px" }}
        >
          <Copy size={12} aria-hidden /> Pegar
        </button>
      </div>

      <p id={`${id}-hint`} className="mt-1.5 text-xs" style={{ color: "var(--muted)" }}>
        En Binance: Wallet → Retiro → USDT → Red BNB Smart Chain (BEP-20).
      </p>
      <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
        La wallet debe ser una dirección BEP-20 válida (0x + 40 caracteres).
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
