import { translate, categoryLabel, canonicalCategory, CATEGORY_ORDER } from './i18n.js';

export const METHOD_IDS = ['wallet', 'binance_pay', 'usdt_trc20', 'usdt_bep20', 'usdt_plasma', 'baridimob'];
export const MAX_PROOF_LENGTH = 128;
export const MAX_RECEIPT_BYTES = 2 * 1024 * 1024;
export const RECEIPT_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export function priceFor(offer, currency) {
    if (offer?.in_stock !== true) return null;
    if (currency === 'DZD' && Number.isSafeInteger(offer.price_dzd) && offer.price_dzd > 0) {
        return String(offer.price_dzd);
    }
    if (currency === 'USDT' && typeof offer.price_usdt === 'string' &&
        /^\d+(\.\d+)?$/.test(offer.price_usdt) && /[1-9]/.test(offer.price_usdt)) {
        return offer.price_usdt;
    }
    return null;
}

export function normalizeDecimal(value) {
    return String(value).replace(/^(0+)(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

export function compareDecimal(a, b) {
    const scale = value => {
        const [whole, fraction = ''] = normalizeDecimal(value).split('.');
        return {whole, fraction};
    };
    const left = scale(a);
    const right = scale(b);
    const length = Math.max(left.fraction.length, right.fraction.length);
    const leftValue = BigInt(left.whole + left.fraction.padEnd(length, '0'));
    const rightValue = BigInt(right.whole + right.fraction.padEnd(length, '0'));
    return leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0;
}

function groupWhole(whole) {
    const clean = String(whole).replace(/^0+(?=\d)/, '');
    return clean.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function isValidAmount(value) {
    return (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) &&
        /^\d+(\.\d{1,8})?$/.test(String(value)) && String(value).length <= 24;
}

export function formatAmount(value, currency) {
    if (!isValidAmount(value)) return '—';
    const raw = String(value);
    const [whole, fraction = ''] = raw.split('.');
    if (currency === 'DZD') return groupWhole(whole) + ' DZD';
    if (currency === 'USDT') {
        const padded = (fraction + '00').slice(0, Math.max(2, fraction.length));
        const trimmed = padded.replace(/(\d{2}\d*?)0+$/, '$1');
        return groupWhole(whole) + '.' + trimmed + ' USDT';
    }
    return raw + ' ' + String(currency || '');
}

export function catalogImageUrl(value) {
    if (typeof value !== 'string' || value.length > 2048 ||
        !/^https:\/\//i.test(value) || /[\\\s\p{Cc}]/u.test(value)) {
        return null;
    }
    try {
        const url = new URL(value);
        const host = url.hostname.toLowerCase().replace(/\.$/, '');
        const labels = host.split('.');
        const authority = value.slice(8).split(/[/?#]/, 1)[0];
        if (!/^[a-z0-9.-]+(?::[0-9]+)?$/i.test(authority) || url.username || url.password ||
            host.length > 253 || labels.length < 2 ||
            !labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
            !/[a-z]/.test(labels.at(-1)) ||
            /\.(localhost|local|internal|home|lan|corp|test|invalid|example|onion)$/.test(host)) {
            return null;
        }
        return url.href;
    } catch {
        return null;
    }
}

function safeCopy(value, max) {
    if (typeof value !== 'string') return '';
    const clean = value.replace(/\r\n?/g, '\n').trim();
    if (!clean || [...clean].length > max || /[<>*`]|https?:\/\/|www\./i.test(clean)) return '';
    return clean;
}

export function catalogDescription(offer, language = 'fr') {
    const lang = ['ar', 'fr', 'en'].includes(language) ? language : 'fr';
    const localized = safeCopy(offer?.website_description?.[lang], 220);
    if (localized) return localized;
    return safeCopy(offer?.description, 220);
}

export function catalogDetails(offer, language = 'fr') {
    const lang = ['ar', 'fr', 'en'].includes(language) ? language : 'fr';
    const details = offer?.website_details?.[lang];
    if (typeof details !== 'string') return '';
    const clean = details.replace(/\r\n?/g, '\n').trim();
    return [...clean].length <= 2000 && !/[<>*`]|https?:\/\/|www\./i.test(clean) ? clean : '';
}

const explicitDelivery = /^(?:(?:delivery(?:\s+(?:method|type))?|livraison|mode de livraison|(?:طريقة |نوع )?التسليم)\s*[:：]\s*\S|(?:instant|manual|automatic) delivery[.!]?$|livraison (?:instantanée|manuelle|automatique)[.!]?$|تسليم (?:فوري|يدوي|تلقائي)[.!]?$)/iu;

export function catalogDelivery(offer, language = 'fr') {
    const lang = ['ar', 'fr', 'en'].includes(language) ? language : 'fr';
    for (const text of [catalogDetails(offer, lang), offer?.website_description?.[lang]]) {
        if (typeof text !== 'string') continue;
        const line = text.split(/\r?\n/).map(part => part.trim()).find(part =>
            part.length <= 120 && explicitDelivery.test(part) && !/[<>*`]|https?:\/\/|www\./i.test(part));
        if (line) return line;
    }
    return '';
}

export function warrantyLabel(days, lang) {
    if (!Number.isSafeInteger(days) || days < 0) return translate(lang, 'warrantyUnknown');
    if (days === 0) return translate(lang, 'warrantyNone');
    if (days === 1) return translate(lang, 'warrantyOneDay');
    return translate(lang, 'warrantyDays', {n: days});
}

export function initials(value) {
    // Ignore bracketed qualifiers like "( 4K )" and bare numbers so the
    // monogram reflects the product name rather than its variant label.
    const cleaned = String(value || '').replace(/[([{][^)\]}]*[)\]}]/g, ' ');
    let words = cleaned.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
    const named = words.filter(word => /\p{L}/u.test(word));
    if (named.length) words = named;
    if (!words.length) return '3A';
    return words.slice(0, 2).map(word => [...word][0]).join('').toUpperCase();
}

export function groupFamilies(products) {
    const families = new Map();
    for (const offer of Array.isArray(products) ? products : []) {
        if (!offer || typeof offer.id !== 'string' || !offer.id || typeof offer.name !== 'string' || !offer.name.trim()) continue;
        // Same precedence as the Mini App: site_parent groups variants first,
        // site_family is only a fallback (otherwise e.g. Muse AI and its
        // account offer end up in two separate cards).
        const parentId = typeof offer.site_parent?.id === 'string' && offer.site_parent.id ? offer.site_parent.id : '';
        const familyKey = typeof offer.site_family?.id === 'string' && offer.site_family.id ? offer.site_family.id : '';
        const familyId = parentId || familyKey || offer.id;
        const parentTitle = typeof offer.site_parent?.title === 'string' && offer.site_parent.title.trim() ? offer.site_parent.title.trim() : '';
        const familyTitle = typeof offer.site_family?.title === 'string' && offer.site_family.title.trim() ? offer.site_family.title.trim() : '';
        const title = parentTitle || familyTitle || offer.name.trim();
        if (!families.has(familyId)) families.set(familyId, {id: familyId, title, offers: []});
        families.get(familyId).offers.push(offer);
    }
    return [...families.values()];
}

export function offerImage(offer, family) {
    const own = catalogImageUrl(offer?.image_url);
    if (own) return own;
    const fallback = family?.offers?.find(item => item.image_url)?.image_url;
    return catalogImageUrl(fallback);
}

export function familyImage(family) {
    return catalogImageUrl(family?.offers?.find(item => item.image_url)?.image_url);
}

export function familyAvailability(family, currency) {
    const offers = family?.offers || [];
    let price = null;
    for (const offer of offers) {
        const value = priceFor(offer, currency);
        if (value === null) continue;
        if (price === null || compareDecimal(value, price) < 0) price = value;
    }
    return {available: price !== null, price, count: offers.length};
}

export function defaultOffer(family, currency) {
    const offers = family?.offers || [];
    return offers.find(offer => priceFor(offer, currency) !== null) || offers[0] || null;
}

export function normalizeSearch(value) {
    return String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export function familyCategories(family) {
    const found = new Set();
    for (const offer of family?.offers || []) {
        const id = canonicalCategory(offer.category);
        if (id) found.add(id);
    }
    return found;
}

export function searchableText(family, lang) {
    const parts = [family.title];
    for (const offer of family.offers) {
        const canonical = canonicalCategory(offer.category);
        parts.push(offer.name, offer.category, categoryLabel(offer.category, lang));
        if (canonical) parts.push(translate(lang, {streaming: 'catStreaming', ai: 'catAI', vpn: 'catVPN', software: 'catSoftware', music: 'catMusic', other: 'catOther'}[canonical]));
        parts.push(offer.website_description?.[lang], offer.website_description?.fr, offer.website_description?.en);
    }
    return normalizeSearch(parts.filter(part => typeof part === 'string').join(' '));
}

export function filterFamilies(families, {query = '', category = '', lang = 'fr'} = {}) {
    const needle = normalizeSearch(query);
    return families.filter(family => {
        if (category && !familyCategories(family).has(category)) return false;
        if (needle && !searchableText(family, lang).includes(needle)) return false;
        return true;
    });
}

export function categoriesOf(products) {
    const seen = new Set();
    for (const offer of Array.isArray(products) ? products : []) {
        const id = canonicalCategory(offer?.category);
        if (id) seen.add(id);
    }
    return CATEGORY_ORDER.filter(id => seen.has(id));
}

const STATUS = {
    pending_payment: {key: 'statusPending', tone: 'warn'},
    awaiting_confirmation: {key: 'statusAwaiting', tone: 'info'},
    paid_pending_delivery: {key: 'statusPaid', tone: 'info'},
    delivered: {key: 'statusDelivered', tone: 'ok'},
    expired: {key: 'statusExpired', tone: 'muted'},
    canceled: {key: 'statusCanceled', tone: 'muted'},
    rejected: {key: 'statusRejected', tone: 'bad'},
    refunded: {key: 'statusRefunded', tone: 'info'}
};

export function orderStatus(status) {
    return Object.hasOwn(STATUS, status) ? STATUS[status] : {key: 'statusUnknown', tone: 'muted'};
}

const TOPUP_STATUS = {
    pending_payment: {key: 'statusPending', tone: 'warn'},
    awaiting_confirmation: {key: 'statusAwaiting', tone: 'info'},
    credited: {key: 'statusCredited', tone: 'ok'},
    expired: {key: 'statusExpired', tone: 'muted'}
};

export function topUpStatus(status) {
    return Object.hasOwn(TOPUP_STATUS, status) ? TOPUP_STATUS[status] : {key: 'statusUnknown', tone: 'muted'};
}

export function methodLabelKey(id) {
    return {
        wallet: 'methodWallet',
        binance_pay: 'methodBinance',
        usdt_trc20: 'methodTrc20',
        usdt_bep20: 'methodBep20',
        usdt_plasma: 'methodPlasma',
        baridimob: 'methodBaridi'
    }[id] || null;
}

export function methodName(id, lang) {
    const key = methodLabelKey(id);
    return key ? translate(lang, key) : (typeof id === 'string' ? id.slice(0, 40) : '');
}

const LOCALES = {ar: 'ar-DZ', fr: 'fr-DZ', en: 'en-GB'};

export function formatDate(value, lang) {
    let date;
    if (typeof value === 'number' && Number.isFinite(value)) date = new Date(value < 1e12 ? value * 1000 : value);
    else if (typeof value === 'string' && value.trim()) date = new Date(value);
    if (!date || Number.isNaN(date.getTime())) return '';
    try {
        return new Intl.DateTimeFormat(LOCALES[lang] || LOCALES.fr, {day: 'numeric', month: 'short', year: 'numeric'}).format(date);
    } catch {
        return date.toISOString().slice(0, 10);
    }
}
