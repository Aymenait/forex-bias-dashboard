import {availableMethods, checkoutOrderView, createCheckoutSession} from './native-checkout-session.mjs';

const names = {binance_pay: 'Binance Pay', usdt_trc20: 'USDT · TRC20',
    usdt_bep20: 'USDT · BEP20', usdt_plasma: 'USDT · Plasma', baridimob: 'BaridiMob'};
export const checkoutMethodName = method => names[method] || method;

export function createLiveCheckout(api) {
    const session = createCheckoutSession(api);
    const adapt = (order, key) => ({...order, key, price: order.amount,
        state: {pending_payment: 'pending', awaiting_confirmation: 'review',
            paid_pending_delivery: 'verified'}[order.status] || order.status});
    const view = (order, key) => adapt(checkoutOrderView(order, true), key);
    return {
        async quote(id, currency) { return api.quote(id, currency); },
        methodsFor(currency, quote) { return availableMethods(quote, currency).map(method => method.id); },
        async create({method, quote}) {
            const result = await session.create({quote, method});
            if (result.changedQuote) return {status: 'changed', quote: result.changedQuote};
            return adapt(result.order, result.secret);
        },
        async status(key, reference) { return adapt(await session.recover(reference, key), key); },
        reset() { session.reset(); },
        async submit(key, {reference, method, proof, receipt, payerHint}) {
            if (method === 'baridimob') {
                const types = ['image/jpeg', 'image/png', 'image/webp'];
                if (!receipt?.size || receipt.size > 2 * 1024 * 1024 || !types.includes(receipt.type)) throw new Error('invalid');
                const bytes = new Uint8Array(await receipt.arrayBuffer());
                let binary = '';
                for (let offset = 0; offset < bytes.length; offset += 8192) {
                    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
                }
                return view(await api.receipt(reference, key, {filename: receipt.name,
                    content_type: receipt.type, data_base64: btoa(binary)}), key);
            }
            if (!proof || (method !== 'binance_pay' && !method?.startsWith('usdt_'))) throw new Error('invalid');
            return view(await api.proof(reference, key, {payment_ref: proof,
                ...(method === 'binance_pay' && payerHint ? {payer_hint: payerHint} : {})}), key);
        },
        async submitInput(key, reference, value) {
            return view(await api.customerInput(reference, key, value), key);
        }
    };
}
