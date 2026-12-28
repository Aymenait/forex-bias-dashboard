/**
 * End-to-end checkout click regression in a DOM, with fake catalog/quotes and
 * navigation intercepted. This script never contacts the production bot or
 * payment provider. Run: node --experimental-vm-modules scripts/checkout-handoff-smoke.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const orderSource = fs.readFileSync(new URL('../order-form.js', import.meta.url), 'utf8');
const catalogSource = fs.readFileSync(new URL('../catalog-preview.mjs', import.meta.url), 'utf8');
const receiptSource = fs.readFileSync(new URL('../thank-you.html', import.meta.url), 'utf8');

const id = '5pqdRcERoJ';
const secondId = 'YN7h8Lsuc1';
const offer = { id, name:'Canva Pro | 1 year warranty', category:'Logiciels', in_stock:true,
    active:true, price_dzd:1380, price_usdt:'5.00', warranty_days:365 };
const offer2 = { ...offer, id:secondId, name:'Second offer', price_dzd:950, price_usdt:'3.45', warranty_days:0 };
const link = (offerId,currency) => 'https://t.me/ThreeAdigiBot?start=p_' + offerId + '-site_' + currency.toLowerCase();
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
async function waitFor(check, label) {
    for (let i=0;i<200;i++) {const v=check();if(v)return v;await delay(5);}
    throw new Error('Timed out: '+label);
}
async function fixture(mode='production') {
    const dom = new JSDOM(`<!doctype html><html lang="fr"><body>
        <div><select id="catalog-currency"><option value="DZD">DA</option><option value="USDT">USDT</option></select></div>
        <section id="products"><div class="product-grid"></div></section>
    </body></html>`, {url:'https://store.test/',runScripts:'outside-only',pretendToBeVisual:true});
    const win=dom.window; const doc=win.document; const context=dom.getInternalVMContext();
    const requests=[];const handoffs=[];const previews=[];
    let nextQuote=(p,c) => ({...p,currency:c,payment_available:true,checkout_url:link(p.id,c)});
    win.MarketCatalogPreviewConfig={mode,base:'https://backend.test/',bindings:[],metadata:{}};
    win.AbortSignal=globalThis.AbortSignal;
    win.alert=()=>{};
    win.fetch=async (input,options={})=>{
        const url=new URL(String(input),win.location.href);
        requests.push({url,method:options.method||'GET'});
        if(url.pathname==='/api/catalog-currency')return {ok:true,json:async()=>({currency:'DZD'})};
        if(url.pathname==='/api/catalog/v1')return {ok:true,json:async()=>({version:1,products:[offer,offer2]})};
        if(url.pathname==='/api/catalog/v1/quote'){
            const p=[offer,offer2].find(o=>o.id===url.searchParams.get('id'));
            const c=url.searchParams.get('currency');
            if(!p)return {ok:false};
            return {ok:true,json:async()=>nextQuote(p,c)};
        }
        throw new Error('Unexpected network request: '+url.pathname);
    };
    doc.addEventListener('catalog-checkout-handoff',e=>{
        // Assert the exact canonical URL that the real handler would navigate to,
        // but deliberately cancel real navigation.
        handoffs.push({...e.detail});e.preventDefault();
    });
    doc.addEventListener('catalog-preview-confirmed',e=>previews.push({...e.detail}));
    const catalog=new vm.SourceTextModule(catalogSource,{context,identifier:'catalog-preview.mjs'});
    await catalog.link(()=>{throw new Error('Unexpected catalog import')});await catalog.evaluate();
    new vm.Script(orderSource,{filename:'order-form.js',importModuleDynamically:async spec=>{
        assert.match(spec,/^\.\/catalog-preview\.mjs\?/);return catalog;
    }}).runInContext(context);
    await waitFor(()=>doc.querySelector('.catalog-preview-grid .order-btn'),'live catalog buttons');
    const buttons=()=>[...doc.querySelectorAll('.catalog-preview-grid .order-btn')];
    const get=id=>doc.getElementById(id);
    const click=n=>buttons()[n].click();
    const submit=()=>get('checkout-continue').click();
    const status=()=>get('checkout-status').textContent;
    const choose=c=>{const s=get('catalog-currency');s.value=c;s.dispatchEvent(new win.Event('change',{bubbles:true}));};
    return {dom,win,doc,requests,handoffs,previews,click,submit,status,choose,get,setQuote:f=>nextQuote=f};
}
let count=0;
function pass(label){console.log('PASS '+label);count++;}
const f=await fixture();
try {
    f.click(0);
    assert.match(f.get('summary-product').textContent,/Canva Pro/);
    assert.match(f.get('summary-price').textContent,/1380 DZD/);
    assert.match(f.get('checkout-submit-label').textContent,/Telegram/);
    assert.equal(f.doc.querySelector('#customer-name, #customer-contact'),null);
    f.submit();
    await waitFor(()=>f.handoffs.length===1,'DZD handoff');
    assert.deepEqual(f.handoffs[0],{offerId:id,currency:'DZD',price:'1380',checkoutUrl:link(id,'DZD')});
    pass('DZD real card → modal → current quote → canonical Telegram handoff');

    f.get('close-order-form').click();f.choose('USDT');f.click(0);
    assert.match(f.get('summary-price').textContent,/5.00 USDT/);
    f.submit();await waitFor(()=>f.handoffs.length===2,'USDT handoff');
    assert.deepEqual(f.handoffs[1],{offerId:id,currency:'USDT',price:'5.00',checkoutUrl:link(id,'USDT')});
    pass('USDT preserves exact selected offer and currency');

    f.get('close-order-form').click();f.choose('DZD');f.click(0);
    f.setQuote((p,c)=>({...p,price_dzd:1490,currency:c,payment_available:true,checkout_url:link(p.id,c)}));
    f.submit();await waitFor(()=>f.status().includes('changé'),'changed price message');
    assert.equal(f.handoffs.length,2);
    assert.match(f.get('summary-price').textContent,/1490 DZD/);
    f.submit();await waitFor(()=>f.handoffs.length===3,'reconfirmed quote');
    assert.equal(f.handoffs[2].price,'1490');
    pass('changed price requires a new explicit confirmation');

    f.get('close-order-form').click();f.click(0);
    f.setQuote((p,c)=>({...p,currency:c,payment_available:false,checkout_url:null}));
    f.submit();await waitFor(()=>f.status().includes('indisponible'),'payment unavailable');
    assert.equal(f.handoffs.length,3);
    pass('unavailable payment does not navigate');

    f.setQuote((p,c)=>({...p,currency:c,payment_available:true,checkout_url:'https://t.me/OtherBot?start=p_'+p.id+'-site_dzd'}));
    f.submit();await waitFor(()=>f.status().includes('indisponible'),'tampered link rejected');
    assert.equal(f.handoffs.length,3);
    pass('tampered Telegram bot is rejected');

    let resolveQuote;
    f.setQuote(()=>new Promise(resolve=>{resolveQuote=resolve}));
    f.submit();await waitFor(()=>resolveQuote,'pending old quote');
    f.get('close-order-form').click();f.click(1);
    resolveQuote({...offer,currency:'DZD',payment_available:true,checkout_url:link(id,'DZD')});
    await delay(30);assert.equal(f.handoffs.length,3);
    assert.match(f.get('summary-product').textContent,/Second offer/);
    f.setQuote((p,c)=>({...p,currency:c,payment_available:true,checkout_url:link(p.id,c)}));
    f.submit();await waitFor(()=>f.handoffs.length===4,'new selected offer');
    assert.equal(f.handoffs[3].offerId,secondId);
    assert.equal(f.handoffs[3].checkoutUrl,link(secondId,'DZD'));
    pass('late quote after closing and changing offer never opens old offer');

    assert.equal(f.requests.every(r=>r.method==='GET'),true);
    assert.equal(f.requests.filter(r=>r.url.pathname.endsWith('/quote')).every(r=>['DZD','USDT'].includes(r.url.searchParams.get('currency'))),true);
    pass('GET-only checkout; no payment, order creation, Firebase or client bot-notification calls');
} finally { f.dom.window.close(); }

const preview=await fixture('preview');
try{preview.click(0);preview.submit();await waitFor(()=>preview.previews.length===1,'preview result');
    assert.equal(preview.handoffs.length,0);
    assert.equal(preview.previews[0].offerId,id);
    pass('preview verifies offer without opening Telegram');
} finally {preview.dom.window.close();}

const old=new JSDOM(receiptSource,{url:'https://store.test/thank-you.html?product=FAKE&name=PRIVATE&price=1&currency=USD',runScripts:'dangerously'});
try{
    assert.equal(old.window.location.search,'');
    const body=old.window.document.body.textContent;
    assert.doesNotMatch(body,/FAKE|PRIVATE/);
    assert.match(old.window.document.getElementById('copy').textContent,/does not confirm an order or payment/);
    assert.doesNotMatch(receiptSource,/api\.telegram\.org|sendMessage|payform_|OrderSubmitted|TG_TOKEN/);
    pass('direct obsolete thank-you URL is a non-confirming fallback; no client bot credential');
}finally{old.window.close();}
// Archived product pages may still be linked from search engines. Verify
// old payment controls return to the current catalog, while past-payment
// support stays available without asserting payment or creating an order.
const legacy=new JSDOM(`<html lang="en"><body>
    <div class="payment-card" onclick="openRedotPayModal()">Old payment choice</div>
    <a id="main-cta-btn" href="https://wa.me/213782125821?text=old-price">Old order</a>
    <button onclick="confirmPayment('Crypto')">I already paid</button>
    <a id="support" href="https://wa.me/213782125821" data-i18n="support.contact">Support</a>
</body></html>`,{url:'https://store.test/forex-bias-dashboard-create-product-catalog-website/index.html',runScripts:'outside-only'});
try {
    const win=legacy.window,doc=win.document,events=[];
    doc.addEventListener('catalog-legacy-checkout',e=>{events.push(e.detail.url);e.preventDefault()});
    new vm.Script(orderSource,{filename:'order-form.js'}).runInContext(legacy.getInternalVMContext());
    doc.querySelector('.payment-card').click();
    doc.getElementById('main-cta-btn').click();
    assert.deepEqual(events,['/index.html?legacy-unavailable=1#products','/index.html?legacy-unavailable=1#products']);
    doc.querySelector('button').click();
    assert.match(events[2],/^https:\/\/wa\.me\/213782125821\?text=/);
    assert.match(decodeURIComponent(events[2]),/verifying a previous payment/);
    let preventedAtTarget;
    doc.getElementById('support').addEventListener('click',e=>{preventedAtTarget=e.defaultPrevented;e.preventDefault()});
    doc.getElementById('support').click();
    assert.equal(preventedAtTarget,false);
    assert.equal(events.length,3);
    pass('old payment and order buttons route to live catalog; previous-payment support stays honest');
} finally { legacy.window.close(); }
console.log('All '+count+' checkout smoke checks passed.');
