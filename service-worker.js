const CACHE_VERSION = 'v5';
const CACHE_STATIC = `classificador-static-${CACHE_VERSION}`;
const CACHE_MODELS = `classificador-models-${CACHE_VERSION}`;

function getAppShellUrls() {
  const scope = self.registration.scope;
  return [
    new URL('./', scope).href,
    new URL('./index.html', scope).href,
    new URL('./manifest.json', scope).href,
  ];
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_STATIC).then(async (cache) => {
      const urls = getAppShellUrls();
      await Promise.allSettled(urls.map((url) => cache.add(url)));
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  const cachesValidos = [CACHE_STATIC, CACHE_MODELS];
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !cachesValidos.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(request.url);
  } catch {
    return;
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return;
  }

  if (isModelWeight(parsedUrl)) {
    event.respondWith(cacheFirstModel(request));
    return;
  }

  if (isFontAsset(parsedUrl)) {
    event.respondWith(cacheFirstAsset(request, CACHE_STATIC));
    return;
  }

  if (parsedUrl.origin === self.location.origin) {
    event.respondWith(networkFirstSameOrigin(request));
  }
});

async function cacheFirstModel(request) {
  const cached = await caches.match(request);
  if (cached) {
    return cached;
  }

  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE_MODELS);
    cache.put(request, response.clone());
  }
  return response;
}

async function cacheFirstAsset(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) {
    return cached;
  }

  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(cacheName);
    cache.put(request, response.clone());
  }
  return response;
}

async function networkFirstSameOrigin(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_STATIC);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) {
      return cached;
    }

    if (
      request.mode === 'navigate' ||
      request.headers.get('accept')?.includes('text/html')
    ) {
      const scope = self.registration.scope;
      const fallback =
        (await caches.match(new URL('./index.html', scope).href)) ||
        (await caches.match(new URL('./', scope).href));
      if (fallback) {
        return fallback;
      }
    }

    return new Response('Recurso indisponivel offline.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

function isFontAsset(parsedUrl) {
  return (
    parsedUrl.hostname === 'fonts.googleapis.com' ||
    parsedUrl.hostname === 'fonts.gstatic.com'
  );
}

function isModelWeight(parsedUrl) {
  const href = parsedUrl.href;
  return (
    parsedUrl.hostname === 'storage.googleapis.com' ||
    parsedUrl.hostname === 'tfhub.dev' ||
    /\.(bin|pb)(\?|$)/.test(parsedUrl.pathname) ||
    href.includes('model.json') ||
    href.includes('group1-shard')
  );
}
