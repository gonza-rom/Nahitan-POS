// Service worker mínimo: permite instalar la app en el celular.
// No guarda nada en caché: el POS siempre necesita datos en vivo.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
