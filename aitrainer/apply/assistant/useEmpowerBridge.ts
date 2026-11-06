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
  /**
   * Si la contrasena que el usuario esta escribiendo cumple los requisitos.
   *
   * `null` = todavia no se sabe (no hay campo de contrasena a la vista, o el
   * portal todavia no ha avisado). El valor NUNCA sale del iframe: el bridge lo
   * lee ahi y manda solo este booleano.
   */
  contrasenaCumple: boolean | null;
  /**
   * Que requisitos le faltan a la contrasena, por id (`largo`, `mayus`...).
   *
   * Vacio = cumple todo (o todavia no se sabe, si `contrasenaCumple` es null).
   * Son ids, nunca el texto de la contrasena: el padre los vuelve a mirar en
   * REGLAS_CONTRASENA para armar el mensaje, de modo que el texto que ve el
   * usuario arriba y el que ve junto al campo no pueden divergir.
   */
  contrasenaFaltan: string[];
};

const INITIAL: BridgeState = {
  step: "",
  message: "",
  status: "idle",
  submitting: false,
  prefilled: false,
  contrasenaCumple: null,
  contrasenaFaltan: [],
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

  /**
   * El bridge del iframe YA se presento en este documento.
   *
   * Importa mas de lo que parece. Un `<iframe src=...>` empieza siendo
   * `about:blank`, y `about:blank` tiene origen `null`. Postearle
   * `window.location.origin` mientras tanto no lanza excepcion (asi que el
   * try/catch de abajo no lo evita): el navegador descarta el mensaje y escribe
   * en consola
   *
   *     Failed to execute 'postMessage' on 'DOMWindow': the target origin
   *     provided ('https://bypsolutionsbpo.com') does not match the recipient
   *     window's origin ('null')
   *
   * Eso se vio en produccion el 2026-09-27, y ademas hacia perder el prefill.
   *
   * Aqui solo se escribe cuando el bridge hablo primero, que es justo cuando ya
   * se sabe que su documento es del nuestro origen. Y vuelve a `false` en cada
   * carga del iframe, porque validacion.html -> registro.html son documentos
   * distintos y el nuevo arranca sin bridge.
   */
  const listoRef = useRef(false);

  // Cada documento nuevo del iframe arranca sin bridge: hay que volver a
  // presentarlo antes de escribirle.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const onLoad = () => {
      listoRef.current = false;
    };
    frame.addEventListener("load", onLoad);
    return () => frame.removeEventListener("load", onLoad);
  }, [frameRef]);

  // Enviar el prefill al iframe. Se usa tanto desde 'ready' como desde el
  // reintento manual, asi que vive aqui y no dentro del efecto.
  const push = useCallback(
    (kind: "prefill" | "ping") => {
      const frame = frameRef.current;
      // Sin handshake no se escribe: ver `listoRef` arriba.
      if (!frame || !listoRef.current) return;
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

      // Hablo el bridge del documento actual: su origen es el nuestro y su
      // listener esta montado, asi que desde aqui SI se le puede escribir.
      listoRef.current = true;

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
        case "ping":
          // El bridge cierra su arranque con un 'ping' para pedir los datos por
          // si su 'ready' llego antes de que este listener existiera. Esa era
          // la "red de seguridad" que en realidad hacia un temporizador a
          // ciegas. Se responde con el PREFILL, nunca con otro 'ping': eso
          // seria el bucle de antes.
          push("prefill");
          break;
        case "prefilled":
          setState((s) => ({ ...s, prefilled: true }));
          break;
        case "pwRules":
          // Solo el veredicto de los requisitos; la contrasena se queda ahi
          // adentro, que es justo lo que hay que garantizar.
          setState((s) =>
            s.contrasenaCumple === data.cumple ? s : { ...s, contrasenaCumple: data.cumple }
          );
          break;
        case "pwBlocked":
          // El bridge impidio el envio. Guardamos QUE falta para poder decirlo
          // con palabras; el texto de la contrasena nunca sale del iframe.
          setState((s) => ({ ...s, contrasenaCumple: false, contrasenaFaltan: data.faltan }));
          break;
        case "step":
          setState((s) => {
            if (s.step === data.label) return s;
            // Al salir de la pantalla de la contrasena se limpia lo que sabia de
            // ella: si no, un 'aun falta una minuscula' de hace dos pantallas
            // se queda colgando en un paso donde ya no significa nada.
            const sigueEnClave = /screenpassword/i.test(data.label);
            const limpia = !sigueEnClave && (s.contrasenaCumple !== null || s.contrasenaFaltan.length > 0);
            return {
              ...s,
              step: data.label,
              ...(limpia ? { contrasenaCumple: null, contrasenaFaltan: [] } : {}),
            };
          });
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
