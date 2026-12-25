const CACHE_NAME = 'keuanganku-pwa-v6.92';
// Berkas dari luar (font, Chart.js, dll.) disimpan terpisah dan TIDAK ikut dihapus setiap versi baru,
// supaya tidak diunduh ulang (font ikon saja lebih dari 1 MB).
const STATIC_CACHE = 'keuanganku-luar-v1';
const SHELL = './index.html';
// Saat dikembangkan di komputer (localhost) halaman selalu diambil langsung, supaya perubahan kode langsung terlihat
const IS_DEV = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(self.location.hostname);
const ASSETS_TO_CACHE = [
  './pesan.html',
  './poster-panduan-penggunaan.html',
  './panduan-pengguna.html',
  './manifest.json',
  './favicon.ico',
  './icon-48.png',
  './icon-96.png',
  './icon-128.png',
  './icon-192.png',
  './icon-512.png',
  './icon.svg',
  './logo.png'
];
// Berkas luar yang alamatnya sudah memuat nomor versi / tidak pernah berubah: cukup dari simpanan
const LUAR_TETAP = ['fonts.gstatic.com', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com'];

function sameTag(a, b) {
  if (!a || !b) return false;
  const ta = a.headers.get('etag') || a.headers.get('last-modified');
  const tb = b.headers.get('etag') || b.headers.get('last-modified');
  return !!ta && ta === tb;
}

// Ambil halaman utama terbaru dari server dan simpan untuk pembukaan berikutnya
async function refreshShell(mode) {
  try {
    const res = await fetch(new Request(SHELL, { cache: mode || 'no-cache' }));
    if (res && res.status === 200) {
      const cache = await caches.open(CACHE_NAME);
      if (!sameTag(await cache.match(SHELL), res)) await cache.put(SHELL, res.clone());
    }
    return res;
  } catch (e) {
    return null;
  }
}

function isShell(url) {
  if (url.origin !== self.location.origin) return false;
  const base = new URL('./', self.registration.scope).pathname;
  return url.pathname === base || url.pathname === base + 'index.html';
}

// Install Event
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // Halaman utama diambil langsung dari server (bukan dari simpanan browser), agar versi baru benar-benar baru
    await refreshShell('reload');
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(ASSETS_TO_CACHE).catch(() => {});
  })());
  // Tidak langsung skipWaiting: versi baru menunggu sampai pengguna menekan tombol "Perbarui"
  // (lihat applyAppUpdate di index.html) agar halaman tidak reload saat sedang mengisi form.
});

// Message Event (Menerima perintah update dari aplikasi)
self.addEventListener('message', (event) => {
  if (event.data && event.data.action === 'skipWaiting') {
    self.skipWaiting();
  }
});

// Notification Click Event (Buka/fokus ke aplikasi saat notifikasi ditekan)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow('./index.html');
      }
    })
  );
});

// Activate Event
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const luar = await caches.open(STATIC_CACHE);
    for (const key of keys) {
      // Hanya simpanan versi lama aplikasi ini (simpanan Dev Portal tidak disentuh)
      if (key === CACHE_NAME || key.indexOf('keuanganku-pwa-') !== 0) continue;
      // Berkas luar dari versi lama dipindahkan, supaya tidak diunduh ulang
      try {
        const old = await caches.open(key);
        for (const req of await old.keys()) {
          if (new URL(req.url).origin === self.location.origin) continue;
          if (await luar.match(req)) continue;
          const res = await old.match(req);
          if (res) await luar.put(req, res);
        }
      } catch (e) {}
      await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

// Fetch Event
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = event.request.url;
  const isFontCss = reqUrl.includes('fonts.googleapis.com');
  if (reqUrl.includes('script.google.com') ||
      reqUrl.includes('accounts.google.com') ||
      (reqUrl.includes('googleapis.com') && !isFontCss) ||
      reqUrl.includes('er-api.com')) return; // layanan Google & kurs mata uang harus selalu langsung ke server

  const url = new URL(reqUrl);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  const sameOrigin = url.origin === self.location.origin;

  // 1) Halaman utama aplikasi: tampilkan LANGSUNG dari simpanan (tidak menunggu unduhan ~0,5 MB setiap kali dibuka),
  //    lalu versi terbaru diambil di latar belakang dan dipakai pada pembukaan berikutnya.
  if (event.request.mode === 'navigate' && isShell(url) && !IS_DEV) {
    event.respondWith((async () => {
      const cached = await caches.match(SHELL);
      if (cached) {
        event.waitUntil(refreshShell());
        return cached;
      }
      const net = await refreshShell();
      return net || Response.error();
    })());
    return;
  }

  // 2) Halaman lain & permintaan langsung ke index.html: server dulu, simpanan bila offline
  const isHtmlRequest = event.request.mode === 'navigate' ||
                        url.pathname.endsWith('/') ||
                        url.pathname.endsWith('index.html');
  if (isHtmlRequest) {
    event.respondWith(
      fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && sameOrigin && !isShell(url)) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseToCache));
        }
        return networkResponse;
      }).catch(() => {
        return caches.match(event.request).then((cached) => cached || caches.match(SHELL));
      })
    );
    return;
  }

  // 3) Data milik sendiri yang harus selalu baru (harga emas, pemeriksaan versi, alamat ber-"?t="):
  //    server dulu; satu salinan per berkas disimpan hanya sebagai cadangan saat offline.
  if (sameOrigin && (url.search || (url.pathname.endsWith('.json') && !url.pathname.endsWith('manifest.json')))) {
    event.respondWith(
      fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && url.pathname.endsWith('.json')) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(url.pathname, responseToCache));
        }
        return networkResponse;
      }).catch(() => caches.match(url.pathname).then((cached) => cached || Response.error()))
    );
    return;
  }

  // 4) Gambar, ikon, font, dan pustaka: simpanan dulu
  const cacheName = sameOrigin ? CACHE_NAME : STATIC_CACHE;
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fromNetwork = () => fetch(event.request).then((networkResponse) => {
        if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
          const responseToCache = networkResponse.clone();
          caches.open(cacheName).then((cache) => cache.put(event.request, responseToCache));
        }
        return networkResponse;
      });
      if (cachedResponse) {
        // perbarui diam-diam di latar belakang, kecuali berkas luar yang tidak pernah berubah
        if (LUAR_TETAP.indexOf(url.hostname) < 0) event.waitUntil(fromNetwork().catch(() => {}));
        return cachedResponse;
      }
      return fromNetwork();
    })
  );
});
