import { METHOD_IDS, catalogImageUrl, compareDecimal } from './catalog.js';

const ORDER_REF = /^[A-Za-z0-9._-]{1,100}$/;
const PRODUCT_ID = /^[A-Za-z0-9_-]{1,64}$/;
const STATUS = /^[a-z][a-z_]{0,39}$/;
const AMOUNT = /^\d+(\.\d{1,8})?$/;
const TEXT_LIMIT = 500;
export const TOPUP_METHOD_IDS = ['binance_pay', 'usdt_bep20', 'usdt_trc20', 'usdt_plasma'];
const TOPUP_AMOUNT = /^\d+(\.\d{1,2})?$/;
const TOPUP_STATUSES = new Set(['pending_payment', 'awaiting_confirmation', 'credited', 'expired']);

export class ApiError extends Error {
    constructor(code, {status = 0, data = null, quote = undefined} = {}) {
        super(code);
        this.name = 'ApiError';
        this.code = code;
        this.status = status;
        this.data = data;
        if (quote !== undefined) this.quote = quote;
    }
}

function cleanText(value, max = TEXT_LIMIT) {
    if (typeof value !== 'string') return '';
    return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
}

function validAmount(value) {
    const raw = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
    return typeof raw === 'string' && AMOUNT.test(raw) && raw.length <= 24 ? raw : null;
}

export function normalizeSession(data) {
    if (!data || data.ok !== true || typeof data.authenticated !== 'boolean') throw new ApiError('invalid');
    const auth = {telegramLogin: data.auth?.telegram_login === true};
    if (!data.authenticated) return {authenticated: false, user: null, csrfToken: '', auth};
    const csrfToken = typeof data.csrf_token === 'string' && /^[A-Za-z0-9._~-]{8,256}$/.test(data.csrf_token)
        ? data.csrf_token : '';
    if (!csrfToken) throw new ApiError('invalid');
    return {
        authenticated: true,
        user: {
            name: cleanText(data.user?.first_name, 80) || cleanText(data.user?.username, 80),
            username: cleanText(data.user?.username, 80)
        },
        csrfToken,
        auth
    };
}

export function normalizeProducts(data) {
    const list = Array.isArray(data?.products) ? data.products : null;
    const valid = data && (data.version === 1 || (data.ok === true && list));
    if (!valid || !list) throw new ApiError('invalid');
    const seen = new Set();
    const products = [];
    for (const product of list) {
        if (!product || typeof product.id !== 'string' || !PRODUCT_ID.test(product.id) ||
            typeof product.name !== 'string' || !product.name.trim() || product.name.length > 200 ||
            seen.has(product.id)) continue;
        seen.add(product.id);
        products.push(product);
    }
    return products;
}

export function normalizeBalance(data) {
    if (!data || data.ok !== true || data.currency !== 'USDT') throw new ApiError('invalid');
    const balance = validAmount(data.balance_usdt);
    if (balance === null) throw new ApiError('invalid');
    return {balanceUsdt: balance, currency: 'USDT'};
}

function validTopUpAmount(value) {
    return typeof value === 'string' && TOPUP_AMOUNT.test(value) && value.length <= 20 ? value : null;
}

function validIsoDate(value) {
    if (typeof value !== 'string' || value.length > 40) return null;
    return Number.isNaN(Date.parse(value)) ? null : value;
}

export function normalizeTopUpOptions(data) {
    if (!data || data.ok !== true || data.currency !== 'USDT' || !Array.isArray(data.methods)) throw new ApiError('invalid');
    const min = validTopUpAmount(data.min_amount_usdt);
    const max = validTopUpAmount(data.max_amount_usdt);
    if (min === null || max === null || compareDecimal(min, max) > 0) throw new ApiError('invalid');
    const presets = Array.isArray(data.preset_amounts_usdt)
        ? data.preset_amounts_usdt.filter(value => {
            const amount = validTopUpAmount(value);
            return amount !== null && compareDecimal(amount, min) >= 0 && compareDecimal(amount, max) <= 0;
        })
        : [];
    const methods = [];
    for (const method of data.methods) {
        if (!method || typeof method !== 'object' || !TOPUP_METHOD_IDS.includes(method.id)) continue;
        if (methods.some(item => item.id === method.id)) continue;
        methods.push({
            id: method.id,
            verification: method.verification === 'auto' ? 'auto' : 'manual_review',
            available: method.available === true,
            network: cleanText(method.network, 40)
        });
    }
    // Additive recovery flag: absent means new top-ups are allowed (server
    // contract default true). false disables NEW top-up creation while the
    // resume list, status reads and proofs for existing top-ups stay usable.
    return {currency: 'USDT', presets, minAmount: min, maxAmount: max, methods, newTopUpsEnabled: data.new_topups_enabled !== false};
}

export function normalizeTopUp(raw) {
    if (!raw || typeof raw !== 'object') throw new ApiError('invalid');
    if (typeof raw.ref !== 'string' || !ORDER_REF.test(raw.ref)) throw new ApiError('invalid');
    if (!TOPUP_STATUSES.has(raw.status)) throw new ApiError('invalid');
    const amount = validTopUpAmount(raw.amount_usdt);
    if (amount === null || raw.currency !== 'USDT' || !TOPUP_METHOD_IDS.includes(raw.method)) throw new ApiError('invalid');
    const info = raw.payment_instructions && typeof raw.payment_instructions === 'object' ? raw.payment_instructions : null;
    const destination = info ? cleanText(info.destination, 256) : '';
    const instructions = raw.status === 'pending_payment' && destination
        ? {
            destination,
            reference: cleanText(info.reference, 100),
            network: cleanText(info.network, 40)
        }
        : null;
    const attempts = Number.isSafeInteger(raw.proof_attempts_remaining) &&
        raw.proof_attempts_remaining >= 0 && raw.proof_attempts_remaining <= 100
        ? raw.proof_attempts_remaining : null;
    const balance = raw.status === 'credited' ? validAmount(raw.balance_usdt) : null;
    return {
        ref: raw.ref,
        status: raw.status,
        amountUsdt: amount,
        currency: 'USDT',
        method: raw.method,
        verification: raw.verification === 'auto' ? 'auto' : 'manual_review',
        createdAt: validIsoDate(raw.created_at),
        expiresAt: validIsoDate(raw.expires_at),
        proofAttemptsRemaining: attempts,
        instructions,
        balanceUsdt: balance
    };
}

// Owner-scoped list of safe top-up summaries for resuming after a reload or an
// external payment handoff. List rows never carry destinations, balances or
// payer data; anything extra is dropped here so the sheet can only resume the
// exact ref through the authenticated status endpoint.
export function normalizeTopUpList(data) {
    if (!data || data.ok !== true || !Array.isArray(data.top_ups) || data.top_ups.length > 50) throw new ApiError('invalid');
    const items = [];
    for (const raw of data.top_ups) {
        let item;
        try { item = normalizeTopUp(raw); } catch { continue; }
        if (items.some(existing => existing.ref === item.ref)) continue;
        items.push({...item, instructions: null, balanceUsdt: null});
    }
    return items;
}

export function normalizeOrderSummary(row) {
    if (!row || typeof row.ref !== 'string' || !ORDER_REF.test(row.ref)) return null;
    const amount = validAmount(row.amount);
    if (amount === null) return null;
    const currency = row.currency === 'DZD' || row.currency === 'USDT' ? row.currency : cleanText(row.currency, 8);
    if (!currency) return null;
    return {
        ref: row.ref,
        productName: cleanText(row.product_name, 200),
        amount,
        currency,
        status: typeof row.status === 'string' && STATUS.test(row.status) ? row.status : 'unknown',
        method: typeof row.method === 'string' && METHOD_IDS.includes(row.method) ? row.method : cleanText(row.method, 32),
        createdAt: row.created_at ?? null
    };
}

export function normalizeOrderList(data) {
    if (!data || data.ok !== true || !Array.isArray(data.orders)) throw new ApiError('invalid');
    return data.orders.map(normalizeOrderSummary).filter(Boolean);
}

function normalizeInstructions(raw, fallbackCurrency) {
    if (!raw || typeof raw !== 'object') return null;
    const destination = cleanText(raw.destination, 256);
    if (!destination) return null;
    const amount = validAmount(raw.amount);
    const currency = raw.currency === 'DZD' || raw.currency === 'USDT' ? raw.currency : fallbackCurrency;
    return {
        method: typeof raw.method === 'string' && METHOD_IDS.includes(raw.method) ? raw.method : cleanText(raw.method, 32),
        currency,
        amount: amount ?? '',
        destination,
        reference: cleanText(raw.reference, 100),
        network: cleanText(raw.network, 40),
        beneficiaryName: cleanText(raw.beneficiary_name, 120),
        verification: cleanText(raw.verification, 20)
    };
}

export function normalizeOrderView(raw) {
    if (!raw || typeof raw !== 'object') throw new ApiError('invalid');
    const ref = raw.order_ref ?? raw.ref;
    if (typeof ref !== 'string' || !ORDER_REF.test(ref)) throw new ApiError('invalid');
    const status = typeof raw.status === 'string' && STATUS.test(raw.status) ? raw.status : 'unknown';
    const amount = validAmount(raw.amount);
    if (amount === null) throw new ApiError('invalid');
    const currency = raw.currency === 'DZD' || raw.currency === 'USDT' ? raw.currency : cleanText(raw.currency, 8);
    if (!currency) throw new ApiError('invalid');
    const deliveryRaw = raw.delivery && typeof raw.delivery === 'object' ? raw.delivery.content : undefined;
    const delivery = typeof deliveryRaw === 'string' && deliveryRaw.trim()
        ? deliveryRaw.replace(/\r\n?/g, '\n').slice(0, 8000) : null;
    return {
        ref,
        status,
        productName: cleanText(raw.product_name, 200),
        amount,
        currency,
        method: typeof raw.method === 'string' && METHOD_IDS.includes(raw.method) ? raw.method : cleanText(raw.method, 32),
        createdAt: raw.created_at ?? null,
        expiresAt: Number.isSafeInteger(raw.expires_at) ? raw.expires_at : null,
        needsInput: (raw.needs_customer_input === true || raw.awaiting_input === true) && status === 'paid_pending_delivery',
        inputLabel: cleanText(raw.input_label, 120),
        inputInstructions: cleanText(raw.input_instructions, 600),
        instructions: status === 'pending_payment' || status === 'awaiting_confirmation'
            ? normalizeInstructions(raw.payment_instructions, currency) : null,
        delivery,
        proofAttemptsRemaining: Number.isSafeInteger(raw.proof_attempts_remaining) ? raw.proof_attempts_remaining : null
    };
}

function normalizeQuoteRaw(raw, {productId, currency} = {}) {
    if (!raw || typeof raw !== 'object') throw new ApiError('invalid');
    const id = raw.id;
    if (typeof id !== 'string' || !PRODUCT_ID.test(id)) throw new ApiError('invalid');
    if (productId && id !== productId) throw new ApiError('invalid');
    if (raw.currency !== 'DZD' && raw.currency !== 'USDT') throw new ApiError('invalid');
    if (currency && raw.currency !== currency) throw new ApiError('invalid');
    const amount = validAmount(raw.amount);
    if (amount === null) throw new ApiError('invalid');
    if (raw.in_stock !== true) throw new ApiError('out_of_stock');
    if (!Array.isArray(raw.methods)) throw new ApiError('invalid');
    const methods = [];
    for (const method of raw.methods) {
        if (!method || !METHOD_IDS.includes(method.id) || method.available !== true) continue;
        if (method.currency !== raw.currency) continue;
        if (methods.some(item => item.id === method.id)) continue;
        methods.push({
            id: method.id,
            currency: raw.currency,
            available: true,
            verification: cleanText(method.verification, 20)
        });
    }
    return {
        id,
        name: cleanText(raw.name, 200),
        currency: raw.currency,
        amount,
        priceUsdt: validAmount(raw.price_usdt) ?? '',
        priceDzd: validAmount(raw.price_dzd) ?? '',
        inStock: true,
        methods
    };
}

export function normalizeQuote(data, expected) {
    if (!data || typeof data !== 'object') throw new ApiError('invalid');
    const raw = data.quote && typeof data.quote === 'object' ? data.quote : data;
    return normalizeQuoteRaw(raw, expected);
}

function unwrapOrder(data) {
    if (!data || typeof data !== 'object') throw new ApiError('invalid');
    if (data.ok === false) throw new ApiError('invalid');
    const raw = data.order && typeof data.order === 'object' ? data.order : data;
    return normalizeOrderView(raw);
}

export function createAppApi({base = '/api/app', fetcher = fetch, timeoutMs = 20000} = {}) {
    let csrfToken = '';

    function setSession(session) {
        csrfToken = typeof session?.csrfToken === 'string' ? session.csrfToken : '';
    }

    async function request(path, {method = 'GET', body, csrf = false} = {}) {
        const headers = {Accept: 'application/json'};
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        if (csrf) {
            if (!csrfToken) throw new ApiError('auth');
            headers['X-CSRF-Token'] = csrfToken;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        let response;
        try {
            response = await fetcher(base + path, {
                method,
                headers,
                body: body === undefined ? undefined : JSON.stringify(body),
                credentials: 'same-origin',
                cache: 'no-store',
                redirect: 'error',
                referrerPolicy: 'no-referrer',
                signal: controller.signal
            });
        } catch (error) {
            throw new ApiError(error?.name === 'AbortError' || error?.name === 'TimeoutError' ? 'timeout' : 'network');
        } finally {
            clearTimeout(timer);
        }
        const contentType = response.headers?.get?.('content-type') || '';
        let data = null;
        if (contentType.toLowerCase().includes('application/json')) {
            try { data = await response.json(); } catch { throw new ApiError('invalid', {status: response.status}); }
        }
        if (!response.ok) {
            const code = typeof data?.error === 'string' && /^[a-z_]{1,40}$/.test(data.error) ? data.error : '';
            if (response.status === 401) throw new ApiError('auth', {status: 401, data});
            if (response.status === 403 && code === 'csrf_invalid') throw new ApiError('csrf', {status: 403, data});
            if (response.status === 403) throw new ApiError('forbidden', {status: 403, data});
            if (response.status === 404) throw new ApiError('not_found', {status: 404, data});
            if (response.status === 409 && code === 'price_changed') {
                let quote;
                try { quote = normalizeQuoteRaw(data.quote, {}); } catch { quote = undefined; }
                throw new ApiError('price_changed', {status: 409, data, quote});
            }
            if (response.status === 429) {
                if (code === 'proof_locked') throw new ApiError('proof_locked', {status: 429, data});
                throw new ApiError('rate_limited', {status: 429, data});
            }
            if (['out_of_stock', 'insufficient_balance', 'invalid_quantity', 'idempotency_conflict',
                'unavailable', 'invalid_request', 'proof_rejected', 'invalid_proof', 'invalid_receipt',
                'receipt_too_large', 'receipt_type_not_supported', 'payload_too_large', 'expired',
                'invalid_amount', 'invalid_method', 'invalid_idempotency_key', 'proof_locked',
                'wrong_amount', 'wrong_currency', 'too_old', 'not_incoming', 'tx_pending',
                'payment_not_verified', 'payment_reused', 'proof_already_submitted',
                'already_credited', 'topups_disabled', 'top_up_expired'].includes(code)) {
                throw new ApiError(code, {status: response.status, data});
            }
            throw new ApiError(response.status >= 500 || !data ? 'offline' : 'invalid', {status: response.status, data});
        }
        if (data === null) throw new ApiError('offline', {status: response.status});
        return data;
    }

    return {
        setSession,
        async session() {
            const data = await request('/session');
            return normalizeSession(data);
        },
        async products() {
            return normalizeProducts(await request('/products'));
        },
        async balance() {
            return normalizeBalance(await request('/balance'));
        },
        async orders() {
            return normalizeOrderList(await request('/orders'));
        },
        async order(ref) {
            if (typeof ref !== 'string' || !ORDER_REF.test(ref)) throw new ApiError('invalid');
            const data = await request('/orders/' + encodeURIComponent(ref));
            if (!data || data.ok !== true) throw new ApiError('invalid');
            const order = unwrapOrder(data);
            if (order.ref !== ref) throw new ApiError('invalid');
            return order;
        },
        async quote(productId, currency) {
            if (typeof productId !== 'string' || !PRODUCT_ID.test(productId) || !['DZD', 'USDT'].includes(currency)) {
                throw new ApiError('invalid');
            }
            const query = new URLSearchParams({product_id: productId, currency});
            const data = await request('/checkout/quote?' + query.toString());
            if (!data || data.ok !== true) throw new ApiError('invalid');
            return normalizeQuote(data, {productId, currency});
        },
        async createOrder({productId, currency, method, expectedAmount, idempotencyKey}) {
            if (typeof productId !== 'string' || !PRODUCT_ID.test(productId) || !['DZD', 'USDT'].includes(currency) ||
                !METHOD_IDS.includes(method) || validAmount(expectedAmount) === null ||
                typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(idempotencyKey)) {
                throw new ApiError('invalid');
            }
            const data = await request('/checkout/orders', {
                method: 'POST',
                csrf: true,
                body: {
                    product_id: productId,
                    currency,
                    method,
                    expected_amount: String(expectedAmount),
                    idempotency_key: idempotencyKey
                }
            });
            if (!data || data.ok !== true) throw new ApiError('invalid');
            return unwrapOrder(data);
        },
        async submitProof(ref, paymentRef) {
            if (typeof ref !== 'string' || !ORDER_REF.test(ref)) throw new ApiError('invalid');
            const value = typeof paymentRef === 'string' ? paymentRef.trim() : '';
            if (!value || value.length > 128 || /[\u0000-\u001f\u007f]/.test(value)) throw new ApiError('invalid');
            const data = await request('/orders/' + encodeURIComponent(ref) + '/proof', {
                method: 'POST', csrf: true, body: {payment_ref: value}
            });
            if (!data || data.ok !== true) throw new ApiError('invalid');
            return unwrapOrder(data);
        },
        async submitReceipt(ref, {filename, contentType, dataBase64}) {
            if (typeof ref !== 'string' || !ORDER_REF.test(ref)) throw new ApiError('invalid');
            const name = cleanText(filename, 120).replace(/[\\/:*?"<>|]/g, '_');
            if (!name || !['image/png', 'image/jpeg', 'image/webp'].includes(contentType) ||
                typeof dataBase64 !== 'string' || !dataBase64 || dataBase64.length > 3 * 1024 * 1024 ||
                !/^[A-Za-z0-9+/]+={0,2}$/.test(dataBase64)) throw new ApiError('invalid');
            const data = await request('/orders/' + encodeURIComponent(ref) + '/receipt', {
                method: 'POST', csrf: true, body: {filename: name, content_type: contentType, data_base64: dataBase64}
            });
            if (!data || data.ok !== true) throw new ApiError('invalid');
            return unwrapOrder(data);
        },
        async submitCustomerInput(ref, value) {
            if (typeof ref !== 'string' || !ORDER_REF.test(ref)) throw new ApiError('invalid');
            const clean = typeof value === 'string' ? value.trim() : '';
            if (!clean || clean.length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(clean)) throw new ApiError('invalid');
            const data = await request('/orders/' + encodeURIComponent(ref) + '/customer-input', {
                method: 'POST', csrf: true, body: {value: clean}
            });
            if (!data || data.ok !== true) throw new ApiError('invalid');
            return unwrapOrder(data);
        },
        async logout() {
            const data = await request('/auth/logout', {method: 'POST', body: {}, csrf: true});
            if (!data || data.ok !== true) throw new ApiError('invalid');
            setSession(null);
            return true;
        },
        async topUpOptions() {
            return normalizeTopUpOptions(await request('/wallet/top-up/options'));
        },
        async topUps() {
            return normalizeTopUpList(await request('/wallet/top-ups'));
        },
        async createTopUp({amountUsdt, method, idempotencyKey}) {
            if (typeof amountUsdt !== 'string' || !TOPUP_AMOUNT.test(amountUsdt) || amountUsdt.length > 20 ||
                !TOPUP_METHOD_IDS.includes(method) || typeof idempotencyKey !== 'string' ||
                !/^[A-Za-z0-9_-]{8,128}$/.test(idempotencyKey)) {
                throw new ApiError('invalid');
            }
            const data = await request('/wallet/top-ups', {
                method: 'POST',
                csrf: true,
                body: {amount_usdt: amountUsdt, method, idempotency_key: idempotencyKey}
            });
            if (!data || data.ok !== true) throw new ApiError('invalid');
            return normalizeTopUp(data.top_up ?? data);
        },
        async topUp(ref) {
            if (typeof ref !== 'string' || !ORDER_REF.test(ref)) throw new ApiError('invalid');
            const data = await request('/wallet/top-ups/' + encodeURIComponent(ref));
            if (!data || data.ok !== true) throw new ApiError('invalid');
            const topUp = normalizeTopUp(data.top_up ?? data);
            if (topUp.ref !== ref) throw new ApiError('invalid');
            return topUp;
        },
        async submitTopUpProof(ref, paymentRef) {
            if (typeof ref !== 'string' || !ORDER_REF.test(ref)) throw new ApiError('invalid');
            const value = typeof paymentRef === 'string' ? paymentRef.trim() : '';
            if (!value || value.length > 128 || /[\u0000-\u001f\u007f]/.test(value)) throw new ApiError('invalid');
            const data = await request('/wallet/top-ups/' + encodeURIComponent(ref) + '/proof', {
                method: 'POST',
                csrf: true,
                body: {payment_ref: value}
            });
            if (!data || data.ok !== true) throw new ApiError('invalid');
            const topUp = normalizeTopUp(data.top_up ?? data);
            if (topUp.ref !== ref) throw new ApiError('invalid');
            return topUp;
        }
    };
}

export function safeImage(url) {
    return catalogImageUrl(url);
}
