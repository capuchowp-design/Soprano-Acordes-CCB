const CACHE_NAME = 'digitahinos-soprano-acordes-v3.5.2';
const CORE = ['./', './index.html', './style.css', './manifest.json', './hinos/index.json',
  './js/xml.js', './js/mxl.js', './js/harmony.js', './js/guitar.js', './js/fingering.js', './js/arrange.js', './js/synth.js', './js/render.js', './js/fretboard.js', './js/guitar3d.js', './js/player.js', './js/pro.js', './js/app.js'];
// amostras reais de violão (nylon e aço): notas MIDI 38–79
for (const ins of ['nylon', 'steel']) for (let m = 38; m <= 79; m++) CORE.push('./sounds/' + ins + '/' + m + '.mp3');
// instalacao sempre buscando da rede (cache:'reload'), sem reaproveitar cache antigo
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).catch(() => { }).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('digitahinos-soprano-acordes-') && x !== CACHE_NAME).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return; const url = new URL(e.request.url); if (url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE_NAME).then(c => c.match(e.request)).then(hit => hit || fetch(e.request).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(e.request, copy)); } return res; }).catch(() => caches.open(CACHE_NAME).then(c => c.match('./index.html')))));
});
