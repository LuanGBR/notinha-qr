// Guarda o app no celular para abrir offline e termina envios pendentes.
// Ao publicar uma versão nova, troque o número abaixo.
importScripts('envio.js');
const CACHE = 'notinha-qr-v12';
const SHELL = ['./', 'index.html', 'envio.js', 'jsQR.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// O Android chama isto quando a internet volta, mesmo com o app fechado. Lançar erro pede nova tentativa.
self.addEventListener('sync', e => {
  if (e.tag !== 'enviar') return;
  e.waitUntil(Envio.enviar().then(r => {
    new BroadcastChannel('qr-lote').postMessage('mudou');
    if (r === 'rede' || r === 'servidor') throw new Error(r);
  }));
});
// Responde do cache na hora e atualiza em segundo plano quando há rede.
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || !(u.origin === location.origin || /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(r => {
      if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone());
      return r;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net;
    if (r) return r;
    if (req.mode === 'navigate') return c.match('index.html');
    return new Response('', { status: 504 });
  }));
});
