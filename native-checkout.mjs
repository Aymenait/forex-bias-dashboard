import {createCheckoutApi} from './native-checkout-api.mjs';
import {checkoutMethodName, createLiveCheckout} from './native-checkout-live.mjs';
import {createPreview, priceFor, createCatalogCurrency} from './catalog-preview.mjs';
import {guide} from './checkout-payment-guide.mjs';

export const methods = {DZD: ['BaridiMob'], USDT: ['Binance Pay', 'USDT']};
const maxReceipt = 2 * 1024 * 1024;

export function createMockCheckout({quote, enabled = methods, makeKey = () => crypto.randomUUID()} = {}) {
    const orders = new Map();
    const attempts = new Map();
    function lookup(key) {
        const order = orders.get(key);
        if (!order) throw new Error('missing');
        return order;
    }
    return {
        methodsFor(currency) { return enabled[currency] || []; },
        async create({offer, currency, price, method, attempt}) {
            if (!this.methodsFor(currency).includes(method)) throw new Error('unavailable');
            if (attempts.has(attempt)) return {...attempts.get(attempt)};
            const result = await quote({offerId: offer.id, currency, shownPrice: price, name: offer.name, path: '/'});
            if (result.status === 'network') throw new Error('network');
            if (result.status !== 'ok') return result;
            if (attempts.has(attempt)) return {...attempts.get(attempt)};
            const key = makeKey();
            const order = {reference: 'DEMO-' + (orders.size + 1), key, price: result.price,
                currency, method, state: 'pending', submitted: false};
            orders.set(key, order);
            attempts.set(attempt, order);
            return {...order};
        },
        async status(key) { return {...lookup(key)}; },
        async submit(key, {proof, receipt}) {
            const order = lookup(key);
            if ((!proof && !receipt) || proof.length > 160 || (receipt && (receipt.size > maxReceipt ||
                !['image/png', 'image/jpeg', 'application/pdf'].includes(receipt.type)))) throw new Error('invalid');
            if (order.state !== 'pending') throw new Error('invalid');
            order.submitted = true;
            return {...order};
        }
    };
}

const copy = {
    fr: ['Paiement','Prototype · Aucun paiement réel. Les méthodes sont simulées.','Offre','Devise','Mode de paiement','Créer la référence','Référence de paiement','Justificatif (2 Mo max.)','Envoyer le justificatif','Actualiser','Clé de suivi','Retrouver ma commande','En attente','Vérifié','Livré','Prix modifié. Vérifiez le montant et confirmez de nouveau.','Offre ou mode de paiement indisponible.','Clé inconnue ou expirée.','Ajoutez une référence ou un justificatif valide.','Simulation : ne transférez aucun fonds. Conservez votre clé de suivi.','Justificatif reçu, en attente de vérification.'],
    ar: ['الدفع','نموذج تجريبي · طرق الدفع محاكاة، ولا توجد معاملات حقيقية.','العرض','العملة','طريقة الدفع','إنشاء مرجع','مرجع الدفع','إيصال (حتى ٢ ميغابايت)','إرسال الإثبات','تحديث','مفتاح متابعة الطلب','استرجاع الطلب','قيد الانتظار','تم التحقق','تم التسليم','تغير السعر. راجع المبلغ وأكّد مرة أخرى.','العرض أو طريقة الدفع غير متاحين.','المفتاح غير معروف أو منتهي الصلاحية.','أضف مرجعًا أو إيصالًا صالحًا.','محاكاة: لا تحوّل أي أموال. احتفظ بمفتاح المتابعة.','تم استلام الإثبات وهو قيد المراجعة.'],
    en: ['Checkout','Prototype · Payment methods are simulated. No real payments.','Offer','Currency','Payment method','Create reference','Payment reference','Receipt (2 MB max.)','Submit proof','Refresh status','Order access key','Recover order','Pending','Verified','Delivered','Price changed. Review the amount and confirm again.','Offer or payment method unavailable.','Access key unknown or expired.','Enter a reference or attach a valid receipt.','Simulation: do not transfer funds. Keep your order access key.','Proof received and awaiting verification.']
};
const feedback = {
    fr: ['Chargement du catalogue…', 'Requête en cours…', 'Connexion interrompue. Réessayez.', 'Recharger le catalogue', 'Les clés de démonstration fonctionnent dans cet onglet jusqu’au rechargement.'],
    ar: ['جارٍ تحميل الكتالوج…', 'الطلب قيد التنفيذ…', 'تعذّر الاتصال. حاول مرة أخرى.', 'إعادة تحميل الكتالوج', 'تعمل مفاتيح المحاكاة في هذه الصفحة حتى إعادة تحميلها.'],
    en: ['Loading offers…', 'Request in progress…', 'Connection interrupted. Try again.', 'Reload offers', 'Demo keys work in this tab until you reload.']
};
const networkLabels = ['loading', 'busy', 'network', 'retry', 'demoRecovery'];
const labels = 'title demo offer currency method create proof receipt send refresh key recover pending verified delivered changed unavailable missing invalid instructions submitted'.split(' ');

const liveLabels = 'review rejected expired payer reference privateRecovery customerInput sendInput binance txid destination expiry proofError newOrder manualCheck chainCheck autoCheck telegram support supportPrivacy'.split(' ');
const liveCopy = {
    fr: ['En cours de vérification', 'Preuve refusée', 'Commande expirée', 'Identifiant du payeur Binance (requis pour la vérification automatique)', 'Référence de commande', 'Conservez votre référence et votre clé en privé pour retrouver la commande.', 'Information requise pour la livraison', 'Envoyer', 'Order ID Binance Pay', 'Identifiant de transaction (TxID)', 'Destinataire', 'Expire le', 'Le serveur n’a pas accepté cette opération. Actualisez la commande avant de réessayer.', 'Nouvelle commande', 'Votre reçu sera vérifié manuellement sur le site.', 'Votre transaction sera vérifiée manuellement sur le site. Telegram propose aussi une vérification automatique pour cette offre.', 'Binance Pay est vérifié automatiquement si les données correspondent. Sinon, le paiement est examiné manuellement.', 'Continuer sur Telegram (facultatif)', 'Besoin d’aide ?', 'Pour le suivi, communiquez votre référence de commande et gardez votre clé privée.'],
    ar: ['قيد المراجعة', 'رُفض الإثبات', 'انتهت صلاحية الطلب', 'معرّف الدافع في Binance (مطلوب للتحقق التلقائي)', 'مرجع الطلب', 'احتفظ بمرجع الطلب ومفتاحه بشكل خاص لاسترجاعه.', 'معلومات مطلوبة للتسليم', 'إرسال', 'رقم طلب Binance Pay', 'معرّف المعاملة (TxID)', 'المستفيد', 'ينتهي في', 'لم يقبل الخادم العملية. حدّث الطلب قبل المحاولة مرة أخرى.', 'طلب جديد', 'ستتم مراجعة إيصالك يدويًا على الموقع.', 'ستتم مراجعة معاملتك يدويًا على الموقع. يتوفر أيضًا التحقق التلقائي لهذا العرض عبر Telegram.', 'يتم التحقق من Binance Pay تلقائيًا عند تطابق البيانات. وفي الحالات الأخرى تتم المراجعة يدويًا.', 'المتابعة عبر Telegram (اختياري)', 'تحتاج مساعدة؟', 'لمتابعة الطلب، شارك مرجع الطلب واحتفظ بمفتاح الاسترجاع لنفسك.'],
    en: ['Under review', 'Proof rejected', 'Order expired', 'Binance payer ID (required for automatic verification)', 'Order reference', 'Keep the order reference and access key private so you can recover your order.', 'Information required for delivery', 'Send', 'Binance Pay Order ID', 'Transaction ID (TxID)', 'Recipient', 'Expires', 'The server rejected this operation. Refresh your order before retrying.', 'New order', 'Your receipt will be reviewed manually on this website.', 'Your transaction will be reviewed manually on this website. Telegram also offers automatic verification for this offer.', 'Binance Pay is verified automatically when the payment details match. Otherwise, it is reviewed manually.', 'Continue on Telegram (optional)', 'Need help?', 'For order support, share your order reference and keep your access key private.']
};
export async function mount(doc, catalog, service) {
    const get = id => doc.getElementById(id);
    const form = get('checkout');
    const {offer, currency, method} = form.elements;
    const message = get('status');
    let offers = new Map();
    let currentOrder;
    let revisedPrice;
    let attempt;
    let status;
    let busy = false;
    const live = Boolean(service.quote);
    let serverQuote;
    let revisedTelegramPrice;
    let quoteSequence = 0;
    get('demo').hidden = live;
    get('reference-label').hidden = !live;
    get('recover').elements.reference.required = live;
    if (!live) get('recovery-help').dataset.copy = 'demoRecovery';
    const t = key => copy[get('lang').value][labels.indexOf(key)] ??
        feedback[get('lang').value][networkLabels.indexOf(key)] ??
        liveCopy[get('lang').value][liveLabels.indexOf(key)];
    const guideText = () => guide[get('lang').value];
    function renderGuide(method, state, network) {
        const type = method === 'binance_pay' ? 'binance' :
            method === 'baridimob' ? 'baridi' : method.startsWith('usdt_') ? 'chain' : '';
        const panel = get('payment-guide');
        panel.hidden = !live || state !== 'pending' || !type;
        if (panel.hidden) return;
        const content = guideText();
        get('guide-method').textContent = type === 'binance'
            ? 'Pay → Send → USDT → Send to Binance users' : checkoutMethodName(method);
        get('guide-recipient-title').textContent = type === 'binance' ? 'Binance ID' : t('destination');
        get('guide-amount-title').textContent = type === 'binance' ? 'Payee will Receive' : content.amount;
        get('guide-demo-amount').textContent = type === 'baridi' ? '1 500 DZD' : '5.00 USDT';
        get('guide-send').textContent = type === 'baridi' ? content.transfer :
            type === 'binance' ? 'Send' : content.send;
        get('payment-steps').replaceChildren(...content[type].map(text => {
            const step = doc.createElement('li');
            step.textContent = text;
            return step;
        }));
        const [title, ...examples] = content.examples[type];
        const heading = doc.createElement('strong');
        heading.textContent = title;
        const rows = examples.map((text, index) => {
            const row = doc.createElement('p');
            if (type !== 'chain' || index !== 0) {
                row.className = 'guide-target';
                const pointer = doc.createElement('span');
                pointer.className = 'guide-pointer';
                pointer.setAttribute('aria-hidden', 'true');
                row.append(pointer);
            }
            const label = doc.createElement('bdi');
            label.textContent = type === 'chain' && index === 0 && network
                ? content.network + ' · ' + network : text;
            row.append(label);
            return row;
        });
        get('guide-rows').replaceChildren(heading, ...rows);
    }
    const say = key => { status = key; message.textContent = key ? t(key) : ''; };
    const selected = () => offers.get(offer.value);
    const price = () => live ? serverQuote?.amount : revisedPrice === undefined ? priceFor(selected(), currency.value) : revisedPrice;
    function methodReview(id) {
        if (id === 'baridimob') return t('manualCheck');
        if (id.startsWith('usdt_')) return t('chainCheck');
        if (id === 'binance_pay') return t('autoCheck');
        return '';
    }
    const telegramPrice = () => revisedTelegramPrice || price() || priceFor(selected(), currency.value);
    const telegram = get('telegram-option');
    const updatePrice = () => {
        const review = live ? methodReview(method.value) : '';
        get('method-review').textContent = review;
        get('method-review').hidden = !review;
        telegram.hidden = !live || !catalog.checkout || !telegramPrice();
        telegram.disabled = busy || telegram.hidden;
        const displayedPrice = live && catalog.checkout ? telegramPrice() : price();
        get('price').textContent = displayedPrice ? displayedPrice + ' ' + currency.value : t('unavailable');
        form.querySelector('button').disabled = busy || !price() || !method.value || Boolean(revisedTelegramPrice && String(price()) !== String(revisedTelegramPrice));
    };
    function renderOrder() {
        if (!currentOrder) return;
        const {reference, price, currency, method, state, submitted, instructions,
            expiresAt, delivery, needsInput, inputLabel, inputInstructions} = currentOrder;
        get('order').hidden = false;
        form.hidden = live;
        get('new-order').hidden = !live || !['delivered', 'expired', 'rejected'].includes(state);
        const receiptOnly = live && method === 'baridimob';
        get('payment-ref-label').hidden = receiptOnly;
        get('receipt-label').hidden = live && !receiptOnly;
        get('proof').elements.proof.required = live && !receiptOnly;
        get('proof').elements.receipt.required = receiptOnly;
        get('proof').hidden = state !== 'pending' || (!live && submitted);
        get('proof-label').textContent = t(method === 'binance_pay' ? 'binance' :
            method.startsWith('usdt_') ? 'txid' : 'proof');
        get('payer-label').hidden = method !== 'binance_pay';
        get('customer-input').hidden = !needsInput;
        get('input-label').textContent = inputLabel || t('customerInput');
        get('input-instructions').textContent = inputInstructions || '';
        get('order-state').textContent = t(state);
        get('order-amount').textContent = price + ' ' + currency;
        get('recipient-row').hidden = !instructions?.destination || state !== 'pending';
        get('order-recipient').textContent = instructions?.destination || '';
        get('details').textContent = [t('reference') + ' · ' + reference, checkoutMethodName(method),
            submitted && state === 'pending' ? t('submitted') : '',
            live ? '' : t('instructions'),
            instructions?.network, instructions?.beneficiary_name,
            state === 'pending' && live ? methodReview(method) : '',
            state === 'pending' && expiresAt ? t('expiry') + ' · ' +
                new Date(expiresAt * 1000).toLocaleString(get('lang').value) : '',
            delivery].filter(Boolean).join('\n');
        renderGuide(method, state, instructions?.network);
    }
    function translate() {
        doc.documentElement.lang = get('lang').value;
        doc.documentElement.dir = get('lang').value === 'ar' ? 'rtl' : 'ltr';
        for (const element of doc.querySelectorAll('[data-copy]')) element.textContent = t(element.dataset.copy);
        const content = guideText();
        for (const [id, key] of Object.entries({
            'amount-title': 'amount', 'copy-amount': 'copy', 'copy-recipient': 'copy',
            'copy-order-key': 'copyKey', 'recovery-title': 'recovery',
            'guide-title': 'how', 'guide-example': 'example', 'payer-copy': 'payer'
        })) get(id).textContent = content[key];
        say(status);
        updatePrice();
        renderOrder();
    }
    function renderMethods() {
        const previous = method.value;
        method.replaceChildren(...service.methodsFor(currency.value, serverQuote).map(name =>
            new Option(checkoutMethodName(name), name)));
        if ([...method.options].some(option => option.value === previous)) method.value = previous;
        revisedPrice = undefined;
        attempt = undefined;
        updatePrice();
    }
    async function updateSelection() {
        const sequence = ++quoteSequence;
        serverQuote = undefined;
        revisedTelegramPrice = undefined;
        renderMethods();
        if (!live || !offer.value) return;
        say('loading');
        try {
            const quote = await service.quote(offer.value, currency.value);
            if (sequence !== quoteSequence) return;
            if (quote.id !== offer.value || quote.currency !== currency.value) throw Error('unavailable');
            serverQuote = quote;
            renderMethods();
            say(method.value ? undefined : 'unavailable');
        } catch (error) {
            if (sequence === quoteSequence) say(error.message === 'unavailable' ? 'unavailable' : 'network');
        }
    }
    async function run(button, action) {
        if (busy || button.disabled) return;
        busy = true;
        const controls = [...doc.querySelectorAll('main button, main input, #checkout select')];
        controls.forEach(control => { control.disabled = true; });
        button.setAttribute('aria-busy', 'true');
        say('busy');
        try {
            await action();
            if (status === 'busy') say();
        }
        catch (error) {
            say(error.message === 'not_found' ? 'missing' : error.httpStatus && error.httpStatus < 500 ?
                'proofError' : ['missing', 'invalid', 'unavailable'].includes(error.message) ? error.message : 'network');
        }
        finally {
            controls.forEach(control => { control.disabled = false; });
            busy = false;
            button.removeAttribute('aria-busy');
            updatePrice();
        }
    }
    const entry = new URLSearchParams(location.search);
    const language = entry.get('lang') || localStorage.getItem('language');
    get('lang').value = Object.hasOwn(copy, language) ? language : 'fr';
    get('lang').onchange = translate;
    for (const [id, value] of [
        ['copy-amount', () => String(currentOrder.price)],
        ['copy-recipient', () => currentOrder.instructions?.destination],
        ['copy-order-key', () => currentOrder.key]
    ]) {
        get(id).onclick = async () => {
            try {
                await navigator.clipboard.writeText(value());
                get('copy-status').textContent = guideText().copied;
            } catch {
                get('copy-status').textContent = guideText().copyFailed;
            }
        };
    }
    const selection = createCatalogCurrency({storage: localStorage, onChange(unit) {
        currency.value = unit;
        updateSelection();
    }});
    if (['DZD', 'USDT'].includes(entry.get('currency'))) selection.select(entry.get('currency'));
    currency.value = selection.get();
    currency.onchange = () => { selection.select(currency.value); updateSelection(); };
    offer.onchange = updateSelection;
    method.onchange = () => { attempt = undefined; updatePrice(); };
    telegram.onclick = () => run(telegram, async () => {
        if (currentOrder || !selected()) return;
        const result = await catalog.checkout({
            offerId: selected().id, currency: currency.value, shownPrice: telegramPrice()
        });
        if (result.status === 'ok') {
            location.assign(result.checkoutUrl);
        } else if (result.status === 'changed') {
            await updateSelection();
            revisedTelegramPrice = result.price;
            say('changed');
        } else {
            say('unavailable');
        }
    });
    form.onsubmit = event => {
        event.preventDefault();
        run(form.querySelector('button'), async () => {
            const result = await service.create({offer: selected(), currency: currency.value,
                method: method.value, price: price(), quote: serverQuote, attempt: attempt ??= crypto.randomUUID()});
            if (result.status === 'changed') {
                if (live) {
                    serverQuote = result.quote;
                    renderMethods();
                }
                revisedPrice = result.price;
                attempt = undefined;
                say('changed');
            } else if (result.status === 'unavailable') {
                revisedPrice = null;
                say('unavailable');
            } else {
                currentOrder = result;
                renderOrder();
            }
        });
    };
    const proofForm = get('proof');
    proofForm.onsubmit = event => {
        event.preventDefault();
        run(proofForm.querySelector('button'), async () => {
            currentOrder = await service.submit(currentOrder.key, {
                reference: currentOrder.reference, method: currentOrder.method, proof: proofForm.elements.proof.value.trim(),
                payerHint: proofForm.elements.payer.value.trim(), receipt: proofForm.elements.receipt.files[0]});
            proofForm.reset();
            renderOrder();
        });
    };
    get('new-order').onclick = () => {
        if (busy) return;
        service.reset();
        currentOrder = undefined;
        proofForm.reset();
        get('customer-input').reset();
        get('details').textContent = '';
        get('copy-status').textContent = '';
        get('order-private').open = false;
        get('order').hidden = true;
        form.hidden = false;
        offer.focus();
        void updateSelection();
    };
    get('refresh').onclick = () => run(get('refresh'), async () => {
        currentOrder = await service.status(currentOrder.key, currentOrder.reference);
        renderOrder();
    });
    const recovery = get('recover');
    recovery.onsubmit = event => {
        event.preventDefault();
        run(recovery.querySelector('button'), async () => {
            currentOrder = await service.status(recovery.elements.key.value.trim(),
                recovery.elements.reference.value.trim());
            recovery.reset();
            get('recovery').open = false;
            renderOrder();
        });
    };
    const customerInput = get('customer-input');
    customerInput.onsubmit = event => {
        event.preventDefault();
        run(customerInput.querySelector('button'), async () => {
            currentOrder = await service.submitInput(currentOrder.key, currentOrder.reference,
                customerInput.elements.value.value.trim());
            customerInput.reset();
            renderOrder();
        });
    };
    let loaded = false;
    async function loadOffers() {
        say('loading');
        get('retry').hidden = true;
        try {
            offers = await catalog.list();
            offer.replaceChildren(...Array.from(offers.values()).filter(item => item.in_stock)
                .map(item => new Option(item.name, item.id)));
            if (offers.get(entry.get('offer'))?.in_stock && !loaded) offer.value = entry.get('offer');
            loaded = true;
            await updateSelection();
            if (!offer.value) say('unavailable');
            else if (!live) say();
        } catch {
            get('retry').hidden = false;
            say('network');
        }
    }
    get('retry').onclick = () => run(get('retry'), loadOffers);
    updateSelection();
    translate();
    await loadOffers();
    await selection.detect();
}

if (typeof document !== 'undefined') {
    const catalog = createPreview({base: 'https://threeadigi-bot.onrender.com', bindings: [], reportNetworkErrors: true});
    const demo = ['localhost', '127.0.0.1'].includes(location.hostname) &&
        new URLSearchParams(location.search).get('demo') === '1';
    mount(document, catalog, demo ? createMockCheckout({quote: catalog.check}) :
        createLiveCheckout(createCheckoutApi('https://threeadigi-bot.onrender.com')));
}
