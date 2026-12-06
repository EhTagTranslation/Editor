// The build embeds its manifest so each worker retains its own immutable asset list.
const manifest = __ASSET_MANIFEST__;
const cacheName = 'ehtag-editor-' + manifest.timestamp;
const patterns = manifest.assetGroups.flatMap((group) => group.patterns).map((pattern) => new RegExp(pattern));
const assets = new Set(manifest.assetGroups.flatMap((group) => group.urls));
self.addEventListener('install', (event) => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(cacheName);
            const urls = manifest.assetGroups
                .filter((group) => group.installMode === 'prefetch')
                .flatMap((group) => group.urls);
            await cache.addAll(urls.map((url) => new Request(url, { cache: 'reload' })));
        })(),
    );
});
self.addEventListener('activate', (event) => {
    event.waitUntil(
        (async () => {
            for (const name of await caches.keys()) {
                if (name.startsWith('ehtag-editor-') && name !== cacheName) await caches.delete(name);
            }
            await self.clients.claim();
        })(),
    );
});
self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== 'GET' || request.headers.has('Authorization')) return;
    if (url.origin !== self.location.origin) {
        if (patterns.some((pattern) => pattern.test(url.href))) {
            event.respondWith(
                (async () => {
                    const cache = await caches.open(cacheName);
                    const cached = await cache.match(request);
                    if (cached) return cached;
                    const response = await fetch(request);
                    if (response.ok) await cache.put(request, response.clone());
                    return response;
                })(),
            );
        }
        return;
    }
    const path =
        request.mode === 'navigate' &&
        (/^[\/](?:edit|list)(?:\/|$)/.test(url.pathname) || !url.pathname.split('/').pop().includes('.')) &&
        !assets.has(url.pathname)
            ? '/index.html'
            : url.pathname;
    if (!assets.has(path)) return;
    event.respondWith(
        (async () => {
            const cache = await caches.open(cacheName);
            const cached = await cache.match(path);
            if (cached) return cached;
            const response = await fetch(request);
            if (response.ok) await cache.put(path, response.clone());
            return response;
        })(),
    );
});
