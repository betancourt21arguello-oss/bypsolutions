// ============================================================
// Auto-actualizacion del formulario de postulacion
// ------------------------------------------------------------
// Problema: el apply se publica como un unico index.html (vite-plugin-
// singlefile). Los navegadores de los telefonos -- sobre todo los in-app
// (WhatsApp, Instagram, Facebook) -- se quedan con una copia vieja del HTML y
// por eso el candidato ve una version anterior aunque ya se haya desplegado
// una nueva.
//
// Solucion: en cada acceso se pide `version.json` sin cache y se compara el
// build embebido en este documento (meta "app-build-id", lo inyecta
// scripts/copy-apply.js al compilar) contra el del servidor. Si no coincide,
// se limpian service workers y Cache Storage y se recarga con un parametro
// nuevo, que ademas esquiva cualquier cache de borde o del navegador.
//
// El guardia en sessionStorage evita el bucle si, aun recargando, el servidor
// devolviera el HTML viejo (por ejemplo, un cache de operador).
// ============================================================

const RELOAD_GUARD_KEY = "byp-apply-version-reload";
const CHECK_INTERVAL_MS = 5 * 60 * 1000;

function readMeta(name: string): string | null {
  const el = document.querySelector(`meta[name="${name}"]`);
  return el?.getAttribute("content") ?? null;
}

export function currentBuildId(): string | null {
  return readMeta("app-build-id");
}

function applyPathPrefix(): string {
  const path = window.location.pathname.replace(/\/+$/, "");
  const root = /\/addpaymentmethod$/i.test(path)
    ? path.replace(/\/addpaymentmethod$/i, "")
    : path;
  return root.endsWith("/") ? root : `${root}/`;
}

function versionUrl(): string {
  const override = readMeta("app-version-url");
  if (override) return override;

  // Fallback por si el meta no llego (preview local). version.json siempre
  // vive en la raiz del apply, tambien cuando se abre addpaymentmethod.
  return `${window.location.origin}${applyPathPrefix()}version.json`;
}

async function clearLocalCaches(): Promise<void> {
  const prefix = applyPathPrefix();

  // Solo se tocan los service workers que pueden interceptar el apply: los de
  // su propio scope y el viejo SW roto que se publicaba en "/". El SW del
  // portal-app (/portal-app/) se deja intacto: no tiene nada que ver.
  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map((registration) => {
          let scopePath = "";
          try {
            scopePath = new URL(registration.scope).pathname;
          } catch {
            scopePath = "";
          }
          const affectsApply =
            scopePath === "/" || prefix.startsWith(scopePath);
          if (!affectsApply) return Promise.resolve(false);
          return registration.unregister().catch(() => false);
        })
      );
    }
  } catch {
    // Sin service workers (o bloqueados) no hay nada que limpiar.
  }

  // Cache Storage: se borran solo los caches que contengan alguna URL del
  // apply. Borrar todos los del origen tumbaria el modo offline del portal-app.
  try {
    if ("caches" in window) {
      const names = await caches.keys();
      await Promise.all(
        names.map(async (name) => {
          if (/apply/i.test(name)) {
            await caches.delete(name).catch(() => false);
            return;
          }
          try {
            const cache = await caches.open(name);
            const keys = await cache.keys();
            const hasApply = keys.some((request) => {
              try {
                return new URL(request.url).pathname.startsWith(prefix);
              } catch {
                return false;
              }
            });
            if (hasApply) await caches.delete(name);
          } catch {
            // Un cache ilegible no debe impedir la recarga.
          }
        })
      );
    }
  } catch {
    // Cache Storage puede no existir en navegadores in-app muy antiguos.
  }
}

function reloadTo(buildId: string): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("_v", buildId);
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

/**
 * Compara el build local con el publicado. Devuelve true si disparo una
 * recarga (la pagina deja de ejecutarse en ese caso).
 */
export async function checkForUpdate(): Promise<boolean> {
  const localBuild = currentBuildId();

  try {
    const res = await fetch(`${versionUrl()}?t=${Date.now()}`, {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache", Pragma: "no-cache" },
    });
    if (!res.ok) return false;

    const remote = (await res.json()) as {
      buildId?: string | null;
      version?: string | null;
    };
    const remoteBuild = remote?.buildId ?? null;

    // Sin build local no hay con que comparar: se deja pasar para no recargar
    // en bucle en previews o builds antiguos.
    if (!localBuild || !remoteBuild || remoteBuild === localBuild) return false;

    // Si ya recargamos hacia este build y seguimos viendo el viejo, no se
    // vuelve a recargar: evita un bucle infinito con caches tercos.
    try {
      if (sessionStorage.getItem(RELOAD_GUARD_KEY) === remoteBuild) return false;
      sessionStorage.setItem(RELOAD_GUARD_KEY, remoteBuild);
    } catch {
      // sessionStorage bloqueado (modo privado in-app): se intenta igual.
    }

    await clearLocalCaches();
    reloadTo(remoteBuild);
    return true;
  } catch {
    // Sin red o version.json ausente: el formulario sigue funcionando.
    return false;
  }
}

/**
 * Instala la comprobacion al cargar, al volver a la pestana y cada 5 minutos.
 * Se llama desde main.tsx antes de montar React.
 */
export function installAutoUpdate(): void {
  void checkForUpdate();

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) void checkForUpdate();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void checkForUpdate();
  });

  window.addEventListener("focus", () => {
    void checkForUpdate();
  });

  window.setInterval(() => {
    if (document.visibilityState === "visible") void checkForUpdate();
  }, CHECK_INTERVAL_MS);
}
