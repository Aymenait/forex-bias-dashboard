export function checkoutCredentials() {
    return {
        secret: Array.from(crypto.getRandomValues(new Uint8Array(32)),
            byte => byte.toString(16).padStart(2, '0')).join(''),
        idempotencyKey: crypto.randomUUID()
    };
}

export function createCheckoutApi(base, fetcher = fetch) {
    const root = new URL('/api/checkout/v1/', base);
    async function request(path, {secret, body} = {}) {
        const headers = {Accept: 'application/json'};
        if (secret) headers.Authorization = 'Bearer ' + secret;
        if (body) headers['Content-Type'] = 'application/json';
        const response = await fetcher(new URL(path, root), {
            method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body),
            credentials: 'omit', cache: 'no-store', redirect: 'error',
            referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000)
        });
        const data = await response.json();
        if (!response.ok) {
            const error = new Error(typeof data.error === 'string' ? data.error : 'unavailable');
            error.httpStatus = response.status;
            if (response.status === 409 && data.error === 'price_changed') error.quote = data.quote;
            throw error;
        }
        return data;
    }
    const orderPath = ref => 'orders/' + encodeURIComponent(ref);
    return {
        quote(id, currency) { return request('quote?' + new URLSearchParams({id, currency})); },
        create({productId, currency, method, expectedAmount}, {secret, idempotencyKey}) {
            return request('orders', {secret, body: {product_id: productId, currency, method,
                expected_amount: expectedAmount, idempotency_key: idempotencyKey}});
        },
        status(ref, secret) { return request(orderPath(ref), {secret}); },
        proof(ref, secret, body) { return request(orderPath(ref) + '/proof', {secret, body}); },
        receipt(ref, secret, body) { return request(orderPath(ref) + '/receipt', {secret, body}); },
        customerInput(ref, secret, value) {
            return request(orderPath(ref) + '/customer-input', {secret, body: {value}});
        }
    };
}
