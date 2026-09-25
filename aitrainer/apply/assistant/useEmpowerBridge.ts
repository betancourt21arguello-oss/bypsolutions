// ============================================================
// Hook que escucha al bridge dentro del iframe de EmpowerLink.
//
// El bridge y esta pagina comparten origen gracias al proxy, asi que la
// comunicacion es postMessage con validacion de origen en AMBOS sentidos:
// solo aceptamos mensajes de nuestra propia pagina y de nuestro propio
// iframe (comparando contentWindow, no solo origen). Sin esa segunda
// comprobacion, cualquier otra pestana nuestra podria inyectar un 'ok'
// falso y marcar una cuenta como creada.
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { BRIDGE_CHANNEL, type BridgeOutbound } from "./bridge";

export type BridgeState = {
  /** Pantalla actual dentro del portal, ya traducida a texto. */
  step: string;
  /** Texto literal de #msg, o '' si no hay mensaje. */
  message: string;
  /** 'ok' = cuenta creada. 'error' = fallo de validacion. */
  status: "idle" | "ok" | "error";
  submitting: boolean;
  prefilled: boolean;
};

const INITIAL: BridgeState = {
  step: "",
  message: "",
  status: "idle",
  submitting: false,
  prefilled: false,
};

export function useEmpowerBridge(
  frameRef: React.RefObject<HTMLIFrameElement | null>,
  onSuccess: (message: string) => void,
  prefillValues: Record<string, string>
) {
  const [state, setState] = useState<BridgeState>(INITIAL);
  // Guardamos el callback en un ref para no re-suscribir el listener en cada
  // render (el handler se registra una sola vez al montar).
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;
  // Idem para los datos de prefill: el listener debe poder leer el valor mas
  // reciente sin depender de el en su array de dependencias.
  const prefillRef = useRef(prefillValues);
  prefillRef.current = prefillValues;

  // Enviar el prefill al iframe. Se usa tanto desde 'ready' como desde el
  // reintento manual, asi que vive aqui y no dentro del efecto.
  const push = useCallback(
    (kind: "prefill" | "ping") => {
      const frame = frameRef.current;
      if (!frame) return;
      try {
        frame.contentWindow?.postMessage(
          kind === "prefill"
            ? { channel: BRIDGE_CHANNEL, kind, values: prefillRef.current }
            : { channel: BRIDGE_CHANNEL, kind },
          window.location.origin
        );
      } catch {
        /* el frame podria no estar listo todavia */
      }
    },
    [frameRef]
  );

  useEffect(() => {
    function handle(ev: MessageEvent) {
      // 1. Solo mensajes de nuestro propio origen.
      if (ev.origin !== window.location.origin) return;
      // 2. Solo desde el iframe que renderizamos nosotros.
      const frame = frameRef.current;
      if (!frame || ev.source !== frame.contentWindow) return;

      const data = ev.data as BridgeOutbound | undefined;
      if (!data || data.channel !== BRIDGE_CHANNEL) return;

      switch (data.kind) {
        case "ready":
          // Aqui esta el arreglo. El portal navega de validacion.html a
          // registro.html y cada documento nuevo arranca con el bridge
          // vacio, asi que hay que reenviar el prefill en CADA carga.
          // Antes respondiamos con un 'ping', que el bridge convertia
          // otra vez en 'ready': un bucle que nunca llegaba a rellenar
          // nada. El prefill solo se disparaba por un setTimeout al
          // montar, cuando el iframe todavia estaba en validacion.html
          // (donde no hay ningun campo que rellenar).
          push("prefill");
          break;
        case "prefilled":
          setState((s) => ({ ...s, prefilled: true }));
          break;
        case "step":
          setState((s) => (s.step === data.label ? s : { ...s, step: data.label }));
          break;
        case "submitted":
          setState((s) => ({ ...s, submitting: true }));
          break;
        case "status":
          setState((s) => ({
            ...s,
            status: data.state,
            message: data.text,
            // Un mensaje nuevo suele llegar con el boton rehabilitado.
            submitting: data.state === "idle" ? false : s.submitting,
          }));
          if (data.state === "ok") onSuccessRef.current(data.text);
          break;
        default:
          break;
      }
    }

    window.addEventListener("message", handle);
    return () => window.removeEventListener("message", handle);
    // 'push' es estable (useCallback con [frameRef]), asi que incluirlo no
    // re-suscribe el listener en cada render.
  }, [frameRef, push]);

  // Reenvio manual. El prefill normal ya no depende de esto (lo hace cada
  // 'ready'), pero lo conservamos como red de seguridad por si el iframe
  // cargase antes de que este listener quedara registrado.
  const sendPrefill = useCallback(() => push("prefill"), [push]);

  return { state, sendPrefill };
}
