// Service worker for the 3Ahub PWA. Scope and cache are restricted to the
// exact public /app/ shell allowlist. API responses, account data, orders,
// balances, checkout/top-up payloads and any arbitrary /app/* navigation are
// never intercepted or cached. Requests carrying a query string or a Range
// header are never intercepted, whatever their destination. Responses marked
// no-store/private (including private with a value, e.g. private="Set-Cookie")
// are never stored.
const CACHE = '3ahub-app-shell-v3';
const SHELL = [
    '/app/',
    '/app/index.html',
    '/app/app.css',
    '/app/app.js',
    '/app/api.js',
    '/app/catalog.js',
    '/app/i18n.js',
    '/app/guide.js',
    '/app/ui.js',
    '/app/views-shop.js',
    '/app/views-checkout.js',
    '/app/views-orders.js',
    '/app/views-order.js',
    '/app/views-account.js',
    '/app/views-topup.js',
    '/app/manifest.webmanifest',
    '/app/icons/icon-192.png',
    '/app/icons/icon-512.png',
    '/app/icons/icon-maskable-512.png',
    '/app/icons/apple-touch-icon.png',
    '/app/icons/favicon-64.png'
];
const SHELL_PATHS = new Set(SHELL);
// Only these exact document routes may use the cached shell as offline fallback.
const DOCUMENT_PATHS = new Set(['/app/', '/app/index.html']);
const OFFLINE_DOCUMENT = '/app/index.html';

function isNavigation(request) {
    return request.mode === 'navigate';
}

function isCacheableResponse(response) {
    if (!response || !response.ok || response.type !== 'basic' || response.redirected) return false;
    const cacheControl = (response.headers.get('cache-control') || '').toLowerCase();
    // Match directive names, including those carrying a value: no-store,
    // private, private="Set-Cookie", private=set-cookie...
    if (/(^|[,\s])(no-store|private)(?=\s|,|=|$)/.test(cacheControl)) return false;
    if ((response.headers.get('vary') || '').trim() === '*') return false;
    return true;
}

function sameOrigin(response) {
    try {
        return new URL(response.url).origin === self.location.origin;
    } catch {
        return false;
    }
}

function remember(cacheKey, response) {
    const copy = response.clone();
    caches.open(CACHE).then(cache => cache.put(cacheKey, copy)).catch(() => {});
}

async function precache() {
    const cache = await caches.open(CACHE);
    await Promise.all(SHELL.map(async path => {
        const response = await fetch(new Request(path, {cache: 'reload'}));
        if (!isCacheableResponse(response) || !sameOrigin(response)) {
            throw new Error('Shell resource is not cacheable: ' + path);
        }
        await cache.put(path, response);
    }));
}

self.addEventListener('install', event => {
    event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(key => key.startsWith('3ahub-app-shell-') && key !== CACHE)
                .map(key => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;
    if (request.headers.has('authorization') || request.headers.has('x-csrf-token') || request.headers.has('range')) return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    // Refuse query strings before both branches: a navigation such as
    // /app/?v=1 or any resource with a query is never intercepted, cached or
    // answered with the cached shell.
    if (url.search) return;

    // Navigations: only the exact public shell routes (/app/ and
    // /app/index.html). Any other /app/* path goes straight to the network
    // untouched and is never answered with the cached shell.
    if (isNavigation(request)) {
        if (!DOCUMENT_PATHS.has(url.pathname)) return;
        event.respondWith((async () => {
            try {
                const response = await fetch(request);
                const contentType = (response.headers.get('content-type') || '').toLowerCase();
                if (isCacheableResponse(response) && sameOrigin(response)
                    && contentType.includes('text/html')
                    && DOCUMENT_PATHS.has(new URL(response.url).pathname)) {
                    remember(OFFLINE_DOCUMENT, response);
                }
                return response;
            } catch {
                const cached = await caches.match(OFFLINE_DOCUMENT);
                return cached || Response.error();
            }
        })());
        return;
    }

    // Sub-resources: exact shell paths only (no query string, no range).
    if (!SHELL_PATHS.has(url.pathname)) return;
    event.respondWith(
        caches.match(url.pathname).then(cached => {
            const network = fetch(request).then(response => {
                if (isCacheableResponse(response) && sameOrigin(response)) {
                    remember(url.pathname, response);
                }
                return response;
            }).catch(() => cached || Response.error());
            return cached || network;
        })
    );
});
