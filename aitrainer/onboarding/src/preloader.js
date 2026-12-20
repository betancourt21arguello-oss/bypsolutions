// Service Worker para mantener dominio activo y cache básico
const CACHE_NAME = 'byp-onboarding-v2';
const STATIC_ASSETS = [
  '/aitrainer/onboarding/',
  '/aitrainer/onboarding/index_enhanced.html',
  '/aitrainer/podio/logo.webp'
];

// Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/aitrainer/onboarding/sw.js')
      .then(() => console.log('Service Worker registrado'))
      .catch(err => console.log('Error al registrar SW:', err));
  });
}

// Mantener dominio activo con heartbeats
function keepAlive() {
  setTimeout(() => {
    fetch('/aitrainer/onboarding/', { 
      method: 'HEAD',
      cache: 'no-store'
    }).finally(keepAlive);
  }, 30000);
}

// Iniciar heartbeat cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', keepAlive);