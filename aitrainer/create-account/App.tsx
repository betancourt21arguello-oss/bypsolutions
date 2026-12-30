import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Loader2,
  Mail,
  Plus,
  ShieldCheck,
} from "lucide-react";
import {
  createSuffixAccount,
  emailIsRegistered,
  fetchMinuteOrgs,
  type MinuteOrg,
} from "./supabaseClient";
import { I18N } from "./strings";

const LOGO = "https://bypsolutionsbpo.com/img/logo.png";

const PAGE_BACKGROUND =
  "radial-gradient(1200px 650px at 85% -10%, rgba(183, 156, 255, 0.32), transparent 62%), radial-gradient(900px 520px at 0% 15%, rgba(154, 215, 229, 0.30), transparent 62%), radial-gradient(900px 700px at 50% 120%, rgba(255, 215, 186, 0.28), transparent 60%), linear-gradient(180deg, #fbfdff 0%, #f7fbff 52%, #fffaf6 100%)";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Misma regla que valida el servidor (minute-account-create).
const SUFFIX_RE = /^[a-z0-9]([a-z0-9._-]{0,28}[a-z0-9])?$/;
const LOOKUP_DELAY_MS = 350;

type Lookup = "idle" | "searching" | "found" | "missing" | "error";

export default function CreateAccountApp() {
  const [email, setEmail] = useState("");
  const [lookup, setLookup] = useState<Lookup>("idle");
  const [suffix, setSuffix] = useState("");
  const [code, setCode] = useState("");
  const [orgs, setOrgs] = useState<MinuteOrg[] | null>(null);
  const [orgsError, setOrgsError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ email: string; existing: boolean } | null>(null);
  const lookupSeq = useRef(0);
  const lookupTimer = useRef<number | undefined>(undefined);
  const suffixRef = useRef<HTMLInputElement>(null);

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedSuffix = suffix.trim().toLowerCase().replace(/^\+/, "");
  const suffixValid = SUFFIX_RE.test(normalizedSuffix);
  const at = normalizedEmail.lastIndexOf("@");
  const newEmail =
    lookup === "found" && suffixValid
      ? `${normalizedEmail.slice(0, at)}+${normalizedSuffix}${normalizedEmail.slice(at)}`
      : null;
  const ready = Boolean(newEmail && code) && !busy;

  const loadOrgs = useCallback(() => {
    setOrgsError(false);
    fetchMinuteOrgs()
      .then(setOrgs)
      .catch(() => setOrgsError(true));
  }, []);

  useEffect(loadOrgs, [loadOrgs]);

  // Solo cuenta la respuesta de la última búsqueda: las anteriores pueden
  // llegar tarde, cuando el correo ya cambió.
  const search = useCallback(async (value: string): Promise<boolean> => {
    const seq = ++lookupSeq.current;
    setLookup("searching");
    try {
      const found = await emailIsRegistered(value);
      if (seq !== lookupSeq.current) return false;
      setLookup(found ? "found" : "missing");
      return found;
    } catch {
      if (seq === lookupSeq.current) setLookup("error");
      return false;
    }
  }, []);

  useEffect(() => {
    lookupSeq.current += 1;
    setLookup("idle");
    if (!EMAIL_RE.test(normalizedEmail)) return;
    lookupTimer.current = window.setTimeout(() => void search(normalizedEmail), LOOKUP_DELAY_MS);
    return () => window.clearTimeout(lookupTimer.current);
  }, [normalizedEmail, search]);

  const onEmailKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (!EMAIL_RE.test(normalizedEmail)) return;
    window.clearTimeout(lookupTimer.current); // Enter busca ya; no repetir la búsqueda automática.
    if (lookup === "found" || (await search(normalizedEmail))) suffixRef.current?.focus();
  };

  const reset = () => {
    setEmail("");
    setSuffix("");
    setCode("");
    setError(null);
    setCreated(null);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setError(null);
    setBusy(true);
    try {
      const result = await createSuffixAccount({
        email: normalizedEmail,
        suffix: normalizedSuffix,
        code,
      });
      if (result.ok && result.email) {
        setCreated({ email: result.email, existing: result.status === "already_exists" });
        return;
      }
      setError(result.error || I18N.errorGeneric);
    } catch (err) {
      console.error("minute-account-create (suffix) failed:", err);
      setError(I18N.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BACKGROUND }}>
        <div className="glass-strong p-8 max-w-md w-full text-center fade-in">
          <CheckCircle2 className="mx-auto w-12 h-12 text-emerald-500 mb-4" aria-hidden />
          <h1 className="text-2xl font-bold text-[#172033] mb-2">
            {created.existing ? I18N.successExisting : I18N.successTitle}
          </h1>
          <p className="text-zinc-600 mb-6">
            {created.existing ? I18N.successExistingMsg : I18N.successMsg}
          </p>

          <div className="mb-6 p-4 rounded-xl bg-emerald-400/10 border border-emerald-400/20 text-left">
            <p className="label block mb-1">{I18N.emailSummaryLabel}</p>
            <p className="font-semibold text-[#172033] break-all">{created.email}</p>
          </div>

          <button type="button" onClick={reset} className="btn btn-primary w-full justify-center">
            {I18N.createAnother}
          </button>
        </div>
      </div>
    );
  }

  const suffixInvalid = normalizedSuffix.length > 0 && !suffixValid;

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BACKGROUND }}>
      <div className="glass-strong p-8 max-w-md w-full fade-in">
        <div className="flex items-center gap-3 mb-6">
          <img
            src={LOGO}
            alt=""
            className="h-9 w-auto"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
          <ShieldCheck className="w-6 h-6 text-violet-400" aria-hidden />
          <span className="font-bold text-lg text-[#172033] grad-text">{I18N.brand}</span>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-rose-400/10 border border-rose-400/20 text-rose-600 text-sm" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={onSubmit} noValidate aria-label={I18N.formLabel}>
          <div className="space-y-4">
            <div>
              <label className="label block mb-2" htmlFor="create-account-email">
                {I18N.emailLabel}
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <input
                  id="create-account-email"
                  className="field"
                  style={{ paddingLeft: 38, paddingRight: 40 }}
                  type="email"
                  inputMode="email"
                  enterKeyHint="search"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={I18N.emailPh}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => void onEmailKeyDown(e)}
                  disabled={busy}
                  aria-invalid={lookup === "missing"}
                  aria-describedby="create-account-email-status"
                />
                {lookup === "searching" && (
                  <Loader2
                    size={16}
                    aria-hidden
                    className="animate-spin pointer-events-none absolute right-3 top-1/2 -mt-2 text-zinc-400"
                  />
                )}
                {lookup === "found" && (
                  <CheckCircle2
                    size={16}
                    aria-hidden
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500"
                  />
                )}
              </div>
              <p
                id="create-account-email-status"
                role="status"
                className={`mt-1.5 min-h-4 text-xs ${
                  lookup === "found"
                    ? "text-emerald-700"
                    : lookup === "missing" || lookup === "error"
                      ? "text-rose-600"
                      : "text-zinc-500"
                }`}
              >
                {lookup === "searching" && I18N.emailSearching}
                {lookup === "found" && I18N.emailFound}
                {lookup === "missing" && I18N.emailNotFound}
                {lookup === "error" && I18N.emailLookupError}
              </p>
            </div>

            <div>
              <label className="label block mb-2" htmlFor="create-account-suffix">
                {I18N.suffixLabel}
              </label>
              <div className="relative">
                <Plus
                  size={16}
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <input
                  ref={suffixRef}
                  id="create-account-suffix"
                  className="field"
                  style={{ paddingLeft: 38 }}
                  type="text"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={31}
                  placeholder={I18N.suffixPh}
                  value={suffix}
                  onChange={(e) => setSuffix(e.target.value)}
                  disabled={busy}
                  aria-invalid={suffixInvalid}
                  aria-describedby={suffixInvalid ? "create-account-suffix-error" : undefined}
                />
              </div>
              {suffixInvalid && (
                <p id="create-account-suffix-error" className="mt-1.5 text-xs text-rose-600">
                  {I18N.suffixInvalid}
                </p>
              )}
            </div>

            <div>
              <label className="label block mb-2" htmlFor="create-account-code">
                {I18N.codeLabel}
              </label>
              <div className="relative">
                <Building2
                  size={16}
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                />
                <select
                  id="create-account-code"
                  className="field"
                  style={{ paddingLeft: 38 }}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  disabled={busy || !orgs?.length}
                >
                  <option value="">
                    {orgs
                      ? orgs.length
                        ? I18N.codePh
                        : I18N.codeEmpty
                      : orgsError
                        ? I18N.codeError
                        : I18N.codeLoading}
                  </option>
                  {orgs?.map((o) => (
                    <option key={o.org} value={o.org}>
                      {o.titulo ? `${o.org} — ${o.titulo}` : o.org}
                    </option>
                  ))}
                </select>
              </div>
              {orgsError && (
                <button type="button" onClick={loadOrgs} className="mt-1.5 text-xs font-semibold text-violet-700 underline">
                  {I18N.retry}
                </button>
              )}
            </div>
          </div>

          {newEmail && (
            <p className="mt-5 text-sm text-zinc-600">
              {I18N.preview} <strong className="break-all text-[#172033]">{newEmail}</strong>
            </p>
          )}

          <button
            type="submit"
            disabled={!ready}
            className="btn btn-primary w-full justify-center mt-6 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {busy ? I18N.creating : I18N.createAccount}
            {!busy && <ArrowRight size={16} aria-hidden />}
          </button>
        </form>
      </div>
    </div>
  );
}
