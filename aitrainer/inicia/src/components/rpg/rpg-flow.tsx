"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import s from "./rpg.module.css";
import { Turnstile, TURNSTILE_ENABLED } from "./turnstile";
import { CAMINO_META, CAMINOS, CICLO_PAGO, TEXTO_PAGO, type Camino, type CuentasDisponibles, type HorasBucket, type Prioridad } from "@/lib/rules";
import {
  HORAS_REPRESENTATIVAS,
  tarifasVisibles,
  atributos,
  bovedaVista,
  caminoDesdeRespuestas,
  misionesAgrupadas,
  simularGanancias,
  type Respuestas,
} from "@/lib/rpg-logic";
import { trackPixel } from "@/lib/meta-pixel";

// Microcopia (tono serio con humor ligero). Sin nombres de proveedores ni tarifas de proveedor.
const TOTAL_PASOS = 5;

type Ficha = { leadId: string; camino: Camino; horas: number; code: string };

const INICIO_ENDPOINT = `${process.env.NEXT_PUBLIC_SUPABASE_URL || ""}/functions/v1/inicia-lead`;
const FUNNEL_ENDPOINT = `${process.env.NEXT_PUBLIC_SUPABASE_URL || ""}/functions/v1/inicia-funnel`;

/** ID anónimo por navegador para el embudo. No identifica a la persona. */
function funnelSessionId(): string {
  const nuevo = (): string => {
    const c = (globalThis as { crypto?: Crypto }).crypto;
    if (c && typeof c.randomUUID === "function") return c.randomUUID();
    const b = new Uint8Array(16);
    c!.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };
  try {
    const guardado = localStorage.getItem("inicia_v2_sid");
    if (guardado && /^[0-9a-f-]{36}$/i.test(guardado)) return guardado;
    const id = nuevo();
    localStorage.setItem("inicia_v2_sid", id);
    return id;
  } catch {
    return nuevo();
  }
}

/** Registro ligero del paso (step_0..step_4). Separado del lead y de las tareas. Nunca bloquea. */
function registrarPaso(paso: number, camino: string | null) {
  if (typeof window === "undefined") return;
  fetch(FUNNEL_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    body: JSON.stringify({ session_id: funnelSessionId(), paso, camino: camino ? camino.toLowerCase() : null }),
  }).catch(() => undefined);
}

const fmt = (n: number) => `$${n.toFixed(2)}`;

function Bar({ label, value }: { label: string; value: number }) {
  return (
    <div className={s.stat}>
      <span>{label}</span>
      <div className={s.bar} aria-hidden="true">
        <div className={s.barFill} style={{ transform: `scaleX(${value / 100})` }} />
      </div>
      <span className={s.num}>{value}</span>
    </div>
  );
}

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className={`${s.choice} ${on ? s.choiceOn : ""}`} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

export default function RpgFlow() {
  const [paso, setPaso] = useState(0);
  const [edad18, setEdad18] = useState<boolean | null>(null);
  const [camara, setCamara] = useState<"0.5x" | "0.6x" | null>(null);
  const [horasBucket, setHorasBucket] = useState<HorasBucket | null>(null);
  const [cuentas, setCuentas] = useState<CuentasDisponibles | null>(null);
  const [prioridad, setPrioridad] = useState<Prioridad | null>(null);
  const [caminoElegido, setCaminoElegido] = useState<Camino | null>(null);
  const [horas, setHoras] = useState(75);
  const [horasBonus, setHorasBonus] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [cedula, setCedula] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [copiado, setCopiado] = useState(false);
  const inicioRef = useRef<number>(0);

  const recomendado: Camino | null = useMemo(() => {
    if (!cuentas || !prioridad) return null;
    return caminoDesdeRespuestas({ edad18: true, camara: "0.5x", horas: horasBucket ?? "50_99", cuentas, prioridad });
  }, [cuentas, prioridad, horasBucket]);

  const camino: Camino = caminoElegido ?? recomendado ?? "VANGUARDIA";

  const sim = useMemo(
    () => simularGanancias({ camino, horas, horasBonus: camino === "STRIKER" ? horasBonus : 0 }),
    [camino, horas, horasBonus],
  );
  const atrib = useMemo(() => atributos(camino, horas, camino === "STRIKER" ? horasBonus : 0), [camino, horas, horasBonus]);
  const boveda = useMemo(() => bovedaVista(sim.total), [sim.total]);
  const grupos = useMemo(() => misionesAgrupadas(), []);

  const irA = useCallback((p: number) => {
    setError(null);
    setPaso(p);
    if (p === 0) return;
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  const elegirHoras = (b: HorasBucket) => {
    setHorasBucket(b);
    setHoras(HORAS_REPRESENTATIVAS[b]);
  };

  const respuestas = (): Respuestas => ({
    edad18: edad18 === true,
    camara: camara ?? "0.5x",
    horas: horasBucket ?? "50_99",
    cuentas: cuentas ?? 1,
    prioridad: prioridad ?? "seguro",
  });

  const validarActivacion = (): string | null => {
    if (nombre.trim().length < 2) return "Escribe tu nombre.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "Revisa tu correo.";
    if (whatsapp.replace(/\D/g, "").length < 7) return "Revisa tu WhatsApp (con código de país).";
    if (cedula.replace(/\D/g, "").length < 6) return "Revisa tu cédula.";
    if (TURNSTILE_ENABLED && !turnstileToken) return "Completa la verificación anti-bots.";
    return null;
  };

  const enviar = async () => {
    const msg = validarActivacion();
    if (msg) {
      setError(msg);
      return;
    }
    if (!TURNSTILE_ENABLED) {
      setError("Envío bloqueado: falta configurar la verificación anti-bots.");
      return;
    }
    setEnviando(true);
    setError(null);
    const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
    const utm = (k: string) => params.get(k) || undefined;
    try {
      const res = await fetch(INICIO_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: nombre.trim(),
          email: email.trim().toLowerCase(),
          whatsapp: whatsapp.trim(),
          id_number: cedula.trim(),
          horas_mes: sim.horas,
          camino: camino.toLowerCase(),
          respuestas_quiz: { ...respuestas(), horasBonus: camino === "STRIKER" ? horasBonus : 0, camara_paso: camara },
          utm_source: utm("utm_source"),
          utm_medium: utm("utm_medium"),
          utm_campaign: utm("utm_campaign"),
          utm_content: utm("utm_content"),
          utm_term: utm("utm_term"),
          fbclid: utm("fbclid"),
          referrer: typeof document !== "undefined" ? document.referrer || undefined : undefined,
          landing_url: typeof window !== "undefined" ? window.location.href : undefined,
          turnstile_token: turnstileToken,
        }),
      });
      const body = (await res.json().catch(() => null)) as
        | { ok: true; lead_id: string; camino: string | null; token: string }
        | { ok: false; status?: string; error?: string }
        | null;
      if (!res.ok || !body || body.ok !== true) {
        if (res.status === 409) setError("Ya tienes un registro con estos datos.");
        else setError(body && "error" in body && body.error ? body.error : "No pudimos guardar tu registro. Intenta de nuevo.");
        // El token ya se consumió (o expiró): se reinicia la verificación.
        setTurnstileToken("");
        setTurnstileReset((n) => n + 1);
        return;
      }
      try {
        localStorage.setItem("inicia_v2_lead", JSON.stringify({ lead_id: body.lead_id, token: body.token }));
      } catch {
        /* almacenamiento bloqueado: la ficha igual se muestra */
      }
      trackPixel("Lead", { content_name: camino, value: sim.total, currency: "USD" });
      setFicha({
        leadId: body.lead_id,
        camino,
        horas: sim.horas,
        code: `UNIDAD-${body.lead_id.replace(/-/g, "").slice(0, 6).toUpperCase()}`,
      });
      setPaso(5);
    } catch {
      setError("Sin conexión. Revisa tu red e intenta de nuevo.");
      setTurnstileToken("");
      setTurnstileReset((n) => n + 1);
    } finally {
      setEnviando(false);
    }
  };

  const compartir = async () => {
    if (!ficha) return;
    const url = typeof window !== "undefined" ? window.location.origin + window.location.pathname + "?v=2" : "";
    const texto = `Mi Ficha de Unidad · ${CAMINO_META[ficha.camino].nombre} · ${ficha.code}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Ficha de Unidad", text: texto, url });
        return;
      }
      await navigator.clipboard.writeText(`${texto} ${url}`);
      setCopiado(true);
    } catch {
      /* cancelado por el usuario */
    }
  };

  // Embudo: una vista por paso (0–4). El camino solo se envía desde la encrucijada.
  useEffect(() => {
    if (paso > 4) return;
    registrarPaso(paso, paso >= 3 ? camino : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paso]);

  const pct = ((paso + 1) / TOTAL_PASOS) * 100;

  return (
    <main className={s.root}>
      <div className={s.wrap}>
        <header className={s.header}>
          <span className={s.tag}>Captura visual · IA</span>
          <span className={s.label}>{Math.min(paso + 1, TOTAL_PASOS)} / {TOTAL_PASOS}</span>
        </header>
        <div className={s.progress} aria-hidden="true">
          <div className={s.progressBar} style={{ transform: `scaleX(${pct / 100})` }} />
        </div>

        {paso === 0 && (
          <section className={s.card} aria-labelledby="h-hero">
            <div className={s.scan} aria-hidden="true"><div className={s.scanRing} /><div className={s.scanSweep} /></div>
            <h1 id="h-hero" className={s.h1}>Inicializar Unidad</h1>
            <p className={s.lead}>
              Vas a configurar tu perfil de captura en unos minutos. Tú eliges el ritmo; el sistema se ajusta.
            </p>
            <p className={s.micro}>Nada que temer, salvo los lunes.</p>
            <button type="button" className={s.btn} onClick={() => irA(1)}>Empezar</button>
          </section>
        )}

        {paso === 1 && (
          <section className={s.card} aria-labelledby="h-edad">
            <p className={s.label}>Paso 1 · Verificación</p>
            <h2 id="h-edad" className={s.h2}>¿Tienes 18 años o más?</h2>
            <p className={s.micro}>Los robots también respetan las reglas.</p>
            <Choice on={edad18 === true} onClick={() => setEdad18(true)}>Sí, tengo 18 o más</Choice>
            <Choice on={edad18 === false} onClick={() => setEdad18(false)}>Todavía no</Choice>
            <p className={s.label} style={{ marginTop: 14 }}>Lente de cámara</p>
            <div className={s.row}>
              <Choice on={camara === "0.5x"} onClick={() => setCamara("0.5x")}>0.5x<span className={s.sub}>Campo amplio</span></Choice>
              <Choice on={camara === "0.6x"} onClick={() => setCamara("0.6x")}>0.6x<span className={s.sub}>Equilibrado</span></Choice>
            </div>
            {edad18 === false && <p className={s.warn}>Por ahora solo aceptamos mayores de 18 años.</p>}
          </section>
        )}

        {paso === 2 && (
          <section className={s.card} aria-labelledby="h-scan">
            <p className={s.label}>Paso 2 · Escáner de perfil (3 toques)</p>
            <h2 id="h-scan" className={s.h2}>Calibrando tu disponibilidad</h2>
            <p className={s.micro}>Escaneando… no hay rayos X, solo preguntas.</p>
            <p className={s.label}>1 · Horas al mes que podrías dedicar</p>
            <div className={s.row}>
              <Choice on={horasBucket === "menos_50"} onClick={() => elegirHoras("menos_50")}>Menos de 50</Choice>
              <Choice on={horasBucket === "50_99"} onClick={() => elegirHoras("50_99")}>50 a 99</Choice>
            </div>
            <Choice on={horasBucket === "100_mas"} onClick={() => elegirHoras("100_mas")}>100 o más</Choice>
            <p className={s.label} style={{ marginTop: 12 }}>2 · Cuentas disponibles</p>
            <div className={s.row}>
              <Choice on={cuentas === 1} onClick={() => setCuentas(1)}>Solo yo<span className={s.sub}>1 cuenta</span></Choice>
              <Choice on={cuentas === 2 || cuentas === 3} onClick={() => setCuentas(2)}>2 o 3<span className={s.sub}>Familiares</span></Choice>
            </div>
            <p className={s.label} style={{ marginTop: 12 }}>3 · Prioridad</p>
            <Choice on={prioridad === "seguro"} onClick={() => setPrioridad("seguro")}>Pago seguro y regular</Choice>
            <Choice on={prioridad === "volumen"} onClick={() => setPrioridad("volumen")}>Escalar por volumen</Choice>
            <Choice on={prioridad === "bonus"} onClick={() => setPrioridad("bonus")}>Misiones bonus y pago el viernes</Choice>
          </section>
        )}

        {paso === 3 && (
          <>
            <section className={s.card} aria-labelledby="h-enc">
              <p className={s.label}>Paso 3 · Encrucijada</p>
              <h2 id="h-enc" className={s.h2}>Tres rutas. Una batería. Elige con calma.</h2>
              {recomendado && <p className={s.micro}>Recomendado para tu perfil: {CAMINO_META[recomendado].nombre}</p>}
              {CAMINOS.map((c) => (
                <Choice key={c} on={camino === c} onClick={() => setCaminoElegido(c)}>
                  <span style={{ color: CAMINO_META[c].color, fontWeight: 800 }}>{CAMINO_META[c].nombre}</span>
                  <span className={s.sub}>{CAMINO_META[c].tagline} · {CICLO_PAGO[c]}</span>
                </Choice>
              ))}
              <p className={s.sub} style={{ marginTop: 6 }}>{TEXTO_PAGO[camino]}</p>
              <p className={s.label} style={{ marginTop: 10 }}>Tarifas (USD)</p>
              <ul className={s.sub} style={{ paddingLeft: 18, margin: "4px 0 0" }}>
                {tarifasVisibles(camino).map((linea) => (
                  <li key={linea} style={{ margin: "4px 0" }}>{linea}</li>
                ))}
              </ul>
            </section>

            <section className={s.card} aria-labelledby="h-atr">
              <h2 id="h-atr" className={s.h2}>Atributos de la unidad</h2>
              <Bar label="Estabilidad" value={atrib.estabilidad} />
              <Bar label="Potencial $/h" value={atrib.potencial} />
              <Bar label="Liquidez" value={atrib.liquidez} />
            </section>

            <section className={s.card} aria-labelledby="h-sim">
              <h2 id="h-sim" className={s.h2}>Simulador de ganancias</h2>
              <p className={s.label}>Horas al mes: {horas}</p>
              <input
                className={s.range}
                type="range"
                min={0}
                max={200}
                step={1}
                value={horas}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setHoras(v);
                  setHorasBonus((b) => Math.min(b, v));
                }}
                aria-label="Horas al mes"
              />
              {camino === "STRIKER" && (
                <>
                  <p className={s.label} style={{ marginTop: 10 }}>De ellas, horas bonus: {Math.min(horasBonus, horas)}</p>
                  <input
                    className={s.range}
                    type="range"
                    min={0}
                    max={horas}
                    step={1}
                    value={Math.min(horasBonus, horas)}
                    onChange={(e) => setHorasBonus(Number(e.target.value))}
                    aria-label="Horas bonus"
                  />
                </>
              )}
              <p className={s.label} style={{ marginTop: 12 }}>Estimado ({sim.etiqueta})</p>
              <p className={s.money}>{fmt(sim.total)}</p>
              <p className={s.sub}>Por hora: {sim.horas > 0 ? fmt(sim.total / sim.horas) : "$0.00"} · Cifras en USD antes de impuestos locales.</p>
              {camino === "OVERCLOCK" && <p className={s.sub}>Mes 2 en adelante: el Nivel 2 depende de tus horas del mes anterior (101 h o más).</p>}
            </section>

            {camino === "STRIKER" && (
              <section className={s.card} aria-labelledby="h-bov">
                <h2 id="h-bov" className={s.h2}>Vista previa de Bóveda</h2>
                <div className={s.vault}>
                  <div className={s.vaultBox}>
                    <p className={s.label}>En validación</p>
                    <p className={s.money}>{fmt(boveda.enValidacion)}</p>
                  </div>
                  <div className={s.vaultBox}>
                    <p className={s.label}>Disponible</p>
                    <p className={s.money}>{fmt(boveda.disponible)}</p>
                  </div>
                </div>
                <p className={s.sub}>Solo lo aprobado pasa a DISPONIBLE. Con un solo retiro de $100 o más en el mes, sumas +{boveda.bonoPorcentaje}% sobre tus ganancias bonus (no sobre las horas normales).</p>
                <button type="button" className={`${s.btn} ${s.btnGhost}`} disabled style={{ marginTop: 10 }}>
                  EJECUTAR EXTRACCIÓN
                </button>
                <p className={s.sub}>Se habilita cuando tengas saldo DISPONIBLE.</p>
              </section>
            )}

            <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => setDrawer(true)} aria-haspopup="dialog">
              Ver misiones bonus
            </button>
          </>
        )}

        {paso === 4 && (
          <section className={s.card} aria-labelledby="h-act">
            <p className={s.label}>Paso 4 · Activación</p>
            <h2 id="h-act" className={s.h2}>Último paso. Sin spam ni llamadas a deshoras.</h2>
            <p className={s.micro}>Con estos datos generamos tu Ficha de Unidad.</p>
            <label className={s.label} htmlFor="f-nombre">Nombre</label>
            <input id="f-nombre" className={s.input} value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" />
            <label className={s.label} htmlFor="f-email">Correo</label>
            <input id="f-email" className={s.input} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <label className={s.label} htmlFor="f-wa">WhatsApp (con código de país)</label>
            <input id="f-wa" className={s.input} type="tel" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} autoComplete="tel" />
            <label className={s.label} htmlFor="f-ced">Cédula</label>
            <input id="f-ced" className={s.input} inputMode="numeric" value={cedula} onChange={(e) => setCedula(e.target.value)} />
            <Turnstile onToken={setTurnstileToken} resetKey={turnstileReset} />
            {error && <p className={s.err} role="alert">{error}</p>}
          </section>
        )}

        {paso === 5 && ficha && (
          <section className={s.ficha} aria-labelledby="h-ficha">
            <p className={s.label}>Registro completo</p>
            <h2 id="h-ficha" className={s.h2}>Ficha de Unidad</h2>
            <p className={s.fichaCode}>{ficha.code}</p>
            <p className={s.lead}>Camino: <strong style={{ color: CAMINO_META[ficha.camino].color }}>{CAMINO_META[ficha.camino].nombre}</strong> · {ficha.horas} h al mes</p>
            <Bar label="Estabilidad" value={atributos(ficha.camino, ficha.horas).estabilidad} />
            <Bar label="Potencial $/h" value={atributos(ficha.camino, ficha.horas).potencial} />
            <Bar label="Liquidez" value={atributos(ficha.camino, ficha.horas).liquidez} />
            <button type="button" className={s.btn} onClick={compartir} style={{ marginTop: 10 }}>Compartir ficha</button>
            {copiado && <p className={s.sub}>Copiado al portapapeles.</p>}
          </section>
        )}
      </div>

      {paso < 5 && (
        <div className={s.stickyCta}>
          <div className={s.stickyInner} style={{ display: "flex", gap: 10 }}>
            {paso > 0 && (
              <button type="button" className={`${s.btn} ${s.btnGhost}`} style={{ width: "auto", minWidth: 96 } as CSSProperties} onClick={() => irA(paso - 1)}>
                Atrás
              </button>
            )}
            {paso < 4 && (
              <button
                type="button"
                className={s.btn}
                disabled={
                  (paso === 1 && (edad18 !== true || camara === null)) ||
                  (paso === 2 && (horasBucket === null || cuentas === null || prioridad === null))
                }
                onClick={() => irA(paso + 1)}
              >
                Continuar
              </button>
            )}
            {paso === 4 && (
              <button type="button" className={s.btn} disabled={enviando || !TURNSTILE_ENABLED} onClick={enviar}>
                {enviando ? "Generando…" : "Generar Ficha de Unidad"}
              </button>
            )}
          </div>
        </div>
      )}

      <div className={`${s.drawerBackdrop} ${drawer ? s.drawerBackdropOn : ""}`} onClick={() => setDrawer(false)} aria-hidden="true" />
      <aside className={`${s.drawer} ${drawer ? s.drawerOn : ""}`} role="dialog" aria-modal="true" aria-label="Misiones bonus" aria-hidden={!drawer}>
        <div className={s.header}>
          <span className={s.tag}>Misiones bonus</span>
          <button type="button" className={`${s.btn} ${s.btnGhost}`} style={{ width: "auto" }} onClick={() => setDrawer(false)}>Cerrar</button>
        </div>
        <p className={s.sub}>Las misiones bonus pagan una tarifa más alta en STRIKER. Se revisan por categoría.</p>
        {grupos.map((g) => (
          <div key={g.categoria} style={{ marginTop: 12 }}>
            <p className={s.label}>{g.categoria}</p>
            {g.misiones.map((m) => (
              <div key={m.nombreBase} className={s.mission}>{m.titulo}</div>
            ))}
          </div>
        ))}
      </aside>
    </main>
  );
}
