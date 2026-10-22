import { createRoot } from 'react-dom/client';
import App from './App';
import { initSupabase } from './hooks/useSupabaseAuth';
import './styles.css';

initSupabase(
  import.meta.env.VITE_SUPABASE_URL || "https://gqairkxdsezjodrlvsue.supabase.co",
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk"
);

const rootElement = document.getElementById('root');
if (rootElement) {
  const root = createRoot(rootElement);
  root.render(
    <App />
  );
}

// ============================================================================
// Guardia global de errores de red.
// Los fallos de red (proxy/VPN caído, sin internet) llegan como promesas sin
// catch desde capas internas (p. ej. el refresco de token de Supabase:
// _callRefreshToken → "Uncaught (in promise) TypeError: Failed to fetch") y
// desde extensiones del navegador ("Receiving end does not exist"). Aquí se
// convierten en avisos amigables en consola en lugar de errores sin capturar.
// Nota: ERR_PROXY_CONNECTION_FAILED en fonts/manifest/supabase es un problema
// del proxy local del equipo, no de la app; el navegador lo reporta como
// recurso fallido y no se puede "arreglar" desde código.
// ============================================================================
const NETWORK_ERROR_RE =
  /Failed to fetch|NetworkError|Network request failed|fetch failed|Load failed|ERR_PROXY_CONNECTION_FAILED|ERR_CONNECTION|ERR_NETWORK|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ECONNRESET|ENOTFOUND|Receiving end does not exist/i;

window.addEventListener('unhandledrejection', (event) => {
  const reason: any = event.reason;
  const raw = (reason && (reason.message || String(reason))) || '';
  if (NETWORK_ERROR_RE.test(raw)) {
    event.preventDefault();
    console.warn(
      '[portal] Error de red: no se pudo conectar con el servidor. Verifica tu conexión a internet, proxy o VPN e intenta de nuevo.'
    );
  }
});

window.addEventListener('error', (event) => {
  const raw = (event.message || '') + ' ' + ((event.filename || '') as string);
  if (NETWORK_ERROR_RE.test(raw)) {
    event.preventDefault();
    console.warn(
      '[portal] Error de red cargando un recurso. Verifica tu conexión a internet, proxy o VPN.'
    );
  }
});

// Register service worker for PWA offline support (production only)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
        // "none" = nunca usar la copia en cache HTTP del SW para el
        // script de update (valor válido según la spec; "never" no existe y
        // provocaba un TypeError en register()).
        updateViaCache: 'none',
      });
      await registration.update();

      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'activated') {
            window.location.reload();
          }
        });
      });

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        window.location.reload();
      });
    } catch (err) {
      console.warn('Service worker registration failed:', err);
    }
  });
}
