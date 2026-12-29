import {createPreview, priceFor, createCatalogCurrency} from './catalog-preview.mjs';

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
    fr: ['Paiement','Prototype · Aucun paiement réel. Les méthodes sont simulées.','Offre','Devise','Mode de paiement','Créer la référence','Référence de paiement','Justificatif (facultatif, 2 Mo max.)','Envoyer le justificatif','Actualiser','Clé de suivi','Retrouver ma commande','En attente','Vérifié','Livré','Prix modifié. Vérifiez le montant et confirmez de nouveau.','Offre ou mode de paiement indisponible.','Clé inconnue ou expirée.','Ajoutez une référence ou un justificatif valide.','Simulation : ne transférez aucun fonds. Conservez votre clé de suivi.','Justificatif reçu, en attente de vérification.'],
    ar: ['الدفع','نموذج تجريبي · طرق الدفع محاكاة، ولا توجد معاملات حقيقية.','العرض','العملة','طريقة الدفع','إنشاء مرجع','مرجع الدفع','إيصال اختياري (حتى ٢ ميغابايت)','إرسال الإثبات','تحديث','مفتاح متابعة الطلب','استرجاع الطلب','قيد الانتظار','تم التحقق','تم التسليم','تغير السعر. راجع المبلغ وأكّد مرة أخرى.','العرض أو طريقة الدفع غير متاحين.','المفتاح غير معروف أو منتهي الصلاحية.','أضف مرجعًا أو إيصالًا صالحًا.','محاكاة: لا تحوّل أي أموال. احتفظ بمفتاح المتابعة.','تم استلام الإثبات وهو قيد المراجعة.'],
    en: ['Checkout','Prototype · Payment methods are simulated. No real payments.','Offer','Currency','Payment method','Create reference','Payment reference','Receipt (optional, 2 MB max.)','Submit proof','Refresh status','Order access key','Recover order','Pending','Verified','Delivered','Price changed. Review the amount and confirm again.','Offer or payment method unavailable.','Access key unknown or expired.','Enter a reference or attach a valid receipt.','Simulation: do not transfer funds. Keep your order access key.','Proof received and awaiting verification.']
};
const feedback = {
    fr: ['Chargement du catalogue…', 'Requête en cours…', 'Connexion interrompue. Réessayez.', 'Recharger le catalogue', 'Les clés de démonstration fonctionnent dans cet onglet jusqu’au rechargement.'],
    ar: ['جارٍ تحميل الكتالوج…', 'الطلب قيد التنفيذ…', 'تعذّر الاتصال. حاول مرة أخرى.', 'إعادة تحميل الكتالوج', 'تعمل مفاتيح المحاكاة في هذه الصفحة حتى إعادة تحميلها.'],
    en: ['Loading offers…', 'Request in progress…', 'Connection interrupted. Try again.', 'Reload offers', 'Demo keys work in this tab until you reload.']
};
const networkLabels = ['loading', 'busy', 'network', 'retry', 'demoRecovery'];
const labels = 'title demo offer currency method create proof receipt send refresh key recover pending verified delivered changed unavailable missing invalid instructions submitted'.split(' ');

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
    const t = key => copy[get('lang').value][labels.indexOf(key)] ??
        feedback[get('lang').value][networkLabels.indexOf(key)];
    const say = key => { status = key; message.textContent = key ? t(key) : ''; };
    const selected = () => offers.get(offer.value);
    const price = () => revisedPrice === undefined ? priceFor(selected(), currency.value) : revisedPrice;
    const updatePrice = () => {
        get('price').textContent = price() ? price() + ' ' + currency.value : t('unavailable');
        form.querySelector('button').disabled = busy || !price() || !method.value;
    };
    function renderOrder() {
        if (!currentOrder) return;
        const {reference, price, currency, method, state, key, submitted} = currentOrder;
        get('order').hidden = false;
        get('proof').hidden = state !== 'pending' || submitted;
        get('details').textContent = [reference, price + ' ' + currency, method, t(state),
            submitted && state === 'pending' ? t('submitted') : '', t('instructions'),
            t('key') + ' · ' + key].filter(Boolean).join('\n');
    }
    function translate() {
        doc.documentElement.lang = get('lang').value;
        doc.documentElement.dir = get('lang').value === 'ar' ? 'rtl' : 'ltr';
        for (const element of doc.querySelectorAll('[data-copy]')) element.textContent = t(element.dataset.copy);
        say(status);
        updatePrice();
        renderOrder();
    }
    function updateSelection() {
        const previous = method.value;
        method.replaceChildren(...service.methodsFor(currency.value).map(name => new Option(name, name)));
        if ([...method.options].some(option => option.value === previous)) method.value = previous;
        revisedPrice = undefined;
        attempt = undefined;
        updatePrice();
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
        catch (error) { say(['missing', 'invalid', 'unavailable'].includes(error.message) ? error.message : 'network'); }
        finally {
            controls.forEach(control => { control.disabled = false; });
            busy = false;
            button.removeAttribute('aria-busy');
            updatePrice();
        }
    }
    get('lang').value = copy[localStorage.getItem('language')] ? localStorage.getItem('language') : 'fr';
    get('lang').onchange = translate;
    const selection = createCatalogCurrency({storage: localStorage, onChange(unit) {
        currency.value = unit;
        updateSelection();
    }});
    currency.value = selection.get();
    currency.onchange = () => { selection.select(currency.value); updateSelection(); };
    offer.onchange = updateSelection;
    method.onchange = () => { attempt = undefined; updatePrice(); };
    form.onsubmit = event => {
        event.preventDefault();
        run(form.querySelector('button'), async () => {
            const result = await service.create({offer: selected(), currency: currency.value,
                method: method.value, price: price(), attempt: attempt ??= crypto.randomUUID()});
            if (result.status === 'changed') {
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
                proof: proofForm.elements.proof.value.trim(), receipt: proofForm.elements.receipt.files[0]});
            proofForm.reset();
            renderOrder();
        });
    };
    get('refresh').onclick = () => run(get('refresh'), async () => {
        currentOrder = await service.status(currentOrder.key);
        renderOrder();
    });
    const recovery = get('recover');
    recovery.onsubmit = event => {
        event.preventDefault();
        run(recovery.querySelector('button'), async () => {
            currentOrder = await service.status(recovery.elements.key.value.trim());
            recovery.reset();
            renderOrder();
        });
    };
    async function loadOffers() {
        say('loading');
        get('retry').hidden = true;
        try {
            offers = await catalog.list();
            offer.replaceChildren(...Array.from(offers.values()).filter(item => item.in_stock)
                .map(item => new Option(item.name, item.id)));
            updateSelection();
            say(offers.size ? undefined : 'unavailable');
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
    mount(document, catalog, createMockCheckout({quote: catalog.check}));
}
