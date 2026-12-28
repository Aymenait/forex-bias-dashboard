import { onRequest } from './catalog-currency.js';

function call(country, method = 'GET') {
    const request = new Request('https://example.test/api/catalog-currency', {
        method,
    });
    if (country !== undefined) {
        Object.defineProperty(request, 'cf', { value: { country } });
    }
    return onRequest({ request });
}

describe('/api/catalog-currency', () => {
    test.each([
        ['DZ', 'DZD'],
        ['dz', 'DZD'],
        ['FR', 'USDT'],
        ['US', 'USDT'],
        ['MA', 'USDT'],
        ['XX', 'DZD'],
        ['T1', 'DZD'],
        ['', 'DZD'],
        [undefined, 'DZD'],
        ['DZA', 'DZD'],
        ['D1', 'DZD'],
    ])('country %s defaults to %s', async (country, currency) => {
        const response = call(country);
        expect(response.status).toBe(200);
        expect(response.headers.get('cache-control'))
            .toBe('private, no-store');
        expect(response.headers.get('content-type'))
            .toContain('application/json');
        // Exactly the currency: no country or IP is ever returned.
        await expect(response.json()).resolves.toEqual({ currency });
    });

    test('missing cf object defaults to DZD', async () => {
        const response = call(undefined);
        await expect(response.json()).resolves.toEqual({ currency: 'DZD' });
    });

    test('non-GET methods are rejected read-only', async () => {
        const response = call('DZ', 'POST');
        expect(response.status).toBe(405);
        expect(response.headers.get('allow')).toBe('GET, HEAD');
        expect(response.headers.get('cache-control'))
            .toBe('private, no-store');
    });
});
