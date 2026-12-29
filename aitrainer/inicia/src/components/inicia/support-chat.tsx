"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CHAT_FAQ, normalizarTelefono, responderConsulta } from "@/lib/inicia-chat";

export type ChatTopic = "general" | "celular";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const CAMPO = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900";

type Turn = { pregunta: string; respuesta: string };

export function SupportChat({ topic, onClose }: { topic: ChatTopic | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const requestId = useRef("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [advisor, setAdvisor] = useState(false);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [pregunta, setPregunta] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const interacciones = new Set(turns.map((turn) => turn.pregunta.toLowerCase().replace(/[\s¿?!.]+/g, ""))).size;

  useEffect(() => {
    const el = dialog.current;
    if (topic && el && !el.open) el.showModal();
    if (!topic && el?.open) el.close();
  }, [topic]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns]);

  function ask(value: string) {
    const consulta = value.trim();
    if (!/[\p{L}\p{N}]/u.test(consulta)) return;
    setTurns((previous) => [...previous.slice(-29), { pregunta: consulta, respuesta: responderConsulta(consulta) }]);
    setQuestion("");
  }

  function changeField(setter: (text: string) => void, value: string) {
    setter(value);
    requestId.current = "";
    setFeedback("");
  }

  async function submitContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || interacciones < 2) return;
    const numero = normalizarTelefono(telefono);
    if (!numero) {
      setFeedback("Escribe el número con su código de país o como 04XX XXXXXXX si es de Venezuela.");
      return;
    }
    if (nombre.trim().length < 2 || pregunta.trim().length < 5) {
      setFeedback("Escribe tu nombre y una pregunta de al menos cinco caracteres.");
      return;
    }
    setBusy(true);
    setFeedback("");
    try {
      const id = requestId.current || crypto.randomUUID();
      requestId.current = id;
      const result = await fetch(`${SUPABASE_URL}/functions/v1/inicia-contacto-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
        body: JSON.stringify({ id, nombre, telefono: numero, pregunta }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await result.json();
      if (result.status === 429) {
        setFeedback("Ya enviaste varias consultas con este número. Inténtalo más tarde.");
      } else if (result.ok && data.estado === "pendiente") {
        setFeedback("Guardamos tu consulta, pero ahora no hay un número disponible. Puedes intentar conectar de nuevo sin duplicar el registro.");
      } else if (result.ok && data.estado === "asignado" && /^https:\/\/wa\.me\/[1-9]\d{7,14}\?text=/.test(data.whatsappUrl)) {
        setWhatsappUrl(data.whatsappUrl);
        setNombre("");
        setTelefono("");
        setPregunta("");
      } else {
        throw new Error("contacto no disponible");
      }
    } catch {
      setFeedback("No pudimos preparar el contacto. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  const suggestions = topic === "celular" && !turns.length
    ? ["celular", "conexion", "requisitos"] : ["empezar", "celular", "comodato", "pagos"];

  return (
    <dialog ref={dialog} onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }} aria-labelledby="chat-inicia-titulo"
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-1rem)] max-w-lg overflow-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 id="chat-inicia-titulo" className="text-lg font-bold">Asistente de Inicia</h2>
        <button type="button" autoFocus onClick={onClose} className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-100">Cerrar</button>
      </div>
      <div className="space-y-3 p-4">
        {!advisor && <>
          <div ref={log} role="log" aria-label="Conversación" className="max-h-[38dvh] space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3 text-sm leading-relaxed">
            <p>{topic === "celular" ? "Hola. Puedo orientarte sobre los requisitos de tu celular. Elige una pregunta o escribe el modelo que usas." : "Hola. Puedo orientarte sobre el registro, tu equipo, las grabaciones y los pagos. No compartas contraseñas ni documentos aquí."}</p>
            {turns.map(({ pregunta, respuesta }, index) => (
              <div key={`${index}-${pregunta}`} className="space-y-2">
                <p className="ml-5 rounded-xl bg-sky-100 px-3 py-2"><span className="sr-only">Tú: </span>{pregunta}</p>
                <p className="mr-4 rounded-xl border border-slate-200 bg-white px-3 py-2"><span className="sr-only">Asistente: </span>{respuesta}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Preguntas sugeridas">
            {suggestions.map((id) => {
              const faq = CHAT_FAQ.find((item) => item.id === id);
              return faq && <button key={id} type="button" onClick={() => ask(faq.pregunta)} className="rounded-full border border-sky-200 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50">{faq.pregunta}</button>;
            })}
          </div>
          <form className="flex items-stretch gap-2" onSubmit={(e) => { e.preventDefault(); ask(question); }}>
            <label htmlFor="pregunta-chat" className="sr-only">Tu pregunta</label>
            <input id="pregunta-chat" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={220} placeholder="Escribe tu pregunta" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-base" />
            <button type="submit" disabled={!question.trim()} className="rounded-lg bg-sky-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Enviar</button>
          </form>
          {interacciones >= 2 && (
            <button type="button" onClick={() => setAdvisor(true)} className="w-full rounded-xl border border-emerald-400 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">Contactar a un asesor</button>
          )}
        </>}
        {advisor && (whatsappUrl ? (
          <div className="space-y-3 text-sm">
            <p role="status">Tu consulta quedó registrada. Abre WhatsApp y revisa el mensaje antes de enviarlo al asesor.</p>
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="block rounded-xl bg-emerald-700 px-4 py-3 text-center font-semibold text-white">Abrir WhatsApp del asesor</a>
          </div>
        ) : (
          <form onSubmit={submitContact} className="space-y-3 text-sm">
            <p>Para preparar el contacto, dime tu teléfono, tu nombre y qué quieres preguntarle al asesor.</p>
            <fieldset disabled={busy} className="space-y-3">
              <label className="block font-semibold">¿Cuál es tu número telefónico?<input className={CAMPO} type="tel" autoComplete="tel" placeholder="+58 412 1234567" maxLength={25} required value={telefono} onChange={(e) => changeField(setTelefono, e.target.value)} /></label>
              <label className="block font-semibold">¿Cómo te llamas?<input className={CAMPO} autoComplete="name" minLength={2} maxLength={100} required value={nombre} onChange={(e) => changeField(setNombre, e.target.value)} /></label>
              <label className="block font-semibold">¿Qué quieres preguntarle?<textarea className={CAMPO} rows={3} minLength={5} maxLength={600} required value={pregunta} onChange={(e) => changeField(setPregunta, e.target.value)} /></label>
            </fieldset>
            <p className="text-xs text-slate-600">Guardaremos estos datos para gestionar la consulta. Si abres WhatsApp, podrás revisar el mensaje que los incluye antes de enviarlo al asesor. No incluyas contraseñas ni documentos.</p>
            {feedback && <p role="status" className="rounded-lg bg-amber-50 p-3 text-amber-950">{feedback}</p>}
            <button type="submit" disabled={busy} className="w-full rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Guardando consulta…" : "Guardar consulta y preparar WhatsApp"}</button>
          </form>
        ))}
        {advisor && <button type="button" onClick={() => setAdvisor(false)} className="text-sm font-semibold text-sky-800 underline">Volver al chat</button>}
      </div>
    </dialog>
  );
}
