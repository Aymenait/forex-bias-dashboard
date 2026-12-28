import test from 'node:test';
import assert from 'node:assert/strict';
import {createMockCheckout} from './web-checkout-demo.mjs';
function setup(){
 let now=1000;
 const offer={id:'demo',in_stock:true,price_dzd:180};
 const c=createMockCheckout({clock:()=>now,lookup:id=>id===offer.id?offer:null});
 const q=c.quote('demo','DZD');
 const request={quote_id:q.quote_id,contact:{name:'Test',phone_or_email:'test@example.invalid'},payment_method:'DEMO_MANUAL',idempotency_key:'test-key'};
 return {c,q,request,offer,expire:()=>now+=600000};
}
test('demo full quote, proof, and delivery gated until validation',()=>{
 const {c,request}=setup(), o=c.create(request);
 assert.equal(c.status(o.order_id).delivery,undefined);
 assert.equal(c.submit(o.order_id,'DEMO-123').status,'payment_submitted');
 assert.equal(c.status(o.order_id).delivery,undefined);
 c.verify(o.order_id);assert.match(c.status(o.order_id).delivery,/EXEMPLE/);
 assert.throws(()=>c.verify(o.order_id),/invalid_state/);
});
test('duplicate creates the same test order',()=>{
 const {c,request}=setup();assert.equal(c.create(request).order_id,c.create(request).order_id);
});
test('expired quote and changed price fail closed',()=>{
 let x=setup();x.expire();assert.throws(()=>x.c.create(x.request),/quote_expired/);
 x=setup();x.offer.price_dzd=181;assert.throws(()=>x.c.create(x.request),/price_changed/);
});
test('out of stock and real-looking references rejected',()=>{
 let x=setup();x.offer.in_stock=false;assert.throws(()=>x.c.create(x.request),/unavailable/);
 x=setup();const o=x.c.create(x.request);assert.throws(()=>x.c.submit(o.order_id,'123456'),/invalid_demo_proof/);
});
