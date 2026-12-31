"use client";

import { useEffect, useRef } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (widgetId?: string) => void;
};

/** Cloudflare Turnstile (renderizado explícito). Devuelve el token vía onToken ("" si expira). */
export function Turnstile({ onToken, resetKey = 0 }: { onToken: (token: string) => void; resetKey?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  const widgetId = useRef<string | null>(null);

  useEffect(() => {
    cb.current = onToken;
  }, [onToken]);

  // Token de un solo uso: tras un envío fallido se reinicia el widget para obtener uno nuevo.
  useEffect(() => {
    if (resetKey === 0) return;
    const w = window as unknown as { turnstile?: TurnstileApi };
    if (w.turnstile && widgetId.current) w.turnstile.reset(widgetId.current);
    cb.current("");
  }, [resetKey]);

  useEffect(() => {
    if (!SITE_KEY || !ref.current) return;
    const el = ref.current;
    const w = window as unknown as { turnstile?: TurnstileApi };
    const render = () => {
      if (!w.turnstile) return;
      widgetId.current = w.turnstile.render(el, {
        sitekey: SITE_KEY,
        theme: "dark",
        callback: (t: string) => cb.current(t),
        "expired-callback": () => cb.current(""),
        "error-callback": () => cb.current(""),
      });
    };
    if (w.turnstile) {
      render();
      return;
    }
    let s = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (!s) {
      s = document.createElement("script");
      s.src = SCRIPT_SRC;
      s.async = true;
      document.head.appendChild(s);
    }
    s.addEventListener("load", render);
    return () => s?.removeEventListener("load", render);
  }, []);

  if (!SITE_KEY) {
    return (
      <p style={{ color: "#FCD34D", fontSize: 13, margin: "8px 0" }}>
        Verificación anti-bots pendiente de configuración. El envío queda bloqueado hasta activarla.
      </p>
    );
  }
  return <div ref={ref} style={{ minHeight: 65, margin: "8px 0" }} />;
}

export const TURNSTILE_ENABLED = Boolean(SITE_KEY);
