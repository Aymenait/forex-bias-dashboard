import test from 'node:test';
import assert from 'node:assert/strict';
import {createMockCheckout} from './native-checkout.mjs';

const request = {offer: {id: 'demo', name: 'Demo'}, currency: 'USDT', price: '4.5',
    method: 'Binance Pay', attempt: 'attempt'};
const stub = () => createMockCheckout({quote: async () => ({status: 'ok', price: '4.5'}),
    makeKey: () => 'opaque-demo-key'});

test('concurrent retries produce one reference and proof remains pending', async () => {
    const client = stub();
    const [order, retry] = await Promise.all([client.create(request), client.create(request)]);
    assert.deepEqual(order, retry);
    assert.deepEqual(await client.status(order.key), order);
    const after = await client.submit(order.key, {proof: 'demo-proof'});
    assert.equal(after.state, 'pending');
    assert.equal(after.submitted, true);
});

test('disabled methods, foreign keys, empty or oversized proof are rejected', async () => {
    const client = stub();
    await assert.rejects(client.create({...request, method: 'BaridiMob'}), /unavailable/);
    const {key} = await client.create(request);
    await assert.rejects(client.status('wrong-key'), /missing/);
    await assert.rejects(client.submit(key, {proof: ''}), /invalid/);
    await assert.rejects(client.submit(key, {proof: '', receipt: {size: 3_000_000, type: 'image/png'}}), /invalid/);
});

test('changed price and unavailable stock produce no order', async () => {
    for (const result of [{status: 'changed', price: '5'}, {status: 'unavailable'}]) {
        const client = createMockCheckout({quote: async () => result, makeKey: () => assert.fail()});
        assert.deepEqual(await client.create(request), result);
    }
});
