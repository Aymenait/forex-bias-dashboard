import test from 'node:test';

test('public catalog links require structured labels and clean HTTPS URLs', async () => {
    const {catalogLinks} = await import('./catalog-preview.mjs');
    const url = 'https://service.example/activate';
    const labels = {ar: 'التفعيل', fr: 'Activer', en: 'Activate'};
    const website_links = [
        {url, labels}, ...['?token=x', '#token', '/../other'].map(suffix => ({url: url + suffix, labels})),
        {url: 'javascript:alert(1)', labels}, {url: 'https://service.example:443/activate', labels},
        {url: 'https://user@service.example/activate', labels}
    ];
    for (const language of Object.keys(labels)) {
        assert.deepEqual(catalogLinks({website_links}, language), [{url, label: labels[language]}]);
    }
    assert.deepEqual(catalogLinks({website_details: {en: url}}, 'en'), []);
});
import assert from 'node:assert/strict';
import { createPreview, renderPreview } from './catalog-preview.mjs';

const offer = { id: 'test-month', in_stock: true, price_dzd: 1200, price_usdt: '4.50' };
const request = { path: '/', name: 'Synthetic monthly plan', currency: 'DZD', shownPrice: 1000 };

function fixture(quote = offer) {
    return createPreview({
        base: 'https://catalog.example.test',
        bindings: [{ path: request.path, name: request.name, id: offer.id }],
        async fetcher(url, options) {
            assert.equal(options.credentials, 'omit');
            if (url.pathname.endsWith('/quote')) {
                assert.equal(options.cache, 'no-store');
                assert.equal(url.searchParams.get('id'), offer.id);
                return { ok: quote !== null, json: async () => quote };
            }
            assert.equal(url.pathname, '/api/catalog/v1');
            return { ok: true, json: async () => ({ version: 1, products: [offer] }) };
        }
    });
}

test('render uses matching offer IDs only', async () => {
    const prices = [offer.id, 'unmapped'].map(id => ({ dataset: { catalogOffer: id } }));
    await renderPreview(fixture(), { querySelectorAll: () => prices });
    assert.deepEqual(prices.map(el => el.textContent), ['1,200 DZD', '—']);
});

test('changed price requires confirmation with current quote', async () => {
    const client = fixture();
    assert.deepEqual(await client.check(request), { status: 'changed', price: '1200' });
    assert.deepEqual(await client.check({ ...request, shownPrice: 1200 }), {
        status: 'ok', price: '1200'
    });
});

test('fails closed for unmatched, unavailable, wrong ID, and USD', async () => {
    const cases = [
        [offer, { ...request, name: 'Unmapped' }],
        [null, request],
        [{ ...offer, in_stock: false }, request],
        [{ ...offer, id: 'other' }, request],
        [offer, { ...request, currency: 'USD' }]
    ];
    for (const [quote, input] of cases) {
        assert.deepEqual(await fixture(quote).check(input), { status: 'unavailable' });
    }
    assert.deepEqual(await fixture().check({ ...request, currency: 'USDT', shownPrice: '4.5' }),
        { status: 'ok', price: '4.50' });
});

test('duplicate catalog IDs fail closed', async () => {
    const client = createPreview({
        base: 'https://catalog.example.test', bindings: [],
        fetcher: async () => ({ ok: true, json: async () => ({
            version: 1, products: [offer, offer]
        }) })
    });
    await assert.rejects(client.list(), /duplicate/);
});

test('repaints added mobile price and changes currency or language', async () => {
    const prices = [];
    const root = { documentElement: { lang: 'en' }, querySelectorAll: () => prices };
    let currency = 'DZD';
    const render = await renderPreview(fixture(), root, () => currency);
    const mobile = { dataset: { catalogOffer: offer.id } };
    prices.push(mobile);
    render();
    assert.equal(mobile.textContent, '1,200 DZD');
    currency = 'USDT';
    root.documentElement.lang = 'fr';
    render();
    assert.equal(mobile.textContent, '4,5 USDT');
});

test('digital lifecycle follows catalog snapshots and keeps confirmed image only', async () => {
    const { digitalOffers } = await import('./catalog-preview.mjs');
    const metadata = { [offer.id]: { image: '/existing.webp' } };
    const added = { ...offer, id: 'new-opaque-id', price_dzd: 1400 };
    const first = digitalOffers(new Map([[offer.id, offer], [added.id, added]]), metadata);
    assert.deepEqual(first.map(entry => [entry.offer.id, entry.fallbackImage, entry.duration]), [
        [offer.id, '/existing.webp', null], [added.id, null, null]
    ]);
    const next = digitalOffers(new Map([
        [added.id, { ...added, price_dzd: 1500, in_stock: false }],
        [offer.id, { ...offer, paused: true }]
    ]), metadata);
    assert.deepEqual(next.map(entry => [entry.offer.id, entry.offer.price_dzd, entry.offer.in_stock]),
        [[added.id, 1500, false]]);
    assert.deepEqual(digitalOffers(new Map(), metadata), []);
    const client = fixture();
    assert.deepEqual(await client.check({ ...request, offerId: offer.id, name: 'Other label', shownPrice: 1200 }),
        { status: 'ok', price: '1200' });
});

test('hero repaints from the same refreshed snapshot as Digital', async () => {
    const label = { dataset: { catalogOffer: offer.id } };
    const root = { documentElement: { lang: 'en' }, querySelectorAll: () => [label] };
    const render = await renderPreview(fixture(), root, () => 'DZD', false);
    render(new Map([[offer.id, offer]]));
    assert.equal(label.textContent, '1,200 DZD');
    render(new Map([[offer.id, { ...offer, price_dzd: 1300 }]]));
    assert.equal(label.textContent, '1,300 DZD');
    render(new Map());
    assert.equal(label.textContent, '—');
});

test('image URLs accept named HTTPS hosts and reject invalid or local input', async () => {
    const { catalogImageUrl, digitalOffers } = await import('./catalog-preview.mjs');
    for (const url of [null, '', 'http://cdn.example.com/logo.png', 'https://127.0.0.1/logo',
        'https://[::1]/logo', 'https://[2606:4700::1111]/logo', 'https://8.8.8.8/logo',
        'https://0x08080808/logo', 'https://134744072/logo', 'https://001.001.001.001/logo', 'https://myhost.local/logo', 'https://x:y@cdn.example.com/logo',
        'https://@cdn.example.com/logo', 'https:///cdn.example.com/logo', 'https://%63dn.example.com/logo', 'https://cdn.example.com/a b',
        'https://cdn.example.com/a\tb', 'https://cdn.example.com/a\u007fb',
        'https://cdn.example.com\\logo', ' https://cdn.example.com/logo',
        'https://img.home/a', 'https://img.lan/a', 'https://img.corp/a',
        'https://-bad.example.com/a', 'https://cdn.example.com/' + 'a'.repeat(2048),
        'data:image/png;base64,aa', 'javascript:alert(1)']) {
        assert.equal(catalogImageUrl(url), null);
    }
    assert.equal(catalogImageUrl('https://example.com/photo%20name.png?size=large'),
        'https://example.com/photo%20name.png?size=large');
    const image = 'https://cdn.example.com/logo.png';
    const entry = digitalOffers(new Map([[offer.id, { ...offer, image_url: image }]]),
        { [offer.id]: { image: '/verified.webp' } })[0];
    assert.equal(entry.image, image);
    assert.equal(entry.fallbackImage, '/verified.webp');
});

test('catalog copy follows the selected locale and falls back to structured facts', async () => {
    const { catalogDescription } = await import('./catalog-preview.mjs');
    const raw = '**Instructions** https://supplier.example.com/login\nAsk your bot for the code';
    const offer = {
        id: 'new-product', description: raw,
        website_description: { fr: 'Accès partagé.', ar: 'حساب مشترك.', en: 'Shared access.' },
        duration_days: 30, warranty_days: 25
    };
    assert.equal(catalogDescription(offer, 'fr'), 'Accès partagé. Durée : 30 jours. Garantie : 25 jours.');
    assert.equal(catalogDescription(offer, 'en'), 'Shared access. Duration : 30 days. Warranty : 25 days.');
    assert.match(catalogDescription(offer, 'ar'), /^حساب مشترك\..*المدة.*الضمان/);
    assert.equal(catalogDescription({ website_description: { fr: 'Accès partagé.' }, warranty_days: 0 }, 'en'),
        'Without warranty');
    assert.equal(catalogDescription({ warranty_days: 0 }, 'ar'), 'دون ضمان');
    assert.equal(catalogDescription({ warranty_days: 0 }, 'fr'), 'Sans garantie');
    assert.equal(catalogDescription({ description: raw, warranty_days: null }, 'en'), '');
    assert.equal(catalogDescription({ website_description: { fr: raw } }), '');
    assert.equal(catalogDescription({ website_description: { fr: 'x'.repeat(221) } }), '');
});

test('editorial duration and warranty conditions survive the real catalog shape', async () => {
    const { catalogDescription } = await import('./catalog-preview.mjs');
    const condition = 'Accès valable 30 jours. Connexion garantie pendant la première heure uniquement.';
    const offer = { duration: null, website_description: { fr: condition }, warranty_days: 0 };
    assert.equal(catalogDescription(offer, 'fr'), condition);
    assert.equal(catalogDescription(offer, 'en'), 'Without warranty');
    assert.equal(catalogDescription({ duration: null, description: 'For 30 days' }, 'en'), '');
});

test('fixed duration is derived only from explicit current offer metadata/name', async () => {
  const {displayedDuration} = await import('./catalog-preview.mjs');
  assert.equal(displayedDuration({name:'Claude API – 10M Tokens | 30-Days'},'en'),'30 days');
  assert.equal(displayedDuration({name:'Claude API – 10M Tokens'},'en'),'');
  assert.equal(displayedDuration({name:'Amazon Prime 1M'},'fr'),'1 mois');
  assert.equal(displayedDuration({name:'Canva Pro 3 Years | 1 Year warranty'},'en'),'3 years');
  assert.equal(displayedDuration({name:'Canva Pro | 1 Year warranty'},'en'),'');
  assert.equal(displayedDuration({name:'Studio 30 days warranty'},'en'),'');
  assert.equal(displayedDuration({name:'Studio 1 month guarantee'},'en'),'');
  assert.equal(displayedDuration({name:'Studio 1M warranty'},'en'),'');
  assert.equal(displayedDuration({name:'Studio warranty: 30 days | 3 months'},'en'),'3 months');
  assert.equal(displayedDuration({name:'Muse AI 1 Billion Tokens'},'en'),'');
  assert.equal(displayedDuration({name:'Unspecified',duration_days:7},'fr'),'7 jours');
});

test('delivery is shown only from explicit public copy in the current locale', async () => {
    const {catalogDelivery} = await import('./catalog-preview.mjs');
    const offer = {
        description: 'Delivery: hidden supplier instructions',
        website_details: {fr: 'Compte personnel\nLivraison : activation manuelle'},
        website_description: {en: 'Delivery: sent by email', ar: 'التسليم: عبر البريد'},
    };
    assert.equal(catalogDelivery(offer, 'fr'), 'Livraison : activation manuelle');
    assert.equal(catalogDelivery(offer, 'en'), 'Delivery: sent by email');
    assert.equal(catalogDelivery(offer, 'ar'), 'التسليم: عبر البريد');
    assert.equal(catalogDelivery({description: offer.description}, 'en'), '');
    assert.equal(catalogDelivery({website_description: {en: 'Delivery: https://example.com'}}, 'en'), '');
});

test('actual product families group selectable offers while unknown names stay distinct', async () => {
 const {groupCatalogOffers}=await import('./catalog-preview.mjs');
 const prime={id:'prime-video',title:'Amazon Prime Video'}; const claude={id:'claude-api',title:'Claude API'};
 const a={id:'prime1',name:'Amazon Prime 1M',in_stock:true,price_dzd:330,warranty_days:25,site_family:prime};
 const b={id:'prime2',name:'Amazon Prime Video 1M',in_stock:true,price_dzd:180,warranty_days:0,site_family:prime};
 const c={id:'api',name:'Claude API – 10M Tokens | 30-Days',site_family:claude};
 const d={id:'api2',name:'Claude API – 2M Tokens | 30-Days',site_family:claude};
 const e={id:'u',name:'Unknown offer'}, f={id:'u2',name:'Unknown offer'};
 const groups=groupCatalogOffers(new Map([a,b,c,d,e,f].map(o=>[o.id,o])));
 assert.equal(groups.length,4);
 assert.deepEqual(groups[0].entries.map(e=>e.offer.id),['prime1','prime2']);
 assert.deepEqual(groups[0].entries.map(e=>e.offer.price_dzd),[330,180]);
 assert.equal(groups[1].title,'Claude API');
 assert.notEqual(groups[2].key,groups[3].key);
});

test('same brand name stays separate unless admin has explicitly assigned a valid family', async () => {
 const {groupCatalogOffers}=await import('./catalog-preview.mjs');
 const offers=[{id:'a',name:'Prime Video'},{id:'b',name:'Prime Video'},{id:'c',name:'Prime Video',site_family:{id:'bad id', title:'Prime Video'}}];
 assert.equal(groupCatalogOffers(new Map(offers.map(o=>[o.id,o]))).length,3);
});
test('public detail field stays separate from brief card summary and raw description',async()=>{
 const {catalogDescription,catalogDetails}=await import('./catalog-preview.mjs');
 const o={website_description:{fr:'Résumé'},website_details:{fr:'Détails publics.\nActivation après paiement.'},description:'secret raw'};
 assert.equal(catalogDescription(o,'fr'),'Résumé');
 assert.equal(catalogDetails(o,'fr'),'Détails publics.\nActivation après paiement.');
 assert.equal(catalogDetails({...o,website_details:{fr:'https://private.example'}},'fr'),'');
 assert.equal(catalogDetails(o,'en'),'');
});

test('variant labels are compact but duplicate names remain distinguishable',async()=>{
 const {variantChoiceLabel}=await import('./catalog-preview.mjs');
 const a={id:'one',name:'Prime Video A',price_dzd:180,in_stock:true},b={id:'two',name:'Prime Video B',price_dzd:330,in_stock:true};
 const group={entries:[{offer:a},{offer:b}]};
 assert.equal(variantChoiceLabel(a,group,'fr','DZD'),'Prime Video A');
 b.name=a.name;
 assert.match(variantChoiceLabel(a,group,'fr','DZD'),/#1$/);
});
test('hierarchical fixture preserves service, selected offer, and legacy fallback', async () => {
    const {groupCatalogOffers, selectCatalogOffer, priceFor, catalogDetails} =
        await import('./catalog-preview.mjs');
    const site_parent = {id: 'muse-ai', title: 'Muse AI'};
    const tokens = {id: 'tokens', title: 'Tokens'};
    const account = {id: 'account', title: 'Account'};
    const products = [
        {id: 'small', name: '1B', site_parent, site_subgroup: tokens, in_stock: false},
        {id: 'large', name: '2B', site_parent, site_subgroup: tokens, in_stock: true,
            price_dzd: 900, price_usdt: '4.20', image_url: 'https://cdn.example.com/tokens.png',
            website_details: {ar: 'شحن الرصيد'}},
        {id: 'account', name: 'Shared account', site_parent, site_subgroup: account,
            in_stock: true, price_usdt: '3.00', image_url: 'https://cdn.example.com/account.png'},
        {id: 'legacy', name: 'Old plan', site_parent: null, site_subgroup: {id: 'invalid id', title: 'Bad'},
            site_family: {id: 'old', title: 'Old family'}}
    ];
    const [parent, legacy] = groupCatalogOffers(new Map(products.map(p => [p.id, p])));
    assert.equal(parent.title, 'Muse AI');
    assert.deepEqual(parent.services.map(branch => branch.id), ['tokens', 'account']);
    assert.deepEqual(parent.services.map(branch => branch.entries.map(entry => entry.offer.id)),
        [['small', 'large'], ['account']]);
    const chosen = selectCatalogOffer(parent.services[0]);
    assert.equal(chosen.offer.id, 'large');
    assert.equal(chosen.image, 'https://cdn.example.com/tokens.png');
    assert.equal(catalogDetails(chosen.offer, 'ar'), 'شحن الرصيد');
    assert.equal(priceFor(chosen.offer, 'DZD'), '900');
    assert.equal(priceFor(selectCatalogOffer(parent, 'account', 'USDT').offer, 'USDT'), '3.00');
    assert.equal(priceFor(selectCatalogOffer(parent, 'account').offer, 'DZD'), null);
    assert.equal(priceFor(selectCatalogOffer(parent, 'small').offer, 'DZD'), null);
    assert.equal(legacy.key, 'family:old');
    assert.deepEqual(legacy.services, []);
});


test('mixed manual parent keeps untyped offers on the same card', async () => {
    const {groupCatalogOffers, selectCatalogOffer, priceFor} = await import('./catalog-preview.mjs');
    const site_parent = {id: 'manual', title: 'Manual'};
    const site_family = {id: 'manual-family', title: 'Old group'};
    const offers = [
        {id: 'typed', name: 'Account', site_parent, site_family, site_subgroup: {id: 'account', title: 'Account'}},
        {id: 'untyped', name: 'Bundle', site_parent, site_family, site_subgroup: null,
            in_stock: true, price_dzd: 470},
        {id: 'plain', name: 'Plain', site_parent: {id: 'plain', title: 'Plain'}, site_subgroup: null}
    ];
    const [mixed, plain] = groupCatalogOffers(new Map(offers.map(offer => [offer.id, offer])));
    assert.equal(mixed.key, 'parent:manual');
    assert.deepEqual(mixed.services.map(service => service.id), ['account', ':other']);
    const chosen = selectCatalogOffer(mixed.services[1]).offer;
    assert.equal(chosen.id, 'untyped');
    assert.equal(priceFor(chosen, 'DZD'), '470');
    assert.equal(plain.key, 'parent:plain');
    assert.deepEqual(plain.services, []);
});


test('geo defaults, storage precedence and delayed geo cannot override a manual choice', async () => {
    const {createCatalogCurrency} = await import('./catalog-preview.mjs');
    const values = new Map(), changes = [];
    const storage = {getItem: key => values.get(key), setItem: (key, value) => values.set(key, value)};
    let resolve;
    const foreign = createCatalogCurrency({storage, onChange: value => changes.push(value),
        fetcher: url => {
            assert.equal(url, '/api/catalog-currency');
            return new Promise(done => { resolve = done; });
        }});
    const request = foreign.detect();
    foreign.select('DZD');
    resolve({ok: true, json: async () => ({currency: 'USDT'})});
    await request;
    assert.equal(foreign.get(), 'DZD');
    assert.deepEqual(changes, []);
    const saved = createCatalogCurrency({storage, fetcher: () => assert.fail('manual choice wins')});
    await saved.detect();
    assert.equal(saved.get(), 'DZD');
    const newVisitor = createCatalogCurrency({fetcher: async () =>
        ({ok: true, json: async () => ({currency: 'USDT'})})});
    await newVisitor.detect();
    assert.equal(newVisitor.get(), 'USDT');
    const fallback = createCatalogCurrency({fetcher: async () => { throw Error('network'); }});
    await fallback.detect();
    assert.equal(fallback.get(), 'DZD');
});

test('homepage mounts one currency control inside the shared desktop/mobile navigation', async () => {
    const {readFileSync} = await import('node:fs');
    const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
    const order = readFileSync(new URL('./order-form.js', import.meta.url), 'utf8');
    assert.equal([...html.matchAll(/id="catalog-currency"/g)].length, 1);
    assert.match(html, /id="nav-actions"[\s\S]*?<select id="catalog-currency"[^>]*>\s*<option value="DZD">[^<]+<\/option>\s*<option value="USDT">USDT<\/option>/);
    assert.doesNotMatch(html, /<script[^>]+src="currency-manager\.js/);
    assert.match(order, /fr: 'Devise', ar: 'العملة', en: 'Currency'/);
    assert.match(order, /currencyPicker\.addEventListener\('change', .*currency\.select/);
});


test('live hero excludes unavailable and old offers, groups live products, and only matches exact animations', async () => {
    const {catalogHeroItems} = await import('./catalog-preview.mjs');
    const family = {id: 'muse', title: 'Muse AI'};
    const offers = [
        {id: 'm1', name: 'Muse 1B', site_parent: family, in_stock: true, price_dzd: 280,
            price_usdt: '1', image_url: 'https://cdn.example.com/muse.png'},
        {id: 'm2', name: 'Muse 2B', site_parent: family, in_stock: true, price_dzd: 500},
        {id: 'trw', name: 'The Real World', in_stock: true, price_dzd: 3500},
        {id: 'adobe', name: 'Adobe Creative Cloud', in_stock: false, price_dzd: 500},
        {id: 'business', name: 'ChatGPT Business', active: false, in_stock: true, price_dzd: 500},
        {id: 'canva', name: 'Canva Teams', in_stock: true, price_dzd: 400}
    ];
    const snapshot = new Map(offers.map(item => [item.id, item]));
    const items = catalogHeroItems(snapshot, 'DZD');
    assert.deepEqual(items.map(item => item.title), ['Muse AI', 'The Real World', 'Canva Teams']);
    assert.equal(items[0].image, 'https://cdn.example.com/muse.png');
    assert.equal(items[1].animation, undefined);
    assert.equal(items[2].animation, undefined);
    assert.deepEqual(catalogHeroItems(snapshot, 'USDT').map(item => item.title), ['Muse AI']);
    snapshot.delete('m1');
    snapshot.delete('m2');
    assert.deepEqual(catalogHeroItems(snapshot, 'USDT'), []);
});


test('verified live Canva offer starts the hero with video only when purchasable', async () => {
    const {catalogHeroItems} = await import('./catalog-preview.mjs');
    const trw = {id: 'ahoALYPuV0', name: 'The Real World Veteran Plan', in_stock: true, price_dzd: 3500};
    const canva = {id: 'YN7h8Lsuc1', name: 'Slot Canva Pro 3 Years | NW', in_stock: true, price_dzd: 500};
    const snapshot = new Map([[trw.id, trw], [canva.id, canva]]);
    const first = catalogHeroItems(snapshot, 'DZD')[0];
    assert.equal(first.key, 'offer:YN7h8Lsuc1');
    assert.equal(first.title, 'Canva Pro');
    assert.equal(first.animation.src, 'https://i.imgur.com/DvPmjNv.mp4');
    assert.equal(first.animation.video, true);
    assert.equal(snapshot.get(canva.id).name, 'Slot Canva Pro 3 Years | NW');
    assert.deepEqual(catalogHeroItems(snapshot, 'USDT'), []);
    snapshot.set(canva.id, {...canva, in_stock: false});
    assert.equal(catalogHeroItems(snapshot, 'DZD')[0].key, 'offer:ahoALYPuV0');
    assert.equal(catalogHeroItems(snapshot, 'DZD')[0].animation, undefined);
    snapshot.set(canva.id, {...canva, name: 'Slot Canva Teams 3 Years | NW'});
    assert.equal(catalogHeroItems(snapshot, 'DZD').at(-1).animation, undefined);
    const next = {id: 'next', name: 'Canva Pro 1 year', in_stock: true, price_dzd: 400,
        site_family: {id: 'canva-pro', title: 'Canva Pro'}};
    assert.equal(catalogHeroItems(new Map([[next.id, next]]), 'DZD')[0].animation.video, true);
});
