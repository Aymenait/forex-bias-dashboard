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

export function createPreview({ base, bindings, fetcher = fetch }) {
    const catalog = new URL('/api/catalog/v1', base);
    async function read(url, cache) {
        const response = await fetcher(url, {
            cache, credentials: 'omit', signal: AbortSignal.timeout(8000)
        });
        if (!response.ok) throw new Error('Catalog request failed');
        return response.json();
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

function appendCatalogImage(doc, card, offer, image, fallbackImage) {
    const media = doc.createElement('div');
    media.className = 'catalog-card-media';
    const candidates = [...new Set([image, fallbackImage].filter(Boolean))];
    let index = 0;

    function showNext() {
        const source = candidates[index++];
        if (!source) {
            media.textContent = offer.name;
            return;
        }
        const img = doc.createElement('img');
        img.alt = '';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', showNext, { once: true });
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

export function mountDigitalCatalog({ client, root, metadata, currency, onOrder, onSnapshot = () => {} }) {
    const grid = root.querySelector('#products .product-grid');
    if (!grid) return;
    const doc = grid.ownerDocument;
    const preview = doc.createElement('div');
    preview.className = 'product-grid ready catalog-preview-grid';
    for (const selector of ['.mobile-featured-offers', '.product-grid-loading']) {
        root.querySelector('#products ' + selector)?.style.setProperty('display', 'none', 'important');
    }
    grid.before(preview);
    grid.style.setProperty('display', 'none', 'important');
    const params = new URLSearchParams(doc.location.search);
    const requested = params.get('offer');
    const unavailable = params.has('legacy-unavailable');
    const notice = doc.createElement('p');
    notice.setAttribute('role', 'status');
    preview.before(notice);
    let offers = new Map();
    let renderedKey;
    let focused = false;
    const labels = {
        ar: ['اطلب الآن', 'غير متاح'], fr: ['Commander', 'Indisponible'],
        en: ['Order now', 'Unavailable']
    };

    function paint() {
        const language = doc.documentElement.lang || 'en';
        const unit = currency();
        const key = JSON.stringify([language, unit, [...offers]]);
        if (key === renderedKey) return;
        renderedKey = key;
        const unavailableText = {
            ar: 'العرض القديم غير متاح. شوف العروض الحالية أدناه.',
            fr: 'Cette offre a été retirée. Retrouvez les offres actuelles ci-dessous.',
            en: 'This offer is unavailable. Browse the current offers below.'
        };
        notice.textContent = unavailable || (requested && !offers.has(requested))
            ? (unavailableText[language] || unavailableText.en) : '';
        const fragment = doc.createDocumentFragment();
        let requestedCard;
        for (const { offer, image, fallbackImage } of digitalOffers(offers, metadata)) {
            const card = doc.createElement('article');
            card.className = 'product-card';
            card.dataset.category = categoryFilters.get(
                String(offer.category || '').trim().toLowerCase()
            ) || (offer.id === 'ahoALYPuV0' ? 'courses' : '');
            if (offer.id === requested) requestedCard = card;
            const activeFilter = root.querySelector('#products [data-filter].active')?.dataset.filter;
            if (activeFilter && activeFilter !== 'all' && activeFilter !== card.dataset.category) {
                card.style.display = 'none';
            }
            appendCatalogImage(doc, card, offer, image, fallbackImage);
            const title = doc.createElement('h3');
            title.textContent = offer.name;
            card.append(title);
            const summary = catalogDescription(offer, language);
            if (summary) {
                const description = doc.createElement('p');
                description.className = 'description';
                description.lang = language;
                description.dir = language === 'ar' ? 'rtl' : 'ltr';
                description.textContent = summary;
                card.append(description);
            }
            const price = priceFor(offer, unit);
            const priceLabel = doc.createElement('span');
            priceLabel.className = 'price-tag';
            priceLabel.textContent = price === null ? '—' : price + ' ' + unit;
            const button = doc.createElement('button');
            button.type = 'button';
            button.className = 'order-btn';
            button.disabled = price === null;
            button.textContent = (labels[language] || labels.en)[price === null ? 1 : 0];
            button.addEventListener('click', () => onOrder(offer, unit, price));
            card.append(priceLabel, button);
            fragment.append(card);
        }
        preview.replaceChildren(fragment);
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
            onSnapshot(offers);
            paint();
        } catch {
            // A later refresh can recover; checkout still requires a fresh quote.
        } finally {
            requestPending = false;
        }
    }
    void refresh();
    setInterval(refresh, 60_000);
    new MutationObserver(paint).observe(doc.documentElement, {
        attributes: true, attributeFilter: ['lang']
    });
    doc.addEventListener('click', () => setTimeout(paint, 0));
    doc.addEventListener('change', paint);
}
