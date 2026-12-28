/**
 * Offline regression for exact currency and offer identity in the quote.
 * All network requests use an injected fake fetcher.
 */
import { createPreview } from './catalog-preview.mjs';

const id = '5pqdRcERoJ';
const quote = (currency = 'DZD', overrides = {}) => ({
    id, currency, in_stock: true, price_dzd: 1380, price_usdt: '5.00',
    payment_available: true,
    checkout_url: 'https://t.me/ThreeAdigiBot?start=p_' + id + '-site_' + currency.toLowerCase(),
    ...overrides
});

function client(body) {
    const requests = [];
    const fetcher = async (url, options) => {
        requests.push({url: new URL(url), options});
        return {ok: true, json: async () => body};
    };
    return { api: createPreview({base: 'https://example.test/', bindings: [], fetcher}), requests };
}

describe('currency-specific checkout quote', () => {
    test.each([['DZD','1380'], ['USDT','5']])('exact %s link from canonical quote', async (currency, shownPrice) => {
        const {api, requests} = client(quote(currency));
        const result = await api.checkout({offerId: id, currency, shownPrice});
        expect(result).toEqual({status:'ok', price: currency === 'DZD' ? '1380' : '5.00',
            checkoutUrl: quote(currency).checkout_url});
        expect(requests).toHaveLength(1);
        expect(requests[0].url.pathname).toBe('/api/catalog/v1/quote');
        expect(requests[0].url.searchParams.get('id')).toBe(id);
        expect(requests[0].url.searchParams.get('currency')).toBe(currency);
        expect(requests[0].options.cache).toBe('no-store');
        expect(requests[0].options.credentials).toBe('omit');
    });

    test('price change requires reconfirmation and does not return a usable link', async () => {
        const {api} = client(quote('DZD', {price_dzd: 1490}));
        expect(await api.checkout({offerId:id,currency:'DZD',shownPrice:'1380'}))
            .toEqual({status:'changed',price:'1490'});
    });

    test.each([
        {id:'other123'}, {currency:'USDT'}, {in_stock:false}, {price_dzd:0},
        {payment_available:false}, {payment_available:undefined}, {checkout_url:null},
        {checkout_url:'https://t.me/OtherBot?start=p_5pqdRcERoJ-site_dzd'},
        {checkout_url:'https://t.me.evil.test/ThreeAdigiBot?start=p_5pqdRcERoJ-site_dzd'},
        {checkout_url:'https://t.me/ThreeAdigiBot?start=p_5pqdRcERoJ-site_usdt'},
        {checkout_url:'https://t.me/ThreeAdigiBot?start=p_WRONG-site_dzd'},
        {checkout_url:'https://t.me/ThreeAdigiBot?start=p_5pqdRcERoJ-site_dzd&x=1'},
        {checkout_url:'https://t.me/ThreeAdigiBot?start=p_5pqdRcERoJ-site_dzd#extra'},
        {checkout_url:'http://t.me/ThreeAdigiBot?start=p_5pqdRcERoJ-site_dzd'}
    ])('rejects an unavailable or inconsistent quote (%j)', async overrides => {
        const {api} = client(quote('DZD', overrides));
        expect(await api.checkout({offerId:id,currency:'DZD',shownPrice:'1380'}))
            .toEqual({status:'unavailable'});
    });

    test.each([['../abc','DZD'],[id,'USD'],['','USDT'],['a'.repeat(33),'USDT']])(
        'rejects invalid identity/currency without a call', async (offerId,currency) => {
            const {api,requests} = client(quote(currency));
            expect(await api.checkout({offerId,currency,shownPrice:'5'})).toEqual({status:'unavailable'});
            expect(requests).toHaveLength(0);
        });
    test('network failure fails closed', async () => {
        const api = createPreview({base:'https://example.test/',bindings:[],
            fetcher:async () => {throw new Error('offline')}});
        expect(await api.checkout({offerId:id,currency:'DZD',shownPrice:'1380'})).toEqual({status:'unavailable'});
    });
});
