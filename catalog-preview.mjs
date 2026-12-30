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

function normalizeDecimal(value) {
    return String(value).replace(/^(0+)(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

export function createPreview({ base, bindings, fetcher = fetch, reportNetworkErrors = false }) {
    const catalog = new URL('/api/catalog/v1', base);
    async function read(url, cache) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
            const response = await fetcher(url, {
                cache, credentials: 'omit', signal: controller.signal
            });
            if (!response.ok) {
            const error = new Error('Catalog request failed');
            error.status = response.status;
            throw error;
        }
            return await response.json();
        } finally { clearTimeout(timeout); }
    }
    return {
        async list() {
            const result = await read(catalog, 'default');
            if (result.version !== 1 || !Array.isArray(result.products)) {
                throw new Error('Invalid catalog');
            }
            const offers = new Map();
            for (const offer of result.products) {
                if (typeof offer?.id !== 'string' || !offer.id || offers.has(offer.id)) {
                    throw new Error('Invalid or duplicate catalog offer ID');
                }
                offers.set(offer.id, offer);
            }
            return offers;
        },
        // Payment handoff: a quote for this exact currency must come from the
        // server, including its canonical Telegram deep-link. Never synthesize
        // a payment link from browser data or accept a redirect to another bot.
        async checkout({ offerId, currency, shownPrice }) {
            if (typeof offerId !== 'string' || !/^[A-Za-z0-9]{4,32}$/.test(offerId) ||
                !['DZD', 'USDT'].includes(currency)) return { status: 'unavailable' };
            const url = new URL(catalog.href + '/quote');
            url.searchParams.set('id', offerId);
            url.searchParams.set('currency', currency);
            try {
                const quote = await read(url, 'no-store');
                const price = quote.id === offerId && quote.currency === currency
                    ? priceFor(quote, currency) : null;
                if (price === null || quote.payment_available !== true) return { status: 'unavailable' };
                const expected = 'https://t.me/ThreeAdigiBot?start=p_' + offerId + '-site_' + currency.toLowerCase();
                if (typeof quote.checkout_url !== 'string' || quote.checkout_url !== expected) {
                    return { status: 'unavailable' };
                }
                if (normalizeDecimal(price) !== normalizeDecimal(shownPrice)) {
                    return { status: 'changed', price };
                }
                return { status: 'ok', price, checkoutUrl: quote.checkout_url };
            } catch {
                return { status: 'unavailable' };
            }
        },
        async check({ path, name, currency, shownPrice, offerId }) {
            const matches = bindings.filter(entry => entry.path === path && entry.name === name);
            const id = offerId || (matches.length === 1 ? matches[0].id : null);
            if (!id) return { status: 'unavailable' };
            const url = new URL(catalog.href + '/quote');
            url.searchParams.set('id', id);
            try {
                const quote = await read(url, 'no-store');
                const price = quote.id === id ? priceFor(quote, currency) : null;
                if (price === null) return { status: 'unavailable' };
                return { status: normalizeDecimal(price) === normalizeDecimal(shownPrice) ? 'ok' : 'changed', price };
            } catch {
                return { status: 'unavailable' };
            }
        }
    };
}

export async function renderPreview(client, root = document, getCurrency = () => 'DZD', load = true) {
    let offers = new Map();
    function render(snapshot) {
        if (snapshot instanceof Map) offers = snapshot;
        for (const element of root.querySelectorAll('[data-catalog-offer]')) {
            const currency = element.dataset.catalogCurrency || getCurrency();
            const price = priceFor(offers.get(element.dataset.catalogOffer), currency);
            const label = price === null ? '—' : new Intl.NumberFormat(
                root.documentElement?.lang || 'en',
                { maximumFractionDigits: 20 }
            ).format(price) + ' ' + currency;
            if (element.textContent !== label) element.textContent = label;
        }
    }

    render();
    if (!load) return render;
    try {
        offers = await client.list();
        render();
    } catch {
        // Keep the placeholder when the catalog cannot be read.
    }
    return render;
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
        if (!/^[a-z0-9.-]+(?::[0-9]+)?$/i.test(authority) || url.username || url.password || host.length > 253 || labels.length < 2 ||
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

// Only server-issued, re-encoded, content-addressed owner artwork; never load arbitrary remote URLs.
export function catalogSiteAssets(offer, expectedKey) {
    const assets = offer?.site_assets;
    const url = value => typeof value === 'string' &&
        /^https:\/\/threeadigi-bot\.onrender\.com\/api\/catalog\/v1\/assets\/[a-f0-9]{64}$/.test(value)
            ? value : null;
    if (!assets || typeof assets !== 'object' || Array.isArray(assets) ||
        typeof expectedKey !== 'string' || !expectedKey || assets.key !== expectedKey) {
        return { icon: null, background: null };
    }
    return { icon: url(assets.icon_url), background: url(assets.background_url) };
}

function appendCatalogImage(doc, card, offer, image, fallbackImage, familyTitle = offer.name, customIcon = null, originalImage = null) {
    const media = doc.createElement('div');
    media.className = 'product-image catalog-card-media'; media.setAttribute('aria-label', offer.name);
    const candidates = [...new Set([customIcon, image, originalImage, fallbackImage].filter(Boolean))];
    let index = 0;

    function showNext() {
        const source = candidates[index++];
        media.classList.remove('catalog-custom-icon');
        if (!source) {
            media.classList.add('catalog-media-placeholder');
            const label = doc.createElement('span'); label.className = 'catalog-media-title'; label.textContent = familyTitle; media.replaceChildren(label);
            return;
        }
        const img = doc.createElement('img');
        img.alt = '';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', showNext, { once: true });
        img.addEventListener('load', () => {
            if (img.naturalWidth / img.naturalHeight >= 1.45) img.classList.add('catalog-banner-image');
            if (source === customIcon) media.classList.add('catalog-custom-icon');
        }, { once: true });
        media.classList.remove('catalog-media-placeholder');
        img.src = source;
        media.replaceChildren(img);
    }

    showNext();
    card.append(media);
}

const descriptionLabels = {
    fr: {
        duration: 'Durée', warranty: 'Garantie', none: 'Sans garantie',
        days: n => n + (n === 1 ? ' jour' : ' jours')
    },
    en: {
        duration: 'Duration', warranty: 'Warranty', none: 'Without warranty',
        days: n => n + (n === 1 ? ' day' : ' days')
    },
    ar: {
        duration: 'المدة', warranty: 'الضمان', none: 'دون ضمان',
        days: n => n === 1 ? 'يوم واحد' : n === 2 ? 'يومان'
            : new Intl.NumberFormat('ar').format(n) + (n <= 10 ? ' أيام' : ' يومًا')
    }
};

export function catalogDescription(offer, language = 'fr') {
    const locale = Object.hasOwn(descriptionLabels, language) ? language : 'fr';
    const labels = descriptionLabels[locale];
    const localized = offer.website_description?.[locale];
    const copy = typeof localized === 'string' ? localized.replace(/\s+/g, ' ').trim() : '';
    // Only the dedicated field for the selected locale can supply editorial copy.
    const summary = [...copy].length <= 220 && !/[<>*`]|https?:\/\/|www\./i.test(copy) ? copy : '';
    const duration = Number.isSafeInteger(offer.duration_days) && offer.duration_days > 0
        ? `${labels.duration} : ${labels.days(offer.duration_days)}.` : '';
    const warrantyDays = offer.warranty_days;
    const warranty = Number.isSafeInteger(warrantyDays) && warrantyDays > 0
        ? `${labels.warranty} : ${labels.days(warrantyDays)}.`
        : warrantyDays === 0 && !summary ? labels.none : '';
    return [summary, duration, warranty].filter(Boolean).join(' ');
}

export function digitalOffers(offers, metadata = {}) {
    return [...offers.values()]
        .filter(offer => offer.active !== false && offer.deleted !== true && offer.paused !== true)
        .map(offer => {
            const mapping = Object.hasOwn(metadata, offer.id) ? metadata[offer.id] : null;
            return {
                offer,
                image: catalogImageUrl(offer.image_url),
                fallbackImage: mapping?.image || null,
                duration: offer.duration ?? null
            };
        });
}

const categoryFilters = new Map([
    ['streaming', 'entertainment'], ['amazon prime', 'entertainment'],
    ['ai & outils', 'ai'], ['design', 'design'], ['courses', 'courses']
]);


// A fixed, explicitly stated duration is display-only; never invent a selectable plan.
export function displayedDuration(offer, language = 'fr') {
    const labels = descriptionLabels[language] || descriptionLabels.fr;
    if (Number.isSafeInteger(offer.duration_days) && offer.duration_days > 0) return labels.days(offer.duration_days);
    const name = String(offer.name || '')
        .replace(/\b(?:warranty|guarantee|garantie)\s*[:=–-]?\s*\d{1,3}\s*[- ]?\s*(?:days?|jours?|months?|mois|years?|ans?|M)\b/gi, '')
        .replace(/\b\d{1,3}\s*[- ]?\s*(?:days?|jours?|months?|mois|years?|ans?|M)\b\s*[-–]?\s*(?:(?:of|de)\s+)?(?:warranty|guarantee|garantie)\b/gi, '');
    const year = name.match(/\b([1-9]\d?)\s*[- ]?\s*(?:years?|ans?)\b/i);
    if (year) {
        const n = Number(year[1]);
        if (language === 'ar') return n === 1 ? 'سنة واحدة' : n === 2 ? 'سنتان' : n + ' سنوات';
        return n + (language === 'en' ? (n === 1 ? ' year' : ' years') : (n === 1 ? ' an' : ' ans'));
    }
    let match = name.match(/\b(\d{1,3})\s*[- ]?\s*(days?|jours?)\b/i);
    if (match) return labels.days(Number(match[1]));
    match = name.match(/\b(\d{1,3})\s*[- ]?\s*(months?|mois)\b/i);
    if (!match) match = name.match(/\b(\d{1,2})M\b(?!\s+tokens?)/i);
    if (!match) return '';
    const n = Number(match[1]);
    if (!n) return '';
    if (language === 'ar') return n === 1 ? 'شهر واحد' : n === 2 ? 'شهران' : n + ' أشهر';
    return n + (language === 'en' ? (n === 1 ? ' month' : ' months') : ' mois');
}

function catalogGroup(value) {
    if (typeof value?.id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(value.id) ||
        typeof value.title !== 'string' || /[<>]/.test(value.title)) return null;
    const title = value.title.trim();
    return title && title.length <= 100 ? {id: value.id, title} : null;
}

// A declared parent owns the card even when some offers have no service type.
export function groupCatalogOffers(offers, metadata = {}) {
    const groups = new Map();
    for (const entry of digitalOffers(offers, metadata)) {
        const {offer} = entry;
        const parent = catalogGroup(offer.site_parent);
        const service = parent && catalogGroup(offer.site_subgroup);
        const family = catalogGroup(offer.site_family);
        const key = parent ? 'parent:' + parent.id : family ? 'family:' + family.id : 'offer:' + offer.id;
        if (!groups.has(key)) groups.set(key, {
            key, title: (parent?.title || family?.title) || offer.name, entries: [], services: []
        });
        const group = groups.get(key);
        group.entries.push(entry);
        if (service) {
            let branch = group.services.find(item => item.id === service.id);
            if (!branch) {
                branch = {...service, entries: []};
                group.services.push(branch);
            }
            branch.entries.push(entry);
        }
    }
    for (const group of groups.values()) {
        if (!group.services.length) continue;
        const typed = new Set(group.services.flatMap(branch => branch.entries));
        const other = group.entries.filter(entry => !typed.has(entry));
        if (other.length) group.services.push({id: ':other', entries: other});
    }
    return [...groups.values()];
}

const CURRENCY_KEY = 'catalog-currency';
const validCurrency = value => value === 'DZD' || value === 'USDT';

export function createCatalogCurrency({storage, fetcher = fetch, onChange = () => {}} = {}) {
    let saved;
    try { saved = storage?.getItem(CURRENCY_KEY); } catch {}
    let manual = validCurrency(saved);
    let current = manual ? saved : 'DZD';
    function update(value) {
        if (current === value) return;
        current = value;
        onChange(current);
    }
    async function detect() {
        if (manual) return;
        try {
            const response = await fetcher('/api/catalog-currency', {
                cache: 'no-store', signal: AbortSignal.timeout(1800)
            });
            if (!response.ok) return;
            const {currency} = await response.json();
            if (!manual && validCurrency(currency)) update(currency);
        } catch {
            // Keep DZD when location is unavailable.
        }
    }
    return {
        get: () => current,
        select(value) {
            if (!validCurrency(value)) return;
            manual = true;
            try { storage?.setItem(CURRENCY_KEY, value); } catch {}
            update(value);
        },
        detect
    };
}

function priceText(amount, unit, language) {
    return amount === null ? '—' : amount + ' ' + (unit === 'DZD' ? (language === 'ar' ? 'دج' : 'DA') : unit);
}

const serviceLabels = {
    fr: {account: 'Compte', tokens: 'Recharge de tokens', other: 'Autres offres', type: 'Type de service', offer: 'Choisir l’offre'},
    en: {account: 'Account', tokens: 'Token top-up', other: 'Other offers', type: 'Service type', offer: 'Choose an offer'},
    ar: {other: 'عروض أخرى', account: 'حساب', tokens: 'شحن الرصيد', type: 'نوع الخدمة', offer: 'اختر العرض'}
};

function serviceTitle(service, copy) {
    if (service.id === ':other') return copy.other;
    return ['account', 'tokens'].includes(service.id) ? copy[service.id] : service.title;
}

export function selectCatalogOffer(group, preferredId, unit = 'DZD') {
    return group.entries.find(({offer}) => offer.id === preferredId) ||
        group.entries.find(({offer}) => priceFor(offer, unit) !== null) || group.entries[0];
}

export function catalogDetails(offer, language = 'fr') {
    const locale = Object.hasOwn(descriptionLabels, language) ? language : 'fr';
    const details = offer.website_details?.[locale];
    if (typeof details !== 'string') return '';
    const clean = details.trim();
    // Dedicated, safe public instructions only. Never show raw bot description.
    return [...clean].length <= 2000 && !/[<>*`]|https?:\/\/|www\./i.test(clean) ? clean : '';
}
export function catalogLinks(offer, language) {
    if (!Array.isArray(offer.website_links)) return [];
    return offer.website_links.flatMap(entry => {
        const label = entry?.labels?.[language];
        const url = entry?.url;
        if (typeof label !== 'string' || !label.trim() || typeof url !== 'string' ||
            !/^https:\/\/(?:[a-z0-9-]+\.)+[a-z0-9-]+\/[A-Za-z0-9._~/-]*$/.test(url)) return [];
        try {
            if (new URL(url).href !== url) return [];
        } catch {
            return [];
        }
        return [{url, label}];
    });
}
export function catalogDelivery(offer, language) {
    const explicit = /^(?:(?:delivery(?:\s+(?:method|type))?|livraison|mode de livraison|(?:طريقة |نوع )?التسليم)\s*[:：]\s*\S|(?:instant|manual|automatic) delivery[.!]?$|livraison (?:instantanée|manuelle|automatique)[.!]?$|تسليم (?:فوري|يدوي|تلقائي)[.!]?$)/iu;
    for (const text of [catalogDetails(offer, language), offer.website_description?.[language]]) {
        if (typeof text !== 'string') continue;
        const line = text.split(/\r?\n/).map(part => part.trim()).find(part =>
            part.length <= 120 && explicit.test(part) && !/[<>*`]|https?:\/\/|www\./i.test(part));
        if (line) return line;
    }
    return '';
}
function variantLabel(offer, language, unit) {
    const label = descriptionLabels[language] || descriptionLabels.en;
    const warranty = Number.isSafeInteger(offer.warranty_days) && offer.warranty_days > 0
        ? label.warranty + ' ' + label.days(offer.warranty_days)
        : offer.warranty_days === 0 ? label.none : '';
    const price = priceFor(offer, unit);
    return [offer.name, price === null ? '' : price + ' ' + unit, warranty].filter(Boolean).join(' · ');
}

const cardLabels = {
    fr: {duration:'Durée de l’offre', details:'Découvrir plus', less:'Fermer', order:'Commander', unavailable:'Indisponible', loading:'Chargement des offres actuelles…', error:'Catalogue momentanément indisponible. Réessayer.', empty:'Aucune offre disponible.'},
    en: {duration:'Plan duration', details:'Discover more', less:'Close', order:'Order now', unavailable:'Unavailable', loading:'Loading current offers…', error:'Catalog temporarily unavailable. Retry.', empty:'No available offers.'},
    ar: {duration:'مدة العرض', details:'اكتشف المزيد', less:'إغلاق', order:'اطلب الآن', unavailable:'غير متاح', loading:'جاري تحميل العروض الحالية…', error:'الكتالوج غير متاح مؤقتاً. حاول مجدداً.', empty:'لا توجد عروض متاحة.'}
};
const searchLabels = {
    ar: {label: 'ابحث عن منتج أو عرض', empty: 'لا توجد عروض مطابقة. جرّب بحثًا أو فئة أخرى.', clear: 'مسح البحث', stock: 'متوفر'},
    fr: {label: 'Rechercher un produit ou une offre', empty: 'Aucun résultat. Essayez une autre recherche ou catégorie.', clear: 'Effacer', stock: 'En stock'},
    en: {label: 'Search products or offers', empty: 'No matches. Try another search or category.', clear: 'Clear search', stock: 'In stock'}
};
const publicLinkHeading = {ar: 'روابط مفيدة', fr: 'Liens utiles', en: 'Useful links'};

const offerCategory = offer => categoryFilters.get(String(offer.category || '').trim().toLowerCase())
    || (offer.id === 'ahoALYPuV0' ? 'courses' : '');
const searchText = value => String(value || '').normalize('NFD')
    .replace(/\p{M}/gu, '').toLowerCase();
// Keep variants compact; distinguish duplicate display names without hiding commercial differences.
export function variantChoiceLabel(offer, group, language) {
    const sameName = group.entries.filter(({offer: candidate}) =>
        String(candidate.name).trim().toLowerCase() === String(offer.name).trim().toLowerCase());
    if (sameName.length < 2) return String(offer.name);
    const suffix = variantLabel(offer, language);
    return suffix + ' · #' + (sameName.findIndex(entry => entry.offer.id === offer.id) + 1);
}

function openDetails(doc, offer, group, language, unit, source) {
    const copy = cardLabels[language] || cardLabels.en;
    const dialog = doc.createElement('dialog');
    dialog.className = 'catalog-details-modal';
    dialog.lang = language; dialog.dir = language === 'ar' ? 'rtl' : 'ltr';
    const heading = doc.createElement('h2');
    heading.id = 'catalog-details-heading'; heading.textContent = group.title;
    dialog.setAttribute('aria-labelledby', heading.id);
    const variant = doc.createElement('p'); variant.className = 'catalog-detail-variant';
    variant.textContent = variantLabel(offer, language, unit);
    const summary = doc.createElement('p'); summary.className = 'catalog-detail-copy';
    summary.textContent = catalogDescription(offer, language);
    const details = doc.createElement('div'); details.className = 'catalog-detail-copy';
    details.textContent = catalogDetails(offer, language);
    const close = doc.createElement('button');
    close.type = 'button'; close.className = 'discover-btn'; close.textContent = copy.less;
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {dialog.remove(); if(source.isConnected) source.focus();});
    dialog.append(heading, variant, summary);
    if (details.textContent) dialog.append(details);
    const links = catalogLinks(offer, language);
    if (links.length) {
        const linkHeading = doc.createElement('h3');
        linkHeading.textContent = publicLinkHeading[language] || publicLinkHeading.en;
        const list = doc.createElement('ul');
        list.className = 'catalog-detail-copy';
        for (const {url, label} of links) {
            const item = doc.createElement('li');
            const link = doc.createElement('a');
            link.href = url;
            link.textContent = label;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            item.append(link);
            list.append(item);
        }
        dialog.append(linkHeading, list);
    }
    dialog.append(close); doc.body.append(dialog); dialog.showModal(); close.focus();
}

// Presentation only. Unknown/future products retain the existing validated image and
// inherit a neutral/category theme. No offer grouping, pricing or fulfilment depends on this.
export function catalogVisualBrand(title, category = '') {
    const name = String(title || '').toLowerCase();
    const brands = [
        ['netflix', /\bnetflix\b/],
        ['chatgpt', /\b(chatgpt|openai|codex)\b/],
        ['claude', /\b(claude|anthropic)\b/],
        ['canva', /\bcanva\b/],
        ['spotify', /\bspotify\b/],
        ['gemini', /\b(gemini|google ai)\b/],
        ['adobe', /\badobe\b/],
        ['capcut', /\bcapcut\b/],
        ['prime', /\b(prime video|amazon prime)\b/],
        ['youtube', /\byoutube\b/],
        ['muse', /\bmuse\b/],
        ['vpn', /\b(vpn|hma|proton|surfshark|nord)\b/],
        ['duolingo', /\bduolingo\b/]
    ];
    for (const [theme, pattern] of brands) if (pattern.test(name)) return theme;
    return ['ai','design','courses','entertainment'].includes(category) ? category : 'default';
}

function renderedCard(doc, offer, image, fallbackImage, language, unit, onOrder, group, onVariant) {
    const copy = cardLabels[language] || cardLabels.en;
    const card = doc.createElement('article');
    card.className = 'product-card catalog-live-card catalog-wide-card';
    card.dataset.category = offerCategory(offer);
    card.dataset.catalogLiveOffer = offer.id;
    card.lang = language; card.dir = language === 'ar' ? 'rtl' : 'ltr';
    const displayTitle = group.services.length || group.entries.length > 1 ? group.title : offer.name;
    const theme = catalogVisualBrand(displayTitle, card.dataset.category);
    card.dataset.visualBrand = theme;
    const art = doc.createElement('div');
    art.className = 'catalog-artwork';
    const icons = {
        netflix: '/approved-assets/netflix-mobile.webp',
        chatgpt: '/approved-assets/chatgpt-mobile-480.webp',
        claude: '/approved-assets/claude-mobile-480.webp'
    };
    const siteAssets = catalogSiteAssets(offer, group.key);
    appendCatalogImage(doc, art, offer, icons[theme] || image, fallbackImage, group.title, siteAssets.icon, icons[theme] ? image : null);
    const illustration = doc.createElement('span');
    illustration.className = 'catalog-illustration';
    illustration.setAttribute('aria-hidden', 'true');
    art.append(illustration);
    if (siteAssets.background) {
        const bg = doc.createElement('img');
        bg.className = 'catalog-custom-background';
        bg.alt = '';
        bg.setAttribute('aria-hidden', 'true');
        bg.loading = 'lazy';
        bg.decoding = 'async';
        bg.referrerPolicy = 'no-referrer';
        // These constant bounds also prevent layout breakage if a cached CSS sheet is still active.
        Object.assign(bg.style, {
            position: 'absolute', inset: '0', width: '100%', height: '100%',
            objectFit: 'cover', objectPosition: 'center', zIndex: '0',
            pointerEvents: 'none', opacity: '0'
        });
        bg.addEventListener('load', () => {
            art.classList.add('has-custom-background');
            illustration.style.display = 'none';
            bg.style.opacity = '1';
        }, {once: true});
        bg.addEventListener('error', () => {
            art.classList.remove('has-custom-background');
            illustration.style.display = '';
            bg.remove();
        }, {once: true});
        art.append(bg);
        bg.src = siteAssets.background;
    }
    card.append(art);
    const title = doc.createElement('h3');
    title.textContent = displayTitle;
    const description = doc.createElement('p');
    description.className = 'description';
    description.lang = language; description.dir = language === 'ar' ? 'rtl' : 'ltr';
    const duration = displayedDuration(offer, language);
    const facts = descriptionLabels[language] || descriptionLabels.en;
    description.textContent = [
        duration,
        Number.isSafeInteger(offer.warranty_days) && offer.warranty_days > 0
            ? facts.warranty + ' · ' + facts.days(offer.warranty_days) :
            offer.warranty_days === 0 ? facts.none : '',
        offer.in_stock === true ? (searchLabels[language] || searchLabels.en).stock :
            offer.in_stock === false ? copy.unavailable : ''
    ].filter(Boolean).join(' · ');
    description.hidden = !description.textContent;
    const labels = serviceLabels[language] || serviceLabels.en;
    const price = priceFor(offer, unit);
    const priceLabel = doc.createElement('div');
    priceLabel.className = 'price-tag';
    priceLabel.textContent = priceText(price, unit, language);

    const service = group.services.find(branch => branch.entries.some(entry => entry.offer.id === offer.id));
    const entries = service?.entries || group.entries;
    const durationBox = doc.createElement('div');
    durationBox.className = 'product-duration-selector';
    function choices(label, options, kind) {
        const field = doc.createElement('label');
        field.className = 'catalog-select';
        const caption = doc.createElement('span');
        caption.textContent = label;
        const holder = doc.createElement('select');
        holder.dataset.catalogChoice = kind;
        for (const {text, active, target} of options) {
            const option = doc.createElement('option');
            option.value = target;
            option.textContent = text;
            option.selected = active;
            holder.append(option);
        }
        holder.addEventListener('change', () => onVariant(group.key, holder.value, kind));
        field.append(caption, holder);
        durationBox.append(field);
    }
    if (service) {
        if (group.services.length > 1) {
            choices(labels.type, group.services.map(branch => ({
                text: serviceTitle(branch, labels), active: branch === service,
                target: selectCatalogOffer(branch, null, unit).offer.id
            })), 'service');
        } else {
            const caption = doc.createElement('p');
            caption.textContent = labels.type + ' · ' + serviceTitle(service, labels);
            durationBox.append(caption);
        }
    }
    if (entries.length > 1) {
        choices(labels.offer, entries.map(({offer: variant}) => ({
            target: variant.id, active: variant.id === offer.id,
            text: variantChoiceLabel(variant, {entries}, language) +
                (priceFor(variant, unit) === null ? ' · ' + copy.unavailable : '')
        })), 'offer');
    }
    const detail = doc.createElement('button'); detail.type = 'button'; detail.className = 'discover-btn catalog-details';
    detail.textContent = copy.details; detail.setAttribute('aria-haspopup','dialog');
    detail.hidden = !catalogDescription(offer, language) && !catalogDetails(offer, language)
        && !catalogLinks(offer, language).length;
    detail.addEventListener('click', () => openDetails(doc,offer,group,language,unit,detail));
    const button = doc.createElement('button'); button.type = 'button'; button.className = 'order-btn';
    button.disabled = price === null; button.textContent = price === null ? copy.unavailable : copy.order;
    button.addEventListener('click', () => onOrder(offer, unit, price));
    card.append(title, description);
    const delivery = catalogDelivery(offer, language);
    if (delivery) {
        const deliveryLine = doc.createElement('p');
        deliveryLine.className = 'catalog-delivery';
        deliveryLine.textContent = delivery;
        card.append(deliveryLine);
    }
    const summary = offer.website_description?.[language];
    if (typeof summary === 'string' && summary.trim() && summary.trim() !== delivery) {
        const excerpt = doc.createElement('p');
        excerpt.className = 'catalog-excerpt';
        excerpt.textContent = summary;
        card.append(excerpt);
    }
    if (durationBox.childElementCount) card.append(durationBox);
    const actions = doc.createElement('div');
    actions.className = 'catalog-card-actions';
    actions.append(priceLabel, button);
    card.append(actions, detail);
    return card;
}

export function mountDigitalCatalog({ client, root, metadata, currency, onOrder, onSnapshot = () => {} }) {
    const grid = root.querySelector('#products .product-grid:not(.catalog-preview-grid)');
    if (!grid) return;
    const doc = grid.ownerDocument;
    const preview = doc.createElement('div');
    preview.className = 'product-grid ready catalog-preview-grid';
    for (const selector of ['.mobile-featured-offers', '.product-grid-loading']) {
        root.querySelector('#products ' + selector)?.style.setProperty('display', 'none', 'important');
    }
    grid.before(preview);
    const searchBar = doc.createElement('div');
    searchBar.className = 'catalog-search';
    const searchField = doc.createElement('label');
    const searchLabel = doc.createElement('span');
    const search = doc.createElement('input');
    search.type = 'search';
    searchField.append(searchLabel, search);
    const clear = doc.createElement('button');
    clear.type = 'button';
    searchBar.append(searchField, clear);
    root.querySelector('#products .category-pills-container')?.before(searchBar);
    grid.style.setProperty('display', 'none', 'important');
    const params = new URLSearchParams(doc.location.search);
    const requested = params.get('offer');
    const unavailable = params.has('legacy-unavailable');
    const notice = doc.createElement('p');
    notice.setAttribute('role', 'status');
    preview.before(notice);
    let offers = new Map();
    let phase = 'loading';
    let renderedKey;
    let focused = false;
    const selectedVariants = new Map();

    notice.className = 'catalog-status-notice';

    function paint(focusChoice) {
        const language = doc.documentElement.lang || 'en';
        const unit = currency();
        const filter = root.querySelector('#products [data-filter].active')?.dataset.filter || 'all';
        const terms = searchText(search.value).trim().split(/\s+/).filter(Boolean);
        const key = JSON.stringify([language, unit, phase, filter, Boolean(search.value), terms, [...selectedVariants], [...offers]]);
        if (key === renderedKey) return;
        renderedKey = key;
        const unavailableText = {
            ar: 'العرض القديم غير متاح. شوف العروض الحالية أدناه.',
            fr: 'Cette offre a été retirée. Retrouvez les offres actuelles ci-dessous.',
            en: 'This offer is unavailable. Browse the current offers below.'
        };
        const copy = cardLabels[language] || cardLabels.en;
        const searchCopy = searchLabels[language] || searchLabels.en;
        searchLabel.textContent = searchCopy.label;
        clear.textContent = searchCopy.clear;
        clear.disabled = !search.value;
        root.querySelectorAll('#products [data-filter]').forEach(pill =>
            pill.setAttribute('aria-pressed', String(pill.dataset.filter === filter)));
        notice.textContent = phase === 'loading' ? copy.loading : phase === 'error' ? copy.error : !offers.size ? copy.empty : unavailable || (requested && !offers.has(requested)) ? (unavailableText[language] || unavailableText.en) : '';
        if (phase === 'error') { const retry = doc.createElement('button'); retry.type='button'; retry.className='catalog-retry'; retry.textContent='↻'; retry.setAttribute('aria-label',copy.error); retry.addEventListener('click',refresh); notice.append(retry); }
        const fragment = doc.createDocumentFragment();
        let requestedCard, nextFocus;
        for (const group of groupCatalogOffers(offers, metadata)) {
            const matching = group.entries.filter(({offer}) => {
                const text = searchText([group.title, offer.name,
                    offer.site_subgroup?.title, offer.category].join(' '));
                return (filter === 'all' || offerCategory(offer) === filter)
                    && terms.every(term => text.includes(term));
            });
            if (!matching.length) continue;
            const matchingEntries = new Set(matching);
            const visibleGroup = {
                ...group, entries: matching,
                services: group.services.map(service => ({
                    ...service, entries: service.entries.filter(entry => matchingEntries.has(entry))
                })).filter(service => service.entries.length)
            };
            const preferred = selectedVariants.get(group.key) || (!focused && requested);
            const chosen = selectCatalogOffer(visibleGroup, preferred, unit);
            const {offer, image, fallbackImage} = chosen;
            if (!selectedVariants.has(group.key) && offer.id === requested) selectedVariants.set(group.key, offer.id);
            const card = renderedCard(doc, offer, image, fallbackImage, language, unit, onOrder, visibleGroup, (key, id, choice) => {
                selectedVariants.set(key, id);
                paint({key, choice});
            });
            if (focusChoice?.key === group.key) {
                nextFocus = [...card.querySelectorAll('[data-catalog-choice]')].find(
                    node => node.dataset.catalogChoice === focusChoice.choice);
            }
            if (group.entries.some(({offer: candidate}) => candidate.id === requested)) requestedCard = card;
            fragment.append(card);
        }
        if (phase === 'ready' && offers.size && !fragment.childElementCount) notice.textContent = searchCopy.empty;
        preview.replaceChildren(fragment);
        nextFocus?.focus({preventScroll: true});
        if (!focused && requestedCard) {
            focused = true;
            requestedCard.tabIndex = -1;
            requestedCard.focus();
        }
    }

    let requestPending = false;
    async function refresh() {
        if (requestPending) return;
        requestPending = true;
        try {
            offers = await client.list();
            phase = 'ready';
            onSnapshot(offers);
            paint();
        } catch {
            offers = new Map(); phase = 'error'; onSnapshot(offers); paint();
        } finally {
            requestPending = false;
        }
    }
    paint();
    void refresh();
    setInterval(refresh, 60_000);
    new MutationObserver(paint).observe(doc.documentElement, {
        attributes: true, attributeFilter: ['lang']
    });
    search.addEventListener('input', () => paint());
    clear.addEventListener('click', () => { search.value = ''; paint(); search.focus(); });
    doc.addEventListener('catalog-category-change', () => paint());
    doc.addEventListener('catalog-currency-change', paint);
}

const heroCopy = {
    ar: {heading: 'منتجات رقمية', fallback: 'العروض المتوفرة', cta: 'شوف العروض',
        pause: 'إيقاف الحركة', resume: 'تشغيل الحركة'},
    fr: {heading: 'Produits numériques', fallback: 'Les offres disponibles', cta: 'Voir les offres',
        pause: 'Mettre en pause', resume: 'Relancer l’animation'},
    en: {heading: 'Digital products', fallback: 'Available offers', cta: 'View offers',
        pause: 'Pause motion', resume: 'Resume motion'}
};

const heroAnimations = new Map([
    ['canva pro', {src: 'https://i.imgur.com/DvPmjNv.mp4', video: true, title: 'Canva Pro'}],
    ['capcut pro', {src: 'https://i.imgur.com/ZpMzFGa.mp4', video: true}]
]);

function heroAnimationFor(offer, groupTitle) {
    const name = offer.name.trim().toLowerCase();
    if (offer.id === 'YN7h8Lsuc1' && name === 'slot canva pro 3 years | nw') {
        return heroAnimations.get('canva pro');
    }
    const service = groupTitle.trim().toLowerCase();
    // For future variants require a canonical service title and its full name
    // in the offer, so an unrelated offer cannot borrow a branded video.
    if (name === service || name.startsWith(service + ' ') || name.startsWith(service + ' |')) {
        return heroAnimations.get(service);
    }
    return undefined;
}

export function catalogHeroItems(offers, currency) {
    const items = groupCatalogOffers(offers).flatMap(group => {
        const available = group.entries.filter(({offer}) => priceFor(offer, currency) !== null);
        if (!available.length) return [];
        for (const {offer, image} of available) {
            const animation = heroAnimationFor(offer, group.title);
            if (animation) return [{key: group.key, title: animation.title || group.title, image, animation}];
        }
        return [{key: group.key, title: group.title, image: available[0].image?.includes('/trw-fast-v2.webp') ? null : available[0].image}];
    });
    const priority = item => item.animation?.video ? 0 : item.animation ? 1 : 2;
    return items.sort((a, b) => priority(a) - priority(b));
}

export function mountCatalogHero(doc, currency) {
    const hero = doc.querySelector('.live-hero');
    if (!hero) return () => {};
    const media = hero.querySelector('[data-live-hero-media]');
    const title = hero.querySelector('[data-live-hero-title]');
    const heading = hero.querySelector('[data-live-hero-heading]');
    const cta = hero.querySelector('[data-live-hero-cta]');
    const motion = hero.querySelector('[data-live-hero-motion]');
    const reduced = doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)');
    let offers = new Map();
    let items = [], currentKey, paused = false;
    let renderedTitle, currentSource;

    function paint() {
        const lang = doc.documentElement.lang;
        const copy = Object.hasOwn(heroCopy, lang) ? heroCopy[lang] : heroCopy.en;
        const item = items.find(entry => entry.key === currentKey);
        const moving = !paused && !reduced.matches && !doc.hidden;
        hero.lang = lang;
        hero.dir = lang === 'ar' ? 'rtl' : 'ltr';
        heading.textContent = copy.heading;
        cta.textContent = copy.cta;
        motion.hidden = reduced.matches || !items.length ||
            (items.length === 1 && !item?.animation);
        motion.textContent = paused ? copy.resume : copy.pause;
        const nextTitle = item?.title || copy.fallback;
        if (nextTitle !== renderedTitle) {
            const label = doc.createElement('span');
            if (moving) label.className = 'live-hero-enter';
            label.textContent = nextTitle;
            title.replaceChildren(label);
            renderedTitle = nextTitle;
        }
        const animated = moving ? item?.animation : null;
        // Reduced motion also avoids product images whose format may animate.
        const still = moving ? item?.image : null;
        const source = animated?.src || still;
        if (source === currentSource) return;
        currentSource = source;
        media.replaceChildren();
        if (!source) return;
        const node = doc.createElement(animated?.video ? 'video' : 'img');
        if (animated?.video) {
            node.muted = true;
            node.autoplay = true;
            node.loop = true;
            node.playsInline = true;
            node.preload = 'none';
        } else {
            node.alt = '';
            node.decoding = 'async';
            node.referrerPolicy = 'no-referrer';
        }
        node.addEventListener(animated?.video ? 'loadeddata' : 'load', () => {
            node.classList.add('is-ready');
        }, {once: true});
        node.addEventListener('error', () => node.remove(), {once: true});
        node.src = source;
        media.append(node);
    }

    function refresh() {
        items = catalogHeroItems(offers, currency());
        if (!items.some(item => item.key === currentKey)) currentKey = items[0]?.key;
        paint();
    }

    doc.defaultView.setInterval(() => {
        if (paused || reduced.matches || doc.hidden || items.length < 2) return;
        const index = items.findIndex(item => item.key === currentKey);
        currentKey = items[(index + 1) % items.length].key;
        paint();
    }, 8000);
    motion.addEventListener('click', () => { paused = !paused; paint(); });
    reduced.addEventListener('change', paint);
    doc.addEventListener('visibilitychange', paint);
    doc.addEventListener('catalog-currency-change', refresh);
    new MutationObserver(paint).observe(doc.documentElement, {
        attributes: true, attributeFilter: ['lang']
    });
    paint();
    return snapshot => { offers = snapshot; refresh(); };
}
