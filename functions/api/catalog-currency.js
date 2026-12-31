/**
 * Default catalog currency for a first visit — Cloudflare Pages Function
 * URL: /api/catalog-currency (GET)
 *
 * Read-only and stateless: the country comes only from Cloudflare's
 * request.cf on this request. Nothing is stored, no IP address or
 * country is logged or returned, and no external geo service is called.
 * Algeria defaults to DZD, any other known country to USDT, and an
 * unknown country to DZD. The visitor's manual choice is handled by
 * the frontend and always takes precedence over this default.
 */
export function onRequest({ request }) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        return json({ error: 'method_not_allowed' }, 405, {
            Allow: 'GET, HEAD',
        });
    }
    const country = String(request.cf?.country || '').trim().toUpperCase();
    const known = /^[A-Z]{2}$/.test(country)
        && country !== 'XX' && country !== 'T1';
    const currency = known && country !== 'DZ' ? 'USDT' : 'DZD';
    const origin = request.headers?.get('Origin');
    const cors = ['https://marketalgeria.store', 'https://www.marketalgeria.store'].includes(origin)
        ? {'Access-Control-Allow-Origin': origin, 'Vary': 'Origin'}
        : {'Vary': 'Origin'};
    return json({ currency }, 200, cors);
}

function json(body, status, extraHeaders = {}) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            // The answer depends on the visitor's country: never let a
            // shared cache serve one visitor's currency to another.
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
            ...extraHeaders,
        },
    });
}
