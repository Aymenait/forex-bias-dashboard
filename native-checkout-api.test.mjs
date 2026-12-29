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

test('checkout preserves exact quote, retries safely, and requires a new action after a price conflict', async () => {
    const {createCheckoutSession} = await import('./native-checkout-session.mjs');
    const quote = {id: 'demo', amount: '5.000', currency: 'USDT', in_stock: true,
        methods: [{id: 'on_chain', currency: 'USDT', available: true, verification: 'manual'}]};
    const calls = [];
    let keys = 0;
    const client = createCheckoutSession({async create(selection, credentials) {
        calls.push({selection, credentials});
        if (calls.length === 1) throw Error('network');
        if (calls.length === 2) throw Object.assign(Error('price_changed'), {quote: {...quote, amount: '6.00'}});
        return {order_ref: 'demo-ref', status: 'pending_payment', delivery: {content: 'ignored'}};
    }}, () => ({secret: String(++keys)}));
    await assert.rejects(client.create({quote, method: 'on_chain'}), /network/);
    const {changedQuote} = await client.create({quote, method: 'on_chain'});
    assert.deepEqual(calls[0], calls[1]);
    assert.equal(calls[0].selection.expectedAmount, '5.000');
    assert.equal(calls.length, 2);
    const {order} = await client.create({quote: changedQuote, method: 'on_chain'});
    assert.equal(calls[2].selection.expectedAmount, '6.00');
    assert.notEqual(calls[2].credentials, calls[1].credentials);
    assert.equal(order.delivery, undefined);
});

test('delivery is only projected for an authenticated delivered order', async () => {
    const {checkoutOrderView, createCheckoutSession} = await import('./native-checkout-session.mjs');
    const order = {order_ref: 'demo-ref', status: 'delivered', delivery: {content: 'demo item'}};
    assert.equal(checkoutOrderView(order).delivery, undefined);
    const client = createCheckoutSession({async status() { return order; }});
    await assert.rejects(client.recover('other-ref', 'f'.repeat(64)), /missing/);
    assert.equal((await client.recover('demo-ref', 'f'.repeat(64))).delivery, 'demo item');
});
