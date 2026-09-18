import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Field, InlineInput, TextArea, TextInput } from "./components/Field";
import MetodoPagoFields from "./components/MetodoPagoFields";
import SignaturePad from "./components/SignaturePad";
import { fetchOfertaRecords, matchRecord, OFERTA_SHEET_NAME, readReclutadorParam, sheetUrl } from "./sheet";
import { guardarAgenteActivo, HAS_SUPABASE } from "./supabase";
import type { AgenteActivoPayload, FormErrors, FormState, OfertaData, SheetRecord } from "./types";

const LOGO_URL = "https://bypsolutionsbpo.com/img/logo.png";

const EMPTY_FORM: FormState = {
  cedula: "",
  direccion: "",
  metodoPago: "",
  binanceId: "",
  usdtWallet: "",
  pmCelular: "",
  pmBanco: "",
  pmCedula: "",
  acepto: false,
};

const EMPTY_OFERTA: OfertaData = {
  nombreCompleto: "",
  cargo: "",
  salario: "",
  fechaInicio: "",
  frecuenciaPago: "",
};

const CAMPOS_OFERTA: { key: keyof OfertaData; etiqueta: string }[] = [
  { key: "nombreCompleto", etiqueta: "Nombre completo" },
  { key: "cargo", etiqueta: "Cargo" },
  { key: "salario", etiqueta: "Salario" },
  { key: "fechaInicio", etiqueta: "Fecha de inicio" },
  { key: "frecuenciaPago", etiqueta: "Frecuencia de pagos" },
];

type Status = "cargando" | "listo" | "error";

function nuevoFolio(): string {
  const hoy = new Date();
  const stamp = `${hoy.getFullYear()}${String(hoy.getMonth() + 1).padStart(2, "0")}${String(
    hoy.getDate()
  ).padStart(2, "0")}`;
  // 6 chars base36 aleatorios + timestamp base36: el folio es único por
  // construcción y también sirve como llave natural en la tabla.
  const aleatorio = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "0");
  const sufijo = Date.now().toString(36).slice(-4).toUpperCase();
  return `BYP-${stamp}-${aleatorio}${sufijo}`;
}

export default function App() {
  const [reclutador] = useState(() => readReclutadorParam());
  const [status, setStatus] = useState<Status>("cargando");
  const [loadError, setLoadError] = useState("");
  const [records, setRecords] = useState<SheetRecord[]>([]);
  const [registro, setRegistro] = useState<SheetRecord | null>(null);
  const [oferta, setOferta] = useState<OfertaData>(EMPTY_OFERTA);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [firma, setFirma] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [folio, setFolio] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setStatus("cargando");
    setLoadError("");
    try {
      const rows = await fetchOfertaRecords();
      setRecords(rows);
      const encontrado = matchRecord(rows, readReclutadorParam());
      setRegistro(encontrado);
      setOferta(
        encontrado
          ? {
              nombreCompleto: encontrado.nombreCompleto || encontrado.nombre,
              cargo: encontrado.cargo,
              salario: encontrado.salario,
              fechaInicio: encontrado.fechaInicio,
              frecuenciaPago: encontrado.frecuenciaPago,
            }
          : EMPTY_OFERTA
      );
      setStatus("listo");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "No se pudo leer la hoja de reclutamiento.");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const setField = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const setOfertaField = useCallback((key: keyof OfertaData, value: string) => {
    setOferta((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  /** Campos que la hoja todavía no trae y deben completarse a mano. */
  const faltantes = useMemo(
    () => CAMPOS_OFERTA.filter((c) => oferta[c.key].trim() === "").map((c) => c.etiqueta),
    [oferta]
  );

  const resumenPago = useMemo(() => {
    if (form.metodoPago === "binance") return `Binance ID ${form.binanceId.trim() || "—"}`;
    if (form.metodoPago === "usdt") return `USDt ERC20 ${form.usdtWallet.trim() || "—"}`;
    if (form.metodoPago === "pago_movil") {
      return `Pago Móvil ${form.pmCelular.trim() || "—"} · ${form.pmBanco.trim() || "—"} · ${
        form.pmCedula.trim() || "—"
      } (tasa Binance)`;
    }
    return "—";
  }, [form]);

  const validate = (): FormErrors => {
    const errs: FormErrors = {};

    CAMPOS_OFERTA.forEach(({ key }) => {
      if (oferta[key].trim() === "") {
        errs[key] = `Falta ${CAMPOS_OFERTA.find((c) => c.key === key)?.etiqueta.toLowerCase()}.`;
      }
    });

    if (form.cedula.trim().replace(/[^0-9]/g, "").length < 6) {
      errs.cedula = "Ingresa una cédula válida.";
    }
    if (form.direccion.trim().length < 10) {
      errs.direccion = "Ingresa la dirección completa (mínimo 10 caracteres).";
    }
    if (!form.metodoPago) {
      errs.metodoPago = "Selecciona el método de pago.";
    }
    if (form.metodoPago === "binance" && form.binanceId.trim() === "") {
      errs.binanceId = "Ingresa tu Binance ID.";
    }
    if (form.metodoPago === "usdt" && form.usdtWallet.trim() === "") {
      errs.usdtWallet = "Ingresa tu dirección de wallet ERC20.";
    }
    if (form.metodoPago === "pago_movil") {
      if (form.pmCelular.trim() === "") errs.pmCelular = "Ingresa el celular.";
      if (form.pmBanco.trim() === "") errs.pmBanco = "Ingresa el banco.";
      if (form.pmCedula.trim() === "") errs.pmCedula = "Ingresa la cédula del titular.";
    }
    if (!firma) {
      errs.firma = "Dibuja tu firma para aceptar la oferta.";
    }
    if (!form.acepto) {
      errs.acepto = "Debes aceptar la cláusula para continuar.";
    }

    return errs;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaveError("");
    const errs = validate();
    setErrors(errs);

    const primero = Object.keys(errs)[0];
    if (primero) {
      const destino =
        document.getElementById(primero) || document.getElementById("form-oferta");
      destino?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    if (!HAS_SUPABASE) {
      setSaveError(
        "El formulario no está conectado a la base de datos. Avisa a tu reclutador de ByP Solutions."
      );
      return;
    }

    const folioGenerado = nuevoFolio();
    const payload: AgenteActivoPayload = {
      folio: folioGenerado,
      nombre: registro?.nombre || reclutador || null,
      nombre_completo: oferta.nombreCompleto.trim(),
      cargo: oferta.cargo.trim(),
      salario: oferta.salario.trim(),
      fecha_inicio: oferta.fechaInicio.trim(),
      frecuencia_pago: oferta.frecuenciaPago.trim(),
      cedula: form.cedula.trim(),
      direccion: form.direccion.trim(),
      metodo_pago: form.metodoPago as Exclude<FormState["metodoPago"], "">,
      binance_id: form.metodoPago === "binance" ? form.binanceId.trim() : null,
      usdt_wallet: form.metodoPago === "usdt" ? form.usdtWallet.trim() : null,
      pm_celular: form.metodoPago === "pago_movil" ? form.pmCelular.trim() : null,
      pm_banco: form.metodoPago === "pago_movil" ? form.pmBanco.trim() : null,
      pm_cedula: form.metodoPago === "pago_movil" ? form.pmCedula.trim() : null,
      firma_data_url: firma as string,
      acepto_terminos: form.acepto,
      reclutador_param: reclutador || null,
      sheet_row: registro?.rowNumber ?? null,
      fuente: "ingreso",
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
    };

    setSaving(true);
    try {
      await guardarAgenteActivo(payload);
      setFolio(folioGenerado);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar tu oferta. Vuelve a intentarlo en un momento."
      );
    } finally {
      setSaving(false);
    }
  };

  if (folio) {
    return (
      <div className="min-h-screen bg-[#f6f9ff] px-3 py-6 sm:px-6 sm:py-10">
        <div className="mx-auto w-full max-w-2xl">
          <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1a2b5e]/10 bg-white px-5 py-4 shadow-[0_4px_24px_rgba(26,43,94,0.06)] print-hidden">
            <img src={LOGO_URL} alt="ByP Solutions" className="h-10 w-auto" />
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#1a2b5e]/55">
              Oferta aceptada
            </span>
          </header>

          <main className="mt-6 rounded-3xl border border-[#1a2b5e]/10 bg-white p-6 shadow-[0_10px_40px_rgba(26,43,94,0.08)] sm:p-9 print-plain">
            <div className="animate-pop mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-3xl text-emerald-600">
              ✓
            </div>
            <h1 className="mt-4 text-center text-[24px] font-extrabold text-[#1a2b5e]">
              ¡Oferta aceptada!
            </h1>
            <p className="mx-auto mt-2 max-w-md text-center text-[13px] leading-6 text-slate-500">
              Gracias, {oferta.nombreCompleto}. Tu oferta laboral quedó registrada en el sistema de
              ByP Solutions BPO.
            </p>
            <p className="mx-auto mt-4 max-w-xs rounded-2xl bg-[#1a2b5e]/5 px-4 py-3 text-center text-[12px] font-bold uppercase tracking-[0.12em] text-[#1a2b5e]">
              Folio {folio}
            </p>

            <dl className="mt-7 space-y-3 border-t border-slate-100 pt-5">
              {[
                { label: "Agente", valor: oferta.nombreCompleto },
                { label: "Cargo", valor: oferta.cargo },
                { label: "Salario mensual", valor: oferta.salario },
                { label: "Fecha de inicio", valor: oferta.fechaInicio },
                { label: "Frecuencia de pagos", valor: oferta.frecuenciaPago },
                { label: "Cédula", valor: form.cedula },
                { label: "Dirección", valor: form.direccion },
                { label: "Método de pago", valor: resumenPago },
              ].map(({ label, valor }) => (
                <div
                  key={label}
                  className="flex flex-wrap gap-x-2 border-b border-slate-100 pb-2 last:border-0"
                >
                  <dt className="w-40 shrink-0 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400">
                    {label}
                  </dt>
                  <dd className="text-[13px] font-semibold text-[#1a2b5e]">{valor || "—"}</dd>
                </div>
              ))}
            </dl>

            {firma ? (
              <div className="mt-6">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400">
                  Firma del agente
                </p>
                <img
                  src={firma}
                  alt="Firma del agente"
                  className="h-24 w-auto max-w-full rounded-xl border border-slate-200 bg-white"
                />
              </div>
            ) : null}

            <p className="mt-6 text-[11px] leading-5 text-slate-400">
              Acepto que todo tema de salario, asuntos de recursos humanos y administrativos deben ser
              discutidos con ByP Solutions y nunca con el cliente directamente.
            </p>

            <div className="mt-7 flex flex-wrap justify-center gap-3 print-hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-2xl bg-[#1a2b5e] px-5 py-3 text-[13px] font-extrabold text-white transition hover:bg-[#2a3f7a]"
              >
                Imprimir / Guardar PDF
              </button>
              <a
                href="https://bypsolutionsbpo.com"
                className="rounded-2xl border border-[#1a2b5e]/15 bg-white px-5 py-3 text-[13px] font-extrabold text-[#1a2b5e] transition hover:bg-[#1a2b5e]/5"
              >
                Ir a bypsolutionsbpo.com
              </a>
            </div>
          </main>

          <footer className="mt-6 text-center print-hidden">
            <p className="text-[11px] font-semibold text-[#1a2b5e]/60">
              ByP Solutions BPO · bypsolutionsbpo.com
            </p>
          </footer>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f9ff] px-3 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl">
        {/* Marca */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1a2b5e]/10 bg-white px-5 py-4 shadow-[0_4px_24px_rgba(26,43,94,0.06)] print-hidden">
          <img src={LOGO_URL} alt="ByP Solutions" className="h-10 w-auto" />
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#1a2b5e]/55">
            Documento de contratación inicial
          </span>
        </header>

        {/* Estado de carga de la hoja */}
        {status === "cargando" ? (
          <div className="mt-5 flex items-center gap-3 rounded-2xl border border-[#1a2b5e]/10 bg-white px-4 py-3 text-[13px] font-semibold text-[#1a2b5e] print-hidden">
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#1a2b5e]/25 border-t-[#1a2b5e]" />
            Cargando los datos de tu oferta…
          </div>
        ) : null}

        {status === "error" ? (
          <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 print-hidden">
            <p className="text-[13px] font-bold text-red-700">
              No se pudieron cargar los datos desde la hoja de reclutamiento
            </p>
            <p className="mt-1 text-[12px] leading-5 text-red-600">{loadError}</p>
            <p className="mt-2 text-[11px] leading-5 text-red-500">
              Puedes continuar igual: completa los datos de la oferta a mano (toca los textos
              subrayados).
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void cargar()}
                className="rounded-xl bg-[#1a2b5e] px-3.5 py-2 text-[12px] font-bold text-white transition hover:bg-[#2a3f7a]"
              >
                Reintentar
              </button>
              <a
                href={sheetUrl()}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-red-200 bg-white px-3.5 py-2 text-[12px] font-bold text-red-700 transition hover:bg-red-100"
              >
                Abrir hoja
              </a>
            </div>
          </div>
        ) : null}

        {status === "listo" && reclutador === "" ? (
          <div className="mt-5 rounded-2xl border border-[#1a2b5e]/15 bg-[#1a2b5e]/5 px-4 py-3 print-hidden">
            <p className="text-[13px] font-bold text-[#1a2b5e]">
              Este enlace no incluye el parámetro <code>?reclutador=</code>
            </p>
            <p className="mt-1 text-[12px] leading-5 text-[#1a2b5e]/70">
              Pide a tu reclutador el enlace correcto (ej.{" "}
              <code>bypsolutionsbpo.com/ingreso?reclutador=Valeria</code>) o completa los datos de
              la oferta a mano antes de firmar.
            </p>
          </div>
        ) : null}

        {status === "listo" && reclutador !== "" && !registro ? (
          <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 print-hidden">
            <p className="text-[13px] font-bold text-amber-800">
              No encontramos «{reclutador}» en la hoja de reclutamiento
            </p>
            <p className="mt-1 text-[12px] leading-5 text-amber-700">
              Buscamos coincidencia exacta en la columna <strong>Nombre</strong> de{" "}
              <strong>{OFERTA_SHEET_NAME}</strong> ({records.length}{" "}
              {records.length === 1 ? "registro" : "registros"} leídos). Verifica el enlace con tu
              reclutador o completa los datos de la oferta a mano.
            </p>
          </div>
        ) : null}

        {status === "listo" && registro ? (
          <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 print-hidden">
            <p className="text-[12px] font-semibold leading-5 text-emerald-800">
              ✓ Datos cargados desde la hoja (fila {registro.rowNumber} · columna A:{" "}
              {registro.nombre}). Revisa el documento: si algo no coincide, toca el texto subrayado y
              corrígelo.
            </p>
          </div>
        ) : null}

        {status === "listo" && faltantes.length > 0 ? (
          <p className="mt-2 rounded-xl bg-[#1a2b5e]/5 px-3 py-2 text-[11px] font-semibold leading-5 text-[#1a2b5e]/70 print-hidden">
            La hoja todavía no tiene estos datos: {faltantes.join(" · ").toLowerCase()}. Complétalos
            antes de firmar.
          </p>
        ) : null}

        {/* Documento */}
        <main className="mt-6 rounded-3xl border border-[#1a2b5e]/10 bg-white p-5 shadow-[0_10px_40px_rgba(26,43,94,0.08)] sm:p-9 print-plain">
          <h1 className="text-center text-[26px] font-extrabold uppercase tracking-[0.04em] text-[#1a2b5e] sm:text-[30px]">
            Oferta Laboral
          </h1>
          <div className="mx-auto mt-3 h-[3px] w-24 rounded-full bg-[#d4a017]" />
          <p className="mt-3 text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            ByP Solutions BPO · bypsolutionsbpo.com
          </p>

          <form id="form-oferta" onSubmit={handleSubmit} className="mt-7 space-y-8" noValidate>
            {/* Oferta */}
            <section className="space-y-4">
              <p className="text-[15px] leading-9 text-slate-700">
                Hola{" "}
                <InlineInput
                  id="nombreCompleto"
                  label="Nombre completo"
                  value={oferta.nombreCompleto}
                  placeholder="Nombre y apellido"
                  invalid={Boolean(errors.nombreCompleto)}
                  onChange={(v) => setOfertaField("nombreCompleto", v)}
                />
                .
              </p>
              <p className="text-[15px] leading-9 text-slate-700">
                La presente funciona como oferta laboral como{" "}
                <InlineInput
                  id="cargo"
                  label="Cargo"
                  value={oferta.cargo}
                  placeholder="Cargo"
                  invalid={Boolean(errors.cargo)}
                  onChange={(v) => setOfertaField("cargo", v)}
                />
                , devengando un salario mensual de{" "}
                <InlineInput
                  id="salario"
                  label="Salario"
                  value={oferta.salario}
                  placeholder="Salario mensual"
                  invalid={Boolean(errors.salario)}
                  onChange={(v) => setOfertaField("salario", v)}
                />
                . Fecha de inicio{" "}
                <InlineInput
                  id="fechaInicio"
                  label="Fecha de inicio"
                  value={oferta.fechaInicio}
                  placeholder="Fecha de inicio"
                  invalid={Boolean(errors.fechaInicio)}
                  onChange={(v) => setOfertaField("fechaInicio", v)}
                />
                . Con frecuencia de pagos{" "}
                <InlineInput
                  id="frecuenciaPago"
                  label="Frecuencia de pagos"
                  value={oferta.frecuenciaPago}
                  placeholder="Frecuencia de pagos"
                  invalid={Boolean(errors.frecuenciaPago)}
                  onChange={(v) => setOfertaField("frecuenciaPago", v)}
                />
                .
              </p>
            </section>

            <hr className="border-slate-100" />

            {/* 1. Datos del agente */}
            <section className="space-y-4">
              <h2 className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#1a2b5e]">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#1a2b5e] text-[11px] text-[#e8c252]">
                  1
                </span>
                Tus datos
              </h2>
              <Field label="Cédula de identidad" htmlFor="cedula" required error={errors.cedula}>
                <TextInput
                  id="cedula"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="V-12345678"
                  value={form.cedula}
                  invalid={Boolean(errors.cedula)}
                  onChange={(e) => setField("cedula", e.target.value)}
                  className="sm:max-w-xs"
                />
              </Field>
              <Field
                label="Dirección de habitación"
                htmlFor="direccion"
                required
                error={errors.direccion}
                hint="Calle, casa/edificio, sector, municipio y estado."
              >
                <TextArea
                  id="direccion"
                  rows={2}
                  autoComplete="off"
                  placeholder="Ej: Av. Principal, Res. Los Álamos, Torre B, Apto 3-C, Maracaibo, Zulia"
                  value={form.direccion}
                  invalid={Boolean(errors.direccion)}
                  onChange={(e) => setField("direccion", e.target.value)}
                />
              </Field>
            </section>

            <hr className="border-slate-100" />

            {/* 2. Método de pago */}
            <section className="space-y-4">
              <h2 className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#1a2b5e]">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#1a2b5e] text-[11px] text-[#e8c252]">
                  2
                </span>
                Método de pago
              </h2>
              <MetodoPagoFields form={form} errors={errors} setField={setField} />
            </section>

            <hr className="border-slate-100" />

            {/* 3. Firma y aceptación */}
            <section id="firma" className="space-y-4">
              <h2 className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#1a2b5e]">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#1a2b5e] text-[11px] text-[#e8c252]">
                  3
                </span>
                Firma y aceptación
              </h2>
              <SignaturePad onChange={setFirma} invalid={Boolean(errors.firma)} />
              {errors.firma ? (
                <p className="text-[11px] font-semibold text-red-600">{errors.firma}</p>
              ) : null}

              <label
                htmlFor="acepto"
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border-[1.5px] p-4 transition ${
                  form.acepto
                    ? "border-[#d4a017] bg-[#d4a017]/8"
                    : errors.acepto
                      ? "border-red-300 bg-red-50/60"
                      : "border-slate-200 bg-slate-50/60"
                }`}
              >
                <input
                  id="acepto"
                  type="checkbox"
                  checked={form.acepto}
                  onChange={(e) => setField("acepto", e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[#1a2b5e]"
                />
                <span className="text-[13px] leading-6 text-slate-700">
                  Acepto que todo tema de salario, asuntos de recursos humanos y administrativos
                  deben ser discutidos con ByP Solutions y nunca con el cliente directamente.
                </span>
              </label>
              {errors.acepto ? (
                <p className="text-[11px] font-semibold text-red-600">{errors.acepto}</p>
              ) : null}
            </section>

            {saveError ? (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] font-semibold leading-5 text-red-700 print-hidden"
              >
                {saveError}
              </div>
            ) : null}

            {!HAS_SUPABASE ? (
              <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] font-semibold leading-5 text-amber-800 print-hidden">
                Este formulario aún no está conectado a la base de datos. Avisa a tu reclutador de
                ByP Solutions antes de firmar.
              </p>
            ) : null}

            <div className="flex flex-col items-center gap-3 print-hidden">
              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-2xl bg-[#1a2b5e] px-6 py-4 text-[15px] font-extrabold text-white shadow-[0_10px_30px_rgba(26,43,94,0.25)] transition hover:bg-[#2a3f7a] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:min-w-[300px]"
              >
                {saving ? "Guardando tu oferta…" : "Firmar y aceptar oferta"}
              </button>
              <p className="max-w-md text-center text-[11px] leading-5 text-slate-400">
                Al firmar aceptas la oferta descrita arriba. Tus datos se guardan de forma
                confidencial en la base de datos de ByP Solutions.
              </p>
            </div>
          </form>
        </main>

        <footer className="mt-6 flex flex-col items-center gap-1 text-center print-hidden">
          <img src={LOGO_URL} alt="" className="h-7 w-auto opacity-70" />
          <p className="text-[11px] font-semibold text-[#1a2b5e]/60">
            ByP Solutions BPO · bypsolutionsbpo.com
          </p>
          <p className="text-[10px] text-slate-400">
            Documento interno de contratación inicial de uso exclusivo de ByP Solutions BPO.
          </p>
        </footer>
      </div>
    </div>
  );
}
