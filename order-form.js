/**
 * 3Ahub checkout — the website verifies the selected live offer and then hands
 * the customer to the authenticated Telegram bot. No money, customer details,
 * order confirmation, Firebase write or Telegram notification originates here.
 */
(function () {
    if (window.__threeAhubOrderFormInitialized) return;
    window.__threeAhubOrderFormInitialized = true;

    const translations = {
        ar: {
            title: 'متابعة الطلب',
            subtitle: 'راجع العرض والسعر. يتم اختيار طريقة الدفع وإتمام الطلب داخل بوت المتجر على Telegram.',
            submit: 'متابعة الدفع عبر Telegram',
            support: 'ما عندكش Telegram؟ تواصل معنا على WhatsApp.',
            note: 'لن يتم خصم أي مبلغ أو تأكيد طلبك من هذا الموقع.',
            loading: 'جاري التحقق من العرض...',
            changed: 'تغيّر السعر. راجع السعر الجديد ثم أكّد مرة أخرى.',
            unavailable: 'العرض أو طريقة الدفع غير متاحة، أو تعذّر التحقق. حاول مرة أخرى.',
            preview: 'تم التحقق في وضع المعاينة. لم يتم فتح Telegram.',
            select: 'اختر عرضاً متاحاً من كتالوج المتجر أولاً.',
            close: 'إغلاق'
        },
        fr: {
            title: 'Finaliser la commande',
            subtitle: 'Vérifiez votre offre et son prix. Le choix du paiement et la commande se font dans le bot Telegram de la boutique.',
            submit: 'Continuer le paiement sur Telegram',
            support: 'Pas de Telegram ? Contactez-nous sur WhatsApp.',
            note: 'Aucun paiement ni aucune confirmation de commande sur ce site.',
            loading: 'Vérification de l’offre...',
            changed: 'Le prix a changé. Vérifiez le nouveau prix, puis confirmez à nouveau.',
            unavailable: 'Offre, paiement indisponible ou vérification impossible. Réessayez.',
            preview: 'Offre vérifiée en mode aperçu. Telegram n’a pas été ouvert.',
            select: 'Choisissez d’abord une offre disponible dans le catalogue.',
            close: 'Fermer'
        },
        en: {
            title: 'Review your order',
            subtitle: 'Check your selected offer and price. Choose a payment method and complete your order inside the store’s Telegram bot.',
            submit: 'Continue payment on Telegram',
            support: 'No Telegram? Contact us on WhatsApp.',
            note: 'No payment is taken and no order is confirmed on this website.',
            loading: 'Checking the offer...',
            changed: 'The price changed. Review the new price and confirm again.',
            unavailable: 'Offer or payment unavailable, or verification failed. Please try again.',
            preview: 'Offer checked in preview mode. Telegram was not opened.',
            select: 'Please choose an available offer from the store catalog first.',
            close: 'Close'
        }
    };
    const copy = () => translations[document.documentElement.lang] || translations.en;
    let selected = null;
    let pending = false;
    let epoch = 0;
    let message = '';
    let trigger = null;
    let catalogClient = Promise.resolve(null);
    const $ = id => document.getElementById(id);

    function render() {
        if (!$('order-form-modal')) return;
        const t = copy();
        $('order-form-title').textContent = t.title;
        $('order-form-subtitle').textContent = t.subtitle;
        $('close-order-form').setAttribute('aria-label', t.close);
        $('checkout-submit-label').textContent = pending ? t.loading : t.submit;
        $('checkout-continue').disabled = pending || !selected;
        $('checkout-status').textContent = message ? t[message] : '';
        const web = $('checkout-web');
        if (web) {
            web.hidden = !selected || window.MarketCatalogPreviewConfig?.nativeCheckout !== true;
            if (!web.hidden) {
                const lang = document.documentElement.lang;
                web.textContent = {ar: 'الدفع على الموقع', fr: 'Payer sur le site', en: 'Pay on the website'}[lang] || 'Pay on the website';
                web.href = '/native-checkout.html?' + new URLSearchParams({
                    offer: selected.id, currency: selected.currency, lang
                });
                $('checkout-submit-label').textContent = pending ? t.loading : selected.currency === 'DZD' ? t.submit : ({ar: 'الدفع الآلي عبر Telegram', fr: 'Paiement automatique via Telegram', en: 'Automatic payment via Telegram'}[lang] || 'Automatic payment via Telegram');
                $('order-form-subtitle').textContent = {
                    ar: 'راجع العرض والسعر واختر طريقة المتابعة.',
                    fr: 'Vérifiez votre offre et son prix, puis choisissez comment continuer.',
                    en: 'Review the offer and price, then choose how to continue.'
                }[lang] || 'Review the offer and price, then choose how to continue.';
            }
            web.style.display = web.hidden ? 'none' : 'flex';
            $('checkout-note').hidden = !web.hidden;
            $('checkout-note').style.display = web.hidden ? '' : 'none';
        }
        $('checkout-note').textContent = t.note;
        $('checkout-support').textContent = web && !web.hidden ? ({ar:'تحتاج مساعدة؟ تواصل معنا على WhatsApp.',fr:'Besoin d’aide ? Contactez-nous sur WhatsApp.',en:'Need help? Contact us on WhatsApp.'}[document.documentElement.lang] || 'Need help? Contact us on WhatsApp.') : t.support;
        $('summary-product').textContent = selected ? '📦 ' + selected.name : '';
        $('summary-price').textContent = selected ? '💰 ' + selected.price + ' ' + selected.currency : '';
    }

    function closeModal() {
        ++epoch; // A late quote must never open another user's selected offer.
        pending = false;
        selected = null;
        message = '';
        $('order-form-modal')?.classList.remove('show');
        trigger?.focus?.({ preventScroll: true });
        trigger = null;
        render();
    }

    function navigateLegacy(url) {
        // Keep old payment links explicit and testable; no orders are created here.
        if (document.dispatchEvent(new CustomEvent('catalog-legacy-checkout', {
            cancelable: true, detail: { url }
        }))) location.assign(url);
    }
    function previousPaymentSupport() {
        const text = {ar:'مرحباً، أحتاج مساعدة في التحقق من دفعة سابقة.',fr:'Bonjour, j’ai besoin d’aide pour vérifier un ancien paiement.',en:'Hello, I need help verifying a previous payment.'};
        navigateLegacy('https://wa.me/213782125821?text=' + encodeURIComponent(text[document.documentElement.lang] || text.en));
    }
    function openLiveCatalog() {
        if (location.pathname !== '/' && location.pathname !== '/index.html') {
            navigateLegacy('/index.html?legacy-unavailable=1#products');
        } else {
            document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' });
            alert(copy().select);
        }
    }

    function showOrderForm(offer, currency, price) {
        if (!offer || typeof offer.id !== 'string' || !['DZD','USDT'].includes(currency) || price == null) return;
        // A card click is a new selection. Ignore the previous pending quote.
        ++epoch;
        pending = false;
        message = '';
        selected = { id: offer.id, name: String(offer.name || ''), currency, price: String(price) };
        trigger = document.activeElement;
        render();
        $('order-form-modal').classList.add('show');
        $('checkout-continue').focus({ preventScroll: true });
        if (window.MarketCatalogPreviewConfig?.mode === 'production' && window.metaPixel) {
            try {
                window.metaPixel.trackEvent('InitiateCheckout', {
                    content_name: selected.name,
                    content_ids: [selected.id],
                    content_type: 'product',
                    num_items: 1
                });
            } catch {}
        }
    }

    async function handleOrderSubmit(e) {
        e.preventDefault();
        if (!selected || pending) return;
        const request = ++epoch;
        const offer = { ...selected };
        pending = true;
        message = '';
        render();

        let result;
        try {
            const client = await catalogClient;
            result = client ? await client.checkout({
                offerId: offer.id, currency: offer.currency, shownPrice: offer.price
            }) : { status: 'unavailable' };
        } catch {
            result = { status: 'unavailable' };
        }
        // User closed the modal or selected another product while we waited.
        if (request !== epoch || !selected) return;
        pending = false;
        if (result.status === 'changed') {
            selected.price = result.price;
            message = 'changed';
            render();
            return; // A changed price always requires a second explicit click.
        }
        if (result.status !== 'ok') {
            message = 'unavailable';
            render();
            return;
        }
        if (window.MarketCatalogPreviewConfig?.mode !== 'production') {
            message = 'preview';
            render();
            e.target.dispatchEvent(new CustomEvent('catalog-preview-confirmed', {
                bubbles: true, detail: { offerId: offer.id, price: result.price, currency: offer.currency }
            }));
            return;
        }

        // The canonical deep-link was verified by the currency-specific quote.
        // Same-tab navigation works on mobile after an asynchronous request.
        // No fake receipt / order / payment success is displayed.
        message = '';
        render();
        const navigate = e.target.dispatchEvent(new CustomEvent('catalog-checkout-handoff', {
            bubbles: true, cancelable: true,
            detail: { offerId: offer.id, currency: offer.currency, price: result.price, checkoutUrl: result.checkoutUrl }
        }));
        // A page integration (or a test) may consume the handoff event.
        if (!navigate) return;
        try { window.location.assign(result.checkoutUrl); }
        catch {
            pending = false;
            message = 'unavailable';
            render();
        }
    }

    function mount() {
        document.body.insertAdjacentHTML('beforeend', `
            <div id="order-form-modal" class="custom-modal" role="dialog" aria-modal="true" aria-labelledby="order-form-title">
                <div class="modal-overlay"></div>
                <div class="modal-content glass-effect">
                    <button type="button" class="modal-close" id="close-order-form">&times;</button>
                    <div class="modal-header">
                        <h2 id="order-form-title"></h2>
                        <p id="order-form-subtitle"></p>
                    </div>
                    <div id="product-summary" class="product-summary">
                        <span id="summary-product"></span>
                        <span id="summary-price" class="summary-price"></span>
                    </div>
                    <a id="checkout-web" class="submit-order-btn" hidden style="text-decoration:none;justify-content:center;margin-bottom:12px;" href=""></a>
                    <form id="order-info-form">
                        <p id="checkout-status" role="status" aria-live="polite" style="color:#ffd56f; margin:0 0 12px; line-height:1.5"></p>
                        <button type="submit" class="submit-order-btn" id="checkout-continue">
                            <span id="checkout-submit-label"></span>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                        </button>
                    </form>
                    <p class="modal-footer-text" id="checkout-note"></p>
                    <p style="text-align:center; margin:15px 0 3px; font-size:.85rem;">
                        <span id="checkout-support-label"></span>
                        <a id="checkout-support" href="https://wa.me/213782125821" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline"></a>
                        <span aria-hidden="true"> · </span>
                        <a id="checkout-telegram-support" href="https://t.me/Redikma2" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline">Telegram</a>
                    </p>
                </div>
            </div>
        `);
        $('close-order-form').addEventListener('click', closeModal);
        $('order-info-form').addEventListener('submit', handleOrderSubmit);
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && selected) closeModal();
        });
        // Native browser back/forward may restore the page from bfcache.
        window.addEventListener('pageshow', e => {
            if (e.persisted && selected) {
                ++epoch;
                pending = false;
                render();
            }
        });
        new MutationObserver(render).observe(document.documentElement, {
            attributes: true, attributeFilter: ['lang']
        });
        render();
        if (!window.MarketCatalogPreviewConfig) return;
        catalogClient = import('./catalog-preview.mjs?v=checkout-handoff-v1').then(module => {
            const config = window.MarketCatalogPreviewConfig;
            const client = module.createPreview(config);
            const currencyPicker = $('catalog-currency');
            let storage;
            try { storage = window.localStorage; } catch {}
            const currency = module.createCatalogCurrency({
                storage,
                onChange(value) {
                    if (currencyPicker) currencyPicker.value = value;
                    document.dispatchEvent(new Event('catalog-currency-change'));
                }
            });
            if (currencyPicker) {
                currencyPicker.value = currency.get();
                currencyPicker.parentElement.hidden = false;
                currencyPicker.addEventListener('change', () => currency.select(currencyPicker.value));
            }
            const updateCurrencyLabel = () => {
                const labels = {fr: 'Devise', ar: 'العملة', en: 'Currency'};
                currencyPicker?.setAttribute('aria-label', labels[document.documentElement.lang] || labels.en);
            };
            updateCurrencyLabel();
            const regionReady = currency.detect();
            const renderHero = module.mountCatalogHero(document, currency.get);
            new MutationObserver(updateCurrencyLabel).observe(document.documentElement, {
                attributes: true, attributeFilter: ['lang']
            });
            module.mountDigitalCatalog({
                client: {
                    async list() {
                        const [offers] = await Promise.all([client.list(), regionReady]);
                        return offers;
                    }
                },
                root: document,
                metadata: config.metadata || {},
                currency: currency.get,
                onSnapshot: renderHero,
                onOrder: showOrderForm
            });
            return client;
        }).catch(() => null);
    }

    // Legacy payment buttons cannot open stale instructions or submit old
    // prices. Keep ordinary support and wholesale-contact links working.
    const orderNames = [
        'orderProduct','orderAdobe','orderChatGPT','orderCapcut','orderGamma','orderNetflix',
        'orderCanva','orderGemini','orderYouTube','orderDuolingo','orderDuolingoYear','orderHma',
        'orderCursor','orderScispace','orderLovable','orderPerplexity','orderClaude','orderGrok',
        'openPaymentModal','openBaridiMobModal','openCryptoModal','openRedotPayModal'
    ];
    const previousPaymentNames = ['confirmPayment','confirmBaridiMobPayment','confirmCryptoPayment','confirmRedotPayPayment'];
    window.orderProduct = openLiveCatalog;
    for (const name of orderNames) if (typeof window[name] === 'function') window[name] = openLiveCatalog;
    for (const name of previousPaymentNames) if (typeof window[name] === 'function') window[name] = previousPaymentSupport;
    const orderAction = new RegExp('(?:^|[^A-Za-z0-9_])(?:' + orderNames.join('|') + ')\\s*\\(');
    const previousPaymentAction = new RegExp('(?:^|[^A-Za-z0-9_])(?:' + previousPaymentNames.join('|') + ')\\s*\\(');
    document.addEventListener('click', e => {
        const button = e.target.closest?.('button, a, [onclick], .payment-card, .trw-pay-btn, .pay-icon, .confirm-payment-btn');
        if (!button || button.disabled || button.closest('.catalog-preview-grid')) return;
        const action = button.getAttribute('onclick') || '';
        const existingPayment = previousPaymentAction.test(action) || button.matches('.confirm-payment-btn');
        const knownOrder = orderAction.test(action);
        const productButton = button.matches('.order-btn, .mobile-expand-actions button') && button.dataset.product && !action &&
            (button.tagName !== 'A' || !button.getAttribute('href') || button.getAttribute('href') === '#');
        const legacy = !window.MarketCatalogPreviewConfig;
        const isPaymentCard = legacy && button.matches('.payment-card, .trw-pay-btn, .pay-icon');
        const isWhatsApp = button.tagName === 'A' && button.href.startsWith('https://wa.me/');
        const oldPurchaseLink = legacy && isWhatsApp &&
            !/wholesale|support|contact/i.test(button.dataset.i18n || '') &&
            !/['"]Contact['"]/.test(action) && (
                button.matches('#main-cta-btn, #top-order-btn, #pixel-order-btn, #whatsapp-link, #order-btn-main') ||
                /InitiateCheckout|['"]Lead['"]/.test(action) || button.matches('.trw-cta, .cta-button')
            );
        if (!existingPayment && !knownOrder && !productButton && !isPaymentCard && !oldPurchaseLink) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (existingPayment) previousPaymentSupport();
        else openLiveCatalog();
    }, true);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
    else mount();
})();
