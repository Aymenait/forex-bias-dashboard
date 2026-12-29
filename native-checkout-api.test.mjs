import test from 'node:test';
import assert from 'node:assert/strict';
import {checkoutCredentials, createCheckoutApi} from './native-checkout-api.mjs';

test('creation retries use the same credentials and explicitly confirm the quoted amount', async () => {
    const credentials = checkoutCredentials();
    assert.match(credentials.secret, /^[0-9a-f]{64}$/);
    assert.notEqual(credentials.secret, checkoutCredentials().secret);
    const calls = [];
    const api = createCheckoutApi('https://checkout.invalid', async (url, options) => {
        calls.push({url: String(url), options: {...options, signal: undefined}});
        return Response.json({error: 'price_changed', quote: {amount: '5.1'}}, {status: 409});
    });
    const selection = {productId: 'demo', currency: 'USDT', method: 'usdt', expectedAmount: '5.00'};
    for (let index = 0; index < 2; index++) {
        await assert.rejects(api.create(selection, credentials),
            error => error.message === 'price_changed' && error.quote.amount === '5.1');
    }
    assert.deepEqual(calls[0], calls[1]);
    const [{url, options}] = calls;
    assert.equal(url, 'https://checkout.invalid/api/checkout/v1/orders');
    assert.equal(options.headers.Authorization, 'Bearer ' + credentials.secret);
    assert.equal(options.redirect, 'error');
    assert.deepEqual(JSON.parse(options.body), {product_id: 'demo', currency: 'USDT', method: 'usdt',
        expected_amount: '5.00', idempotency_key: credentials.idempotencyKey});
});
