import { createAppApi } from './api.js';
import { translate, normalizeLang, normalizeCurrency, isRtl, LANGS } from './i18n.js';
import { groupFamilies, categoriesOf, priceFor, formatAmount, compareDecimal } from './catalog.js';
import { h, icon, clear, openSheet, showToast } from './ui.js';
import { renderStore, renderProduct } from './views-shop.js';
import { renderCheckout } from './views-checkout.js';
import { renderOrders, renderBalance } from './views-orders.js';
import { renderOrder } from './views-order.js';
import { renderAccount } from './views-account.js';
import { renderTopUpSheet } from './views-topup.js';

const LOGIN_START = '/api/app/auth/telegram/start';
const SUPPORT_URL = 'https://t.me/Redikma2';
const STORAGE_LANG = '3ahub.app.lang';
const STORAGE_CURRENCY = '3ahub.app.currency';
const ACTIVE_ORDER = new Set(['pending_payment', 'awaiting_confirmation', 'paid_pending_delivery']);
const ACTIVE_TOPUP = new Set(['pending_payment', 'awaiting_confirmation']);
const RESUMABLE_TOPUP = new Set(['pending_payment', 'awaiting_confirmation', 'expired']);
const TABS = [
    {id: 'store', icon: 'store', key: 'tabStore', hash: '#/store'},
    {id: 'orders', icon: 'orders', key: 'tabOrders', hash: '#/orders'},
    {id: 'balance', icon: 'balance', key: 'tabBalance', hash: '#/balance'},
    {id: 'account', icon: 'account', key: 'tabAccount', hash: '#/account'}
];

function storageGet(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
}
function storageSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch { /* private mode */ }
}
function detectLang() {
    const list = Array.isArray(navigator.languages) && navigator.languages.length ? navigator.languages : [navigator.language];
    for (const item of list) {
        const code = normalizeLang(item);
        if (code) return code;
    }
    return 'fr';
}
function isStandalone() {
    return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}

const params = new URLSearchParams(location.search);
const initialLang = normalizeLang(params.get('lang')) || normalizeLang(storageGet(STORAGE_LANG)) || detectLang();
const initialCurrency = normalizeCurrency(params.get('currency')) || normalizeCurrency(storageGet(STORAGE_CURRENCY)) || 'DZD';

function freshOrderState(ref = null) {
    return {ref, status: 'idle', data: null, errorCode: '', refreshing: false, fetching: false};
}

function freshTopUpState() {
    return {
        open: false,
        options: {status: 'idle', data: null, error: null, loading: false},
        form: {amount: '', method: null, keys: {}},
        creating: false,
        createError: null,
        current: null,
        proofDraft: '',
        proofSubmitting: false,
        proofError: null,
        refreshing: false,
        // Server-provided summaries for resuming a pending top-up after a
        // reload. Never persisted client-side (no private LocalStorage).
        list: {status: 'idle', items: [], loading: false, error: null}
    };
}

const state = {
    lang: initialLang,
    currency: initialCurrency,
    route: null,
    session: {loaded: false, authenticated: false, user: null, auth: {telegramLogin: false}, error: false, expired: false},
    products: {status: 'idle', list: [], families: [], categories: [], error: null, promise: null},
    filters: {query: '', category: ''},
    selectedOfferId: null,
    checkout: null,
    orders: {status: 'idle', list: [], error: null, loading: false},
    balance: {status: 'idle', data: null, error: null, loading: false},
    order: freshOrderState(null),
    topUp: freshTopUpState(),
    loggingOut: false,
    installPrompt: null,
    installed: isStandalone()
};

const api = createAppApi();
const t = (key, params) => translate(state.lang, key, params);

/* ---------- shell ---------- */
const appRoot = document.getElementById('app');
const screenEl = h('main', {class: 'screen', id: 'screen', tabindex: '-1'});
const actionbarEl = h('div', {class: 'actionbar', id: 'actionbar', hidden: true});
const offlineBanner = h('div', {class: 'offline', role: 'status', hidden: navigator.onLine !== false}, icon('alert'), h('span'));
const tabbarEl = h('nav', {class: 'tabbar', 'aria-label': '3Ahub'});
const tabButtons = new Map();
let langButtons = [];
const sheet = h('dialog', {class: 'sheet', 'aria-modal': 'true'});
document.body.appendChild(sheet);
sheet.addEventListener('click', event => { if (event.target === sheet) sheet.close(); });
const topupDialog = h('dialog', {class: 'sheet topup-sheet', id: 'topup-sheet', 'aria-modal': 'true'});
document.body.appendChild(topupDialog);
topupDialog.addEventListener('click', event => { if (event.target === topupDialog) closeTopUp(); });
topupDialog.addEventListener('cancel', event => { event.preventDefault(); closeTopUp(); });
topupDialog.addEventListener('close', () => {
    if (state.topUp.open) {
        state.topUp.open = false;
        stopTopUpPolling();
    }
});

for (const tab of TABS) {
    const label = h('span');
    const button = h('button', {type: 'button', dataset: {tab: tab.id}}, icon(tab.icon), label);
    button.addEventListener('click', () => go(tab.hash));
    tabButtons.set(tab.id, {button, label, key: tab.key});
    tabbarEl.appendChild(button);
}

function buildShell() {
    const langSwitch = h('div', {class: 'lang-switch', role: 'group', 'aria-label': 'Language'});
    for (const code of LANGS) {
        const button = h('button', {type: 'button', text: code.toUpperCase(), dataset: {lang: code}});
        button.addEventListener('click', () => setLang(code));
        langButtons.push(button);
        langSwitch.appendChild(button);
    }
    const header = h('header', {class: 'app-header'},
        h('div', {class: 'brand', 'aria-label': '3Ahub'}, h('b', {text: '3A'}), h('span', {text: 'hub'})),
        langSwitch
    );
    clear(appRoot);
    appRoot.append(header, offlineBanner, screenEl, actionbarEl, tabbarEl);
}

function applyDocumentLang() {
    document.documentElement.lang = state.lang;
    document.documentElement.dir = isRtl(state.lang) ? 'rtl' : 'ltr';
    for (const button of langButtons) {
        const on = button.dataset.lang === state.lang;
        button.classList.toggle('on', on);
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    for (const {button, label, key} of tabButtons.values()) {
        label.textContent = t(key);
        if (button.classList.contains('on')) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
    }
    const offlineText = offlineBanner.querySelector('span');
    if (offlineText) offlineText.textContent = t('offline');
}

/* ---------- dialog ---------- */
function openLoginSheet(messageKey) {
    const href = state.session.auth?.telegramLogin ? LOGIN_START : null;
    openSheet(sheet, {
        title: t('loginTitle'), text: t('loginText'),
        noticeText: messageKey ? t(messageKey) : '',
        loginHref: href, loginLabel: t('loginButton'),
        unavailableText: t('loginUnavailable'), closeLabel: t('cancel')
    });
}

/* ---------- routing ---------- */
function parseRoute() {
    const raw = String(location.hash || '').replace(/^#\/?/, '');
    const parts = raw.split('/').filter(Boolean);
    let seg;
    try { seg = parts.map(part => decodeURIComponent(part)); } catch { return {name: 'store'}; }
    if (!seg.length || seg[0] === 'store') return {name: 'store'};
    if (seg[0] === 'p' && seg[1]) return {name: 'product', familyId: seg[1].slice(0, 80)};
    if (seg[0] === 'checkout' && seg[1]) return {name: 'checkout', offerId: seg[1].slice(0, 80)};
    if (seg[0] === 'order' && seg[1]) return {name: 'order', ref: seg[1].slice(0, 100)};
    if (seg[0] === 'orders') return {name: 'orders'};
    if (seg[0] === 'balance') return {name: 'balance'};
    if (seg[0] === 'account') return {name: 'account'};
    return {name: 'store'};
}
function routeKey(route) {
    return !!route ? [route.name, route.familyId || '', route.offerId || '', route.ref || ''].join('|') : '';
}
function go(hash) {
    if (location.hash === hash) handleRoute();
    else location.hash = hash;
}

/* ---------- lookups ---------- */
function findFamily(id) {
    return state.products.families.find(family => family.id === id) || null;
}
function findOffer(id) {
    for (const family of state.products.families) {
        const offer = family.offers.find(item => item.id === id);
        if (offer) return offer;
    }
    return null;
}
function familyOfOffer(id) {
    return state.products.families.find(family => family.offers.some(offer => offer.id === id)) || null;
}

/* ---------- language / currency ---------- */
function setLang(code) {
    const next = normalizeLang(code);
    if (!next || next === state.lang) return;
    state.lang = next;
    storageSet(STORAGE_LANG, next);
    applyDocumentLang();
    if (sheet.open) sheet.close();
    renderCurrent({scroll: false});
    if (state.topUp.open) renderTopUp();
}
function setCurrency(code) {
    const next = normalizeCurrency(code);
    if (!next || next === state.currency) return;
    state.currency = next;
    storageSet(STORAGE_CURRENCY, next);
    if (state.route?.name === 'checkout') {
        quoteSeq++;
        state.checkout = null;
    }
    renderCurrent({scroll: false});
}

/* ---------- session ---------- */
let sessionSeq = 0;
let sessionPromise = null;
function refreshSession(force = false) {
    if (!force && state.session.loaded) return Promise.resolve(state.session);
    if (sessionPromise) return sessionPromise;
    const seq = ++sessionSeq;
    sessionPromise = (async () => {
        try {
            const result = await api.session();
            if (seq !== sessionSeq) return state.session;
            api.setSession(result);
            state.session = {
                loaded: true, authenticated: result.authenticated, user: result.user,
                auth: result.auth || {telegramLogin: false}, error: false,
                expired: state.session.expired && !result.authenticated
            };
        } catch {
            if (seq !== sessionSeq) return state.session;
            api.setSession(null);
            state.session = {loaded: true, authenticated: false, user: null, auth: {telegramLogin: false}, error: true, expired: false};
        }
        return state.session;
    })().finally(() => { if (seq === sessionSeq) sessionPromise = null; });
    return sessionPromise;
}
async function ensureSession() {
    if (state.session.loaded) return state.session;
    return refreshSession(true);
}

function clearPrivateCaches(keepCheckout = false) {
    ordersSeq++; balanceSeq++; orderSeq++; topUpSeq++; topUpListSeq++;
    stopPolling();
    stopTopUpPolling();
    state.topUp.open = false;
    if (topupDialog.open) topupDialog.close();
    state.topUp = freshTopUpState();
    state.orders = {status: 'idle', list: [], error: null, loading: false};
    state.balance = {status: 'idle', data: null, error: null, loading: false};
    state.order = freshOrderState(null);
    if (!keepCheckout) { quoteSeq++; state.checkout = null; }
}

async function handleAuthLost() {
    state.session = {loaded: true, authenticated: false, user: null, auth: state.session.auth, error: false, expired: true};
    api.setSession(null);
    const keepCheckout = state.route?.name === 'checkout' && !!state.checkout;
    clearPrivateCaches(keepCheckout);
    if (keepCheckout) {
        state.checkout.submitting = false;
        state.checkout.createError = {code: 'auth'};
    }
    if (state.route?.name === 'order') {
        state.order = {...freshOrderState(state.route.ref), status: 'error', errorCode: 'auth'};
    }
    renderCurrent({scroll: false});
    openLoginSheet('sessionExpired');
}

async function logout() {
    if (state.loggingOut) return;
    state.loggingOut = true;
    renderCurrent({scroll: false});
    try {
        await api.logout();
    } catch (error) {
        if (!['auth', 'csrf'].includes(error.code)) {
            state.loggingOut = false;
            showToast(t('errGeneric'));
            renderCurrent({scroll: false});
            return;
        }
    }
    state.loggingOut = false;
    api.setSession(null);
    state.session = {loaded: true, authenticated: false, user: null, auth: state.session.auth, error: false, expired: false};
    clearPrivateCaches(false);
    renderCurrent({scroll: false});
}

function onSessionReady() {
    const route = state.route || parseRoute();
    if (route.name === 'orders' || route.name === 'balance' || route.name === 'account') {
        if (route.name === 'orders' && state.session.authenticated) loadOrders(false);
        if (route.name === 'balance' && state.session.authenticated) {
            loadBalance(false);
            loadTopUpOptions(true);
        }
        renderCurrent({scroll: false});
    } else if (route.name === 'order') {
        if (state.session.authenticated) {
            loadOrder(route.ref, {initial: true});
        } else {
            state.order = {...freshOrderState(route.ref), status: 'error', errorCode: 'auth'};
            renderCurrent({scroll: false});
        }
    } else {
        renderCurrent({scroll: false});
    }
}

/* ---------- catalogue ---------- */
let productsSeq = 0;
async function loadProducts(force = false) {
    if (state.products.status === 'loading' && !force) return state.products.promise;
    state.products.status = 'loading';
    state.products.error = null;
    if (state.route) renderCurrent({scroll: false});
    const seq = ++productsSeq;
    const promise = api.products().then(list => {
        if (seq !== productsSeq) return;
        state.products.list = list;
        state.products.families = groupFamilies(list);
        state.products.categories = categoriesOf(list);
        state.products.status = 'ready';
    }).catch(error => {
        if (seq !== productsSeq) return;
        state.products.status = state.products.list.length ? 'ready' : 'error';
        state.products.error = error?.code || 'error';
    }).finally(() => {
        if (seq !== productsSeq) return;
        state.products.promise = null;
        if (state.route) renderCurrent({scroll: false});
    });
    state.products.promise = promise;
    return promise;
}

/* ---------- checkout ---------- */
let quoteSeq = 0;
function newIdem() {
    if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function defaultMethodFor(quote) {
    if (!quote || !quote.methods.length) return null;
    return quote.methods.some(method => method.id === 'wallet') ? 'wallet' : quote.methods[0].id;
}
function idemFor(checkout, method, amount, currency) {
    if (!checkout.keys) checkout.keys = {};
    const slot = method + '|' + amount + '|' + currency;
    if (!checkout.keys[slot]) checkout.keys[slot] = newIdem();
    return checkout.keys[slot];
}
function isCurrentCheckout(offerId) {
    return state.route?.name === 'checkout' && state.route.offerId === offerId;
}
function startQuote(offerId, currency, {priceNotice = false} = {}) {
    const token = ++quoteSeq;
    const checkout = {
        offerId, currency, token, status: 'loading', quote: null, error: null, method: null,
        keys: {}, createError: null, submitting: false
    };
    state.checkout = checkout;
    api.quote(offerId, currency).then(quote => {
        if (state.checkout !== checkout || token !== quoteSeq) return;
        checkout.status = 'ready';
        checkout.quote = quote;
        checkout.method = defaultMethodFor(quote);
        if (priceNotice) checkout.createError = {code: 'price_changed', amount: formatQuoteAmount(quote)};
        if (isCurrentCheckout(offerId)) renderCurrent({scroll: false});
    }).catch(error => {
        if (state.checkout !== checkout || token !== quoteSeq) return;
        checkout.status = 'error';
        checkout.error = error?.code || 'error';
        if (isCurrentCheckout(offerId)) renderCurrent({scroll: false});
    });
}
function formatQuoteAmount(quote) {
    return quote ? formatAmount(quote.amount, quote.currency) : '—';
}
function ensureCheckout(offerId) {
    if (state.products.status !== 'ready') return;
    if (!findOffer(offerId)) return;
    const current = state.checkout;
    if (current && current.offerId === offerId && current.currency === state.currency &&
        ['loading', 'ready', 'error'].includes(current.status)) return;
    startQuote(offerId, state.currency);
}
function retryQuote(offerId) {
    if (state.route?.name !== 'checkout' || state.route.offerId !== offerId) return;
    quoteSeq++;
    state.checkout = null;
    renderCurrent({scroll: false});
}

async function buy(offer, family) {
    if (!offer || priceFor(offer, state.currency) === null) return;
    state.selectedOfferId = offer.id;
    const session = await ensureSession();
    if (!session.authenticated) {
        openLoginSheet(session.expired ? 'sessionExpired' : null);
        return;
    }
    quoteSeq++;
    state.checkout = null;
    go('#/checkout/' + encodeURIComponent(offer.id));
}

function selectOffer(offerId) {
    const route = state.route;
    if (!route || route.name !== 'product') return;
    const family = findFamily(route.familyId);
    if (!family || !family.offers.some(offer => offer.id === offerId)) return;
    state.selectedOfferId = offerId;
    renderCurrent({scroll: false});
}

function selectMethod(methodId) {
    const checkout = state.checkout;
    if (!checkout || checkout.status !== 'ready' || !checkout.quote || checkout.submitting) return;
    if (checkout.method === methodId) return;
    if (!checkout.quote.methods.some(method => method.id === methodId)) return;
    checkout.method = methodId;
    checkout.createError = null;
    renderCurrent({scroll: false});
}

async function submitOrder() {
    const checkout = state.checkout;
    if (!checkout || checkout.status !== 'ready' || !checkout.quote || checkout.submitting) return;
    const quote = checkout.quote;
    const method = checkout.method && quote.methods.some(item => item.id === checkout.method)
        ? checkout.method : defaultMethodFor(quote);
    if (!method) return;
    const session = await ensureSession();
    if (!session.authenticated) {
        if (state.checkout === checkout) renderCurrent({scroll: false});
        openLoginSheet(session.expired ? 'sessionExpired' : null);
        return;
    }
    if (state.checkout !== checkout) return;
    checkout.submitting = true;
    checkout.createError = null;
    renderCurrent({scroll: false});
    const key = idemFor(checkout, method, quote.amount, quote.currency);
    try {
        const order = await api.createOrder({
            productId: checkout.offerId, currency: checkout.currency, method,
            expectedAmount: quote.amount, idempotencyKey: key
        });
        if (state.checkout !== checkout) return;
        state.checkout = null;
        quoteSeq++;
        state.selectedOfferId = checkout.offerId;
        state.order = {ref: order.ref, status: 'ready', data: order, errorCode: '', refreshing: false, fetching: false};
        go('#/order/' + encodeURIComponent(order.ref));
        if (state.route?.name === 'order' && state.route.ref === order.ref) {
            renderCurrent({scroll: false});
            schedulePolling(order.ref);
        }
    } catch (error) {
        if (state.checkout !== checkout) return;
        checkout.submitting = false;
        if (error.code === 'auth' || error.code === 'csrf') { await handleAuthLost(); return; }
        if (error.code === 'price_changed') {
            checkout.keys = {};
            if (error.quote) {
                checkout.quote = error.quote;
                checkout.method = error.quote.methods.some(item => item.id === method) ? method : defaultMethodFor(error.quote);
                checkout.createError = {code: 'price_changed', amount: formatQuoteAmount(error.quote)};
                renderCurrent({scroll: false});
            } else {
                startQuote(checkout.offerId, checkout.currency, {priceNotice: true});
                renderCurrent({scroll: false});
            }
            return;
        }
        checkout.createError = {code: error?.code || 'error'};
        if (error?.code === 'unavailable') startQuote(checkout.offerId, checkout.currency, {priceNotice: false});
        else renderCurrent({scroll: false});
    }
}

/* ---------- orders ---------- */
let ordersSeq = 0;
let balanceSeq = 0;
let orderSeq = 0;
let pollTimer = 0;

function stopPolling() {
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = 0;
}
function pollIntervalMs() {
    const raw = Number(window.__PWA_POLL_MS__);
    return Number.isFinite(raw) && raw >= 200 && raw <= 60000 ? raw : 5000;
}
function schedulePolling(ref) {
    stopPolling();
    if (state.route?.name !== 'order' || state.route.ref !== ref) return;
    const record = state.order;
    if (!record || record.ref !== ref || !record.data) return;
    if (!ACTIVE_ORDER.has(record.data.status) || !state.session.authenticated) return;
    pollTimer = setTimeout(() => {
        pollTimer = 0;
        if (state.route?.name === 'order' && state.route.ref === ref && state.session.authenticated) {
            loadOrder(ref, {silent: true});
        }
    }, pollIntervalMs());
}

async function loadOrders(showLoading = true) {
    if (!state.session.authenticated) return;
    if (state.orders.loading) return;
    state.orders.loading = true;
    if (!state.orders.list.length) state.orders.status = 'loading';
    if (showLoading && state.route?.name === 'orders') renderCurrent({scroll: false});
    const seq = ++ordersSeq;
    try {
        const list = await api.orders();
        if (seq !== ordersSeq) return;
        state.orders.list = list;
        state.orders.status = 'ready';
        state.orders.error = null;
    } catch (error) {
        if (seq !== ordersSeq) return;
        if (error.code === 'auth' || error.code === 'csrf') { state.orders.loading = false; await handleAuthLost(); return; }
        state.orders.status = 'error';
        state.orders.error = error?.code || 'error';
    } finally {
        if (seq === ordersSeq) {
            state.orders.loading = false;
            if (state.route?.name === 'orders') renderCurrent({scroll: false});
        }
    }
}

async function loadBalance(showLoading = true) {
    if (!state.session.authenticated) return;
    if (state.balance.loading) return;
    state.balance.loading = true;
    if (!state.balance.data) state.balance.status = 'loading';
    if (showLoading && state.route?.name === 'balance') renderCurrent({scroll: false});
    const seq = ++balanceSeq;
    try {
        const data = await api.balance();
        if (seq !== balanceSeq) return;
        state.balance.data = data;
        state.balance.status = 'ready';
        state.balance.error = null;
    } catch (error) {
        if (seq !== balanceSeq) return;
        if (error.code === 'auth' || error.code === 'csrf') { state.balance.loading = false; await handleAuthLost(); return; }
        state.balance.status = 'error';
        state.balance.error = error?.code || 'error';
    } finally {
        if (seq === balanceSeq) {
            state.balance.loading = false;
            if (state.route?.name === 'balance') renderCurrent({scroll: false});
        }
    }
}

async function loadOrder(ref, {initial = false, silent = false} = {}) {
    if (!state.session.authenticated) return;
    if (state.order.ref !== ref) state.order = freshOrderState(ref);
    const record = state.order;
    if (record.fetching) return;
    if (initial && !record.data) {
        record.status = 'loading';
        record.errorCode = '';
        if (state.route?.name === 'order') renderCurrent({scroll: false});
    }
    if (state.order !== record) return;
    record.fetching = true;
    record.refreshing = true;
    const seq = ++orderSeq;
    try {
        const order = await api.order(ref);
        if (seq !== orderSeq || state.order !== record) return;
        const changed = JSON.stringify(order) !== JSON.stringify(record.data);
        record.data = order;
        record.status = 'ready';
        record.errorCode = '';
        if (changed || initial) {
            if (state.route?.name === 'order' && state.route.ref === ref) renderCurrent({scroll: false});
        }
    } catch (error) {
        if (seq !== orderSeq || state.order !== record) return;
        if (error.code === 'auth' || error.code === 'csrf') {
            record.fetching = false; record.refreshing = false;
            await handleAuthLost();
            return;
        }
        if (!record.data) {
            record.status = 'error';
            record.errorCode = error?.code || 'error';
            if (state.route?.name === 'order' && state.route.ref === ref) renderCurrent({scroll: false});
        } else if (!silent) {
            showToast(t('errGeneric'));
        }
    } finally {
        if (seq === orderSeq && state.order === record) {
            record.fetching = false;
            record.refreshing = false;
            schedulePolling(ref);
        }
    }
}

function refreshOrder() {
    const route = state.route;
    if (!route || route.name !== 'order') return;
    if (!state.session.authenticated) { openLoginSheet('loginRequired'); return; }
    loadOrder(route.ref, {initial: !state.order.data});
}

function applyOrderUpdate(ref, order) {
    if (state.order.ref !== ref) return;
    state.order.data = order;
    state.order.status = 'ready';
    state.order.errorCode = '';
    if (state.route?.name === 'order' && state.route.ref === ref) {
        renderCurrent({scroll: false});
        schedulePolling(ref);
    }
}

function orderErrorMessage(error, kind) {
    if (error?.code === 'offline' || error?.code === 'timeout' || error?.code === 'network' || error?.code === 'rate_limited') {
        return t('errGeneric');
    }
    if (kind === 'receipt') {
        return t(['invalid', 'invalid_receipt', 'receipt_too_large', 'receipt_type_not_supported', 'payload_too_large'].includes(error?.code)
            ? 'receiptInvalid' : 'submitError');
    }
    if (kind === 'proof') {
        return t(['invalid', 'invalid_proof', 'proof_invalid', 'invalid_request'].includes(error?.code) ? 'proofRequired' : 'submitError');
    }
    return t(['invalid', 'invalid_request'].includes(error?.code) ? 'proofRequired' : 'submitError');
}

async function maybeAuthLost(error) {
    if (error?.code === 'auth' || error?.code === 'csrf') {
        await handleAuthLost();
        return true;
    }
    return false;
}

async function submitProof(ref, paymentRef) {
    try {
        const order = await api.submitProof(ref, paymentRef);
        applyOrderUpdate(ref, order);
        return order;
    } catch (error) {
        if (await maybeAuthLost(error)) throw new Error(t('sessionExpired'));
        throw new Error(orderErrorMessage(error, 'proof'));
    }
}
async function submitReceipt(ref, payload) {
    try {
        const order = await api.submitReceipt(ref, payload);
        applyOrderUpdate(ref, order);
        return order;
    } catch (error) {
        if (await maybeAuthLost(error)) throw new Error(t('sessionExpired'));
        throw new Error(orderErrorMessage(error, 'receipt'));
    }
}
async function submitCustomerInput(ref, value) {
    try {
        const order = await api.submitCustomerInput(ref, value);
        applyOrderUpdate(ref, order);
        return order;
    } catch (error) {
        if (await maybeAuthLost(error)) throw new Error(t('sessionExpired'));
        throw new Error(orderErrorMessage(error, 'customer'));
    }
}

/* ---------- wallet top-up ---------- */
let topUpSeq = 0;
let topUpListSeq = 0;
let topUpPollTimer = 0;

function stopTopUpPolling() {
    if (topUpPollTimer) clearTimeout(topUpPollTimer);
    topUpPollTimer = 0;
}
function topUpActive(record) {
    return !!(record && record.data && ACTIVE_TOPUP.has(record.data.status));
}
function scheduleTopUpPolling() {
    stopTopUpPolling();
    const topUp = state.topUp;
    if (!topUp.open || !topUpActive(topUp.current) || !state.session.authenticated) return;
    topUpPollTimer = setTimeout(() => {
        topUpPollTimer = 0;
        if (state.topUp.open && topUpActive(state.topUp.current) && state.session.authenticated) refreshTopUp();
    }, pollIntervalMs());
}
function syncBalanceFromTopUp(data) {
    if (!data || data.status !== 'credited' || data.balanceUsdt === null) return;
    state.balance = {
        status: 'ready',
        data: {balanceUsdt: data.balanceUsdt, currency: 'USDT'},
        error: null,
        loading: state.balance.loading
    };
    if (state.route?.name === 'balance') renderCurrent({scroll: false});
}
// topUpAvailable: the options endpoint answered 200, so the top-up/recovery UI
// exists (list/status reads allowed). topUpReady: new top-ups may be created
// right now (mutation not disabled and at least one available method). When
// new mutations are disabled, existing pending/paid records stay recoverable.
function topUpAvailable() {
    return state.topUp.options.status === 'ready' && !!state.topUp.options.data;
}
function topUpReady() {
    const options = state.topUp.options.data;
    return topUpAvailable() && options.newTopUpsEnabled !== false && options.methods.some(method => method.available);
}
function topUpResumableCount() {
    return state.topUp.list.items.filter(item => RESUMABLE_TOPUP.has(item.status)).length;
}
function topUpListFailed() {
    return state.topUp.list.status === 'error';
}
function renderTopUp() {
    renderTopUpSheet(ctx, topupDialog);
}
function topUpSummary(data) {
    if (!data || typeof data.ref !== 'string') return null;
    return {...data, instructions: null, balanceUsdt: null};
}
function upsertTopUpSummary(data) {
    const summary = topUpSummary(data);
    if (!summary) return;
    const items = state.topUp.list.items;
    const index = items.findIndex(item => item.ref === summary.ref);
    if (index >= 0) items[index] = summary;
    else items.unshift(summary);
}
async function loadTopUpList(force = false) {
    if (!state.session.authenticated || !topUpAvailable()) return;
    const topUp = state.topUp;
    const list = topUp.list;
    if (list.loading) return;
    if (!force && list.status === 'ready') return;
    const snapshot = () => JSON.stringify({status: list.status, error: list.error, items: list.items});
    const before = snapshot();
    list.loading = true;
    list.error = null;
    if (topUp.open && !topUp.current) renderTopUp();
    const seq = ++topUpListSeq;
    try {
        const items = await api.topUps();
        if (state.topUp !== topUp || seq !== topUpListSeq || !state.session.authenticated) return;
        list.items = items;
        list.status = 'ready';
    } catch (error) {
        if (state.topUp !== topUp || seq !== topUpListSeq) return;
        if (error?.code === 'auth' || error?.code === 'csrf') {
            list.loading = false;
            await handleAuthLost();
            return;
        }
        if (error?.code === 'not_found') {
            // The kill switch was turned OFF: fail closed, hide everything.
            topUpListSeq++;
            topUp.options = {status: 'off', data: null, error: null, loading: false};
            topUp.list = {status: 'idle', items: [], loading: false, error: null};
            closeTopUp({keepCurrent: false});
            if (state.route?.name === 'balance') renderCurrent({scroll: false});
            return;
        }
        list.status = 'error';
        list.error = error?.code || 'error';
    } finally {
        if (state.topUp === topUp && seq === topUpListSeq) {
            list.loading = false;
            const changed = before !== snapshot();
            // Always refresh an open new-top-up view: loading/error/status
            // changes must be visible even when the item array is unchanged.
            if (topUp.open && !topUp.current) renderTopUp();
            else if (changed && state.route?.name === 'balance') renderCurrent({scroll: false});
        }
    }
}
async function loadTopUpOptions(force = false) {
    if (!state.session.authenticated) return;
    const topUp = state.topUp;
    const options = topUp.options;
    if (options.loading) return;
    if (!force && (options.status === 'ready' || options.status === 'off')) return;
    options.loading = true;
    options.error = null;
    try {
        const data = await api.topUpOptions();
        if (state.topUp !== topUp || !state.session.authenticated) return;
        topUp.options = {status: 'ready', data, error: null, loading: false};
        if (!data.methods.some(method => method.id === topUp.form.method && method.available)) {
            topUp.form.method = data.methods.find(method => method.available)?.id || null;
        }
        if (topUpAvailable()) loadTopUpList(false);
    } catch (error) {
        if (state.topUp !== topUp) return;
        if (error?.code === 'auth' || error?.code === 'csrf') {
            options.loading = false;
            await handleAuthLost();
            return;
        }
        // Fail closed: 404 (kill switch off), network or server errors hide the
        // entry point until a later successful options answer.
        topUpListSeq++;
        topUp.options = {status: 'off', data: null, error: error?.code || 'error', loading: false};
        topUp.list = {status: 'idle', items: [], loading: false, error: null};
        if (topUp.open) closeTopUp({keepCurrent: false});
    }
    if (state.route?.name === 'balance') renderCurrent({scroll: false});
}
function openTopUp() {
    if (!state.session.authenticated) { openLoginSheet('loginRequired'); return; }
    if (!topUpAvailable()) return;
    const topUp = state.topUp;
    const options = topUp.options.data;
    if (topUpReady() && (!topUp.form.method || !options.methods.some(method => method.id === topUp.form.method && method.available))) {
        topUp.form.method = options.methods.find(method => method.available)?.id || null;
    }
    topUp.open = true;
    topUp.createError = null;
    if (!topupDialog.open) topupDialog.showModal();
    renderTopUp();
    scheduleTopUpPolling();
    loadTopUpList(true);
}
function closeTopUp({keepCurrent = true} = {}) {
    const topUp = state.topUp;
    topUp.open = false;
    stopTopUpPolling();
    if (!keepCurrent) {
        topUp.current = null;
        topUpSeq++;
    }
    if (topupDialog.open) topupDialog.close();
}
function newTopUp() {
    const topUp = state.topUp;
    if (!topUpReady()) return;
    const options = topUp.options.data;
    topUpSeq++;
    stopTopUpPolling();
    topUp.current = null;
    topUp.form = {amount: '', method: options.methods.find(method => method.available)?.id || null, keys: {}};
    topUp.createError = null;
    topUp.creating = false;
    topUp.proofDraft = '';
    topUp.proofSubmitting = false;
    topUp.proofError = null;
    topUp.refreshing = false;
    renderTopUp();
    loadTopUpList(true);
}
function pickTopUpPreset(amount) {
    const topUp = state.topUp;
    if (topUp.creating) return;
    const options = topUp.options.data;
    if (!options || typeof amount !== 'string' || !options.presets.includes(amount)) return;
    topUp.form.amount = amount;
    topUp.createError = null;
    renderTopUp();
}
function setTopUpAmount(value) {
    const topUp = state.topUp;
    if (topUp.creating) return;
    topUp.form.amount = String(value ?? '');
    topUp.createError = null;
}
function pickTopUpMethod(id) {
    const topUp = state.topUp;
    if (topUp.creating) return;
    const options = topUp.options.data;
    if (!options || !options.methods.some(method => method.id === id && method.available)) return;
    if (topUp.form.method === id) return;
    topUp.form.method = id;
    topUp.createError = null;
    renderTopUp();
}
function canonicalTopUpAmount(raw, options) {
    const value = String(raw ?? '').trim();
    if (!/^\d+(\.\d{1,2})?$/.test(value) || value.length > 20) return null;
    const [whole, fraction = ''] = value.split('.');
    const normalized = `${whole.replace(/^0+(?=\d)/, '')}.${(fraction + '00').slice(0, 2)}`;
    if (compareDecimal(normalized, '0') <= 0) return null;
    if (compareDecimal(normalized, options.minAmount) < 0 || compareDecimal(normalized, options.maxAmount) > 0) return null;
    return normalized;
}
function topUpIdemKey(topUp, method, amount) {
    if (!topUp.form.keys) topUp.form.keys = {};
    const slot = method + '|' + amount;
    if (!topUp.form.keys[slot]) topUp.form.keys[slot] = newIdem();
    return topUp.form.keys[slot];
}
async function submitTopUp() {
    const topUp = state.topUp;
    if (topUp.creating) return;
    if (!state.session.authenticated) {
        closeTopUp({keepCurrent: true});
        openLoginSheet('sessionExpired');
        return;
    }
    const options = topUp.options.data;
    if (!options || topUp.options.status !== 'ready') return;
    const method = options.methods.some(item => item.id === topUp.form.method && item.available)
        ? topUp.form.method : options.methods.find(item => item.available)?.id;
    const amount = canonicalTopUpAmount(topUp.form.amount, options);
    if (!amount || !method) {
        topUp.createError = {code: 'invalid_amount'};
        renderTopUp();
        return;
    }
    topUp.createError = null;
    topUp.creating = true;
    topUp.form.method = method;
    topUp.form.amount = amount;
    renderTopUp();
    const key = topUpIdemKey(topUp, method, amount);
    try {
        const created = await api.createTopUp({amountUsdt: amount, method, idempotencyKey: key});
        if (state.topUp !== topUp) return;
        topUp.creating = false;
        topUp.form = {amount: '', method, keys: {}};
        topUp.current = {ref: created.ref, status: 'ready', data: created, errorCode: '', refreshing: false, fetching: false};
        topUp.proofDraft = '';
        topUp.proofSubmitting = false;
        topUp.proofError = null;
        topUp.refreshing = false;
        upsertTopUpSummary(created);
        if (created.status === 'credited') syncBalanceFromTopUp(created);
        renderTopUp();
        scheduleTopUpPolling();
    } catch (error) {
        if (state.topUp !== topUp) return;
        topUp.creating = false;
        if (error?.code === 'auth' || error?.code === 'csrf') { await handleAuthLost(); return; }
        if (error?.code === 'not_found') {
            topUp.options = {status: 'off', data: null, error: null, loading: false};
            closeTopUp({keepCurrent: false});
            renderCurrent({scroll: false});
            return;
        }
        if (error?.code === 'topups_disabled') {
            if (topUp.options.data) topUp.options.data.newTopUpsEnabled = false;
            renderTopUp();
            await loadTopUpList(true);
            return;
        }
        if (error?.code === 'invalid_method' || error?.code === 'unavailable') {
            delete topUp.form.keys[method + '|' + amount];
            topUp.createError = {code: error.code};
            renderTopUp();
            loadTopUpOptions(true).then(() => { if (state.topUp.open) renderTopUp(); });
            return;
        }
        if (error?.code === 'invalid_amount') delete topUp.form.keys[method + '|' + amount];
        if (error?.code === 'idempotency_conflict') topUp.form.keys = {};
        topUp.createError = {code: error?.code || 'error'};
        renderTopUp();
    }
}
function resumeTopUp(ref) {
    const topUp = state.topUp;
    if (!state.session.authenticated) { openLoginSheet('loginRequired'); return; }
    if (!topUpAvailable() || typeof ref !== 'string' || !/^[A-Za-z0-9._-]{1,100}$/.test(ref)) return;
    topUpSeq++;
    stopTopUpPolling();
    topUp.open = true;
    topUp.createError = null;
    topUp.proofDraft = '';
    topUp.proofSubmitting = false;
    topUp.proofError = null;
    topUp.refreshing = false;
    // The summary row carries no destination: the exact ref is reloaded
    // through the authenticated status endpoint before anything is shown.
    topUp.current = {ref, status: 'loading', data: null, errorCode: '', refreshing: false, fetching: false};
    if (!topupDialog.open) topupDialog.showModal();
    renderTopUp();
    refreshTopUp();
}
async function refreshTopUp() {
    const topUp = state.topUp;
    const record = topUp.current;
    if (!record || record.fetching || !state.session.authenticated) return;
    record.fetching = true;
    topUp.refreshing = true;
    const seq = ++topUpSeq;
    try {
        const data = await api.topUp(record.ref);
        if (state.topUp !== topUp || topUp.current !== record || seq !== topUpSeq) return;
        record.data = data;
        record.status = 'ready';
        record.errorCode = '';
        upsertTopUpSummary(data);
        if (data.status === 'credited') {
            stopTopUpPolling();
            syncBalanceFromTopUp(data);
        } else if (!ACTIVE_TOPUP.has(data.status)) {
            stopTopUpPolling();
        }
    } catch (error) {
        if (state.topUp !== topUp || topUp.current !== record || seq !== topUpSeq) return;
        if (error?.code === 'auth' || error?.code === 'csrf') {
            record.fetching = false;
            topUp.refreshing = false;
            await handleAuthLost();
            return;
        }
        if (error?.code === 'not_found') {
            stopTopUpPolling();
            topUp.list.items = topUp.list.items.filter(item => item.ref !== record.ref);
            record.data = null;
            record.status = 'error';
            record.errorCode = 'not_found';
        } else if (!record.data) {
            stopTopUpPolling();
            record.status = 'error';
            record.errorCode = error?.code || 'error';
        }
    } finally {
        if (state.topUp === topUp && topUp.current === record && seq === topUpSeq) {
            record.fetching = false;
            topUp.refreshing = false;
            if (topUp.open) renderTopUp();
            scheduleTopUpPolling();
        }
    }
}
function setTopUpProofDraft(value) {
    const topUp = state.topUp;
    if (topUp.proofSubmitting) return;
    topUp.proofDraft = String(value ?? '');
}
async function submitTopUpProof(rawValue) {
    const topUp = state.topUp;
    const record = topUp.current;
    if (!record || !record.data || topUp.proofSubmitting || record.data.status !== 'pending_payment') return;
    const value = typeof rawValue === 'string' ? rawValue.trim() : '';
    if (!value || value.length > 128 || /[\u0000-\u001f\u007f]/.test(value)) {
        topUp.proofDraft = typeof rawValue === 'string' ? rawValue : '';
        topUp.proofError = 'invalid_proof';
        renderTopUp();
        return;
    }
    if (!state.session.authenticated) { await handleAuthLost(); return; }
    topUp.proofSubmitting = true;
    topUp.proofError = null;
    topUp.proofDraft = value;
    renderTopUp();
    const seq = ++topUpSeq;
    try {
        const updated = await api.submitTopUpProof(record.ref, value);
        if (state.topUp !== topUp || topUp.current !== record || seq !== topUpSeq) return;
        topUp.proofSubmitting = false;
        topUp.proofDraft = '';
        record.data = updated;
        record.status = 'ready';
        record.errorCode = '';
        upsertTopUpSummary(updated);
        if (updated.status === 'credited') {
            stopTopUpPolling();
            syncBalanceFromTopUp(updated);
        } else if (ACTIVE_TOPUP.has(updated.status)) {
            scheduleTopUpPolling();
        } else {
            stopTopUpPolling();
        }
        renderTopUp();
    } catch (error) {
        if (state.topUp !== topUp || topUp.current !== record) return;
        topUp.proofSubmitting = false;
        if (error?.code === 'auth' || error?.code === 'csrf') { await handleAuthLost(); return; }
        topUp.proofError = error?.code || 'error';
        renderTopUp();
        if (['already_credited', 'proof_already_submitted', 'top_up_expired', 'proof_locked', 'payment_reused', 'invalid_state'].includes(topUp.proofError)) {
            refreshTopUp();
        }
    }
}

/* ---------- install ---------- */
function isIos() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
async function promptInstall() {
    const event = state.installPrompt;
    if (!event) return;
    state.installPrompt = null;
    try {
        event.prompt();
        await event.userChoice;
    } catch { /* dismissed */ }
    if (state.route?.name === 'account') renderCurrent({scroll: false});
}

/* ---------- render ---------- */
const ctx = {
    state, t: (key, params) => translate(state.lang, key, params), route: null,
    loginUrl: LOGIN_START, supportUrl: SUPPORT_URL,
    go, rerender: () => renderCurrent({scroll: false}),
    findFamily, findOffer, familyOfOffer,
    loadProducts, loadOrders, loadBalance, loadOrder, refreshOrder,
    ensureSession, openLoginSheet,
    buy, selectOffer, selectMethod, submitOrder, retryQuote,
    setLang, setCurrency,
    tryOtherCurrency: other => setCurrency(other),
    submitProof, submitReceipt, submitCustomerInput,
    openTopUp, closeTopUp, newTopUp, pickTopUpPreset, setTopUpAmount, pickTopUpMethod,
    submitTopUp, refreshTopUp, resumeTopUp, setTopUpProofDraft, submitTopUpProof, topUpReady,
    topUpAvailable, topUpResumableCount, topUpListFailed,
    loadTopUpOptions, loadTopUpList,
    logout, promptInstall, isIos
};

function renderCurrent({scroll = false} = {}) {
    const route = state.route || parseRoute();
    state.route = route;
    ctx.route = route;
    const previousTop = screenEl.scrollTop;
    clear(screenEl);
    clear(actionbarEl);
    actionbarEl.hidden = true;

    if (route.name === 'checkout' && state.products.status === 'ready') ensureCheckout(route.offerId);

    switch (route.name) {
        case 'product': renderProduct(ctx, screenEl, actionbarEl); break;
        case 'checkout': renderCheckout(ctx, screenEl, actionbarEl); break;
        case 'orders': renderOrders(ctx, screenEl, actionbarEl); break;
        case 'balance': renderBalance(ctx, screenEl, actionbarEl); break;
        case 'order': renderOrder(ctx, screenEl, actionbarEl); break;
        case 'account': renderAccount(ctx, screenEl, actionbarEl); break;
        default: renderStore(ctx, screenEl, actionbarEl);
    }

    const activeTab = route.name === 'store' || route.name === 'product' ? 'store'
        : route.name === 'orders' ? 'orders'
        : route.name === 'balance' ? 'balance'
        : route.name === 'account' ? 'account' : null;
    const showTabs = !!activeTab && ['store', 'orders', 'balance', 'account'].includes(route.name);
    tabbarEl.hidden = !showTabs;
    for (const [id, entry] of tabButtons) {
        const on = id === activeTab;
        entry.button.classList.toggle('on', on);
        if (on) entry.button.setAttribute('aria-current', 'page');
        else entry.button.removeAttribute('aria-current');
    }
    screenEl.scrollTop = scroll ? 0 : previousTop;
}

function startRouteData(route) {
    if (route.name === 'orders') {
        if (state.session.loaded && state.session.authenticated) loadOrders(false);
    } else if (route.name === 'balance') {
        if (state.session.loaded && state.session.authenticated) {
            loadBalance(false);
            loadTopUpOptions(true);
        }
    } else if (route.name === 'order') {
        if (!state.session.loaded) return;
        if (!state.session.authenticated) {
            state.order = {...freshOrderState(route.ref), status: 'error', errorCode: 'auth'};
        } else {
            loadOrder(route.ref, {initial: true});
        }
    }
}

function handleRoute() {
    const next = parseRoute();
    const prev = state.route;
    const changed = !prev || routeKey(prev) !== routeKey(next);
    if (changed) {
        stopPolling();
        if (state.topUp.open) closeTopUp({keepCurrent: true});
        if (prev && prev.name === 'checkout' && next.name !== 'checkout') {
            quoteSeq++;
            state.checkout = null;
        }
        if (next.name === 'order') {
            if (state.order.ref !== next.ref) state.order = freshOrderState(next.ref);
        } else if (prev && prev.name === 'order') {
            state.order = freshOrderState(null);
        }
    }
    state.route = next;
    if (changed) startRouteData(next);
    renderCurrent({scroll: true});
    if (next.name === 'order' && state.order.data && ACTIVE_ORDER.has(state.order.data.status)) schedulePolling(next.ref);
}

/* ---------- boot ---------- */
function updateOnline() {
    offlineBanner.hidden = navigator.onLine !== false;
}

function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
    if (!secure || !location.pathname.startsWith('/app/')) return;
    navigator.serviceWorker.register('/app/sw.js', {scope: '/app/'}).catch(() => {});
}

function boot() {
    buildShell();
    applyDocumentLang();
    window.addEventListener('hashchange', handleRoute);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        if (state.route?.name === 'order' && state.session.authenticated && state.order.ref) {
            loadOrder(state.order.ref, {silent: true});
        }
        if (state.topUp.open && state.session.authenticated && topUpActive(state.topUp.current)) refreshTopUp();
    });
    window.addEventListener('beforeinstallprompt', event => {
        event.preventDefault();
        state.installPrompt = event;
        if (state.route?.name === 'account') renderCurrent({scroll: false});
    });
    window.addEventListener('appinstalled', () => {
        state.installPrompt = null;
        state.installed = true;
        if (state.route?.name === 'account') renderCurrent({scroll: false});
    });
    registerServiceWorker();
    handleRoute();
    loadProducts();
    refreshSession(true).then(() => onSessionReady());
}

boot();
