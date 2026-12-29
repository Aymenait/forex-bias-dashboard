import {checkoutCredentials} from './native-checkout-api.mjs';

export function availableMethods(quote, currency) {
    if (quote?.in_stock !== true || quote.currency !== currency || !Array.isArray(quote.methods)) return [];
    return quote.methods.filter(method => method.available === true && method.currency === currency &&
        typeof method.id === 'string' && method.id.length > 0);
}

export function checkoutOrderView(order, authenticated = false) {
    const {order_ref, amount, currency, method, status, expires_at, payment_instructions} = order;
    return {
        reference: order_ref, amount, currency, method, status, expiresAt: expires_at,
        instructions: authenticated && status === 'pending_payment' ? payment_instructions : undefined,
        delivery: authenticated && status === 'delivered' && typeof order.delivery?.content === 'string'
            ? order.delivery.content : undefined
    };
}

export function createCheckoutSession(api, newCredentials = checkoutCredentials) {
    let attempt;
    return {
        async create({quote, method}) {
            if (!availableMethods(quote, quote.currency).some(candidate => candidate.id === method) ||
                typeof quote.amount !== 'string' || !/^\d+(\.\d+)?$/.test(quote.amount)) {
                throw new Error('unavailable');
            }
            const selection = {productId: quote.id, currency: quote.currency, method, expectedAmount: quote.amount};
            const fingerprint = JSON.stringify(selection);
            if (attempt?.fingerprint !== fingerprint) attempt = {fingerprint, credentials: newCredentials()};
            const pending = attempt;
            try {
                const order = await api.create(selection, pending.credentials);
                return {order: checkoutOrderView(order, true), secret: pending.credentials.secret};
            } catch (error) {
                if (error.message !== 'price_changed') throw error;
                if (attempt === pending) attempt = undefined;
                return {changedQuote: error.quote};
            }
        },
        async recover(reference, secret) {
            if (!reference || !/^[a-f0-9]{64}$/.test(secret)) throw new Error('missing');
            const order = await api.status(reference, secret);
            if (order.order_ref !== reference) throw new Error('missing');
            return checkoutOrderView(order, true);
        }
    };
}
