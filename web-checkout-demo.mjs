// Isolated checkout demo. No fetch, real payments, real stock, or storage.
export function createMockCheckout({clock = () => Date.now(), lookup} = {}) {
    if (typeof lookup !== 'function') throw new TypeError('Fixture lookup required');
    const quotes = new Map(), orders = new Map(), idem = new Map(), proof = new Map();
    let qnum = 0, onum = 0;
    return {
        quote(offerId, currency) {
            const offer = lookup(offerId);
            const amount = currency === 'DZD' ? offer?.price_dzd : currency === 'USDT' ? offer?.price_usdt : null;
            if (!offer?.in_stock || amount === null || amount === undefined) throw Error('unavailable');
            const q = {quote_id:'demo-q'+(++qnum),offer_id:offerId,price:String(amount),currency,expires_at:clock()+300000,in_stock:true};
            quotes.set(q.quote_id,q); return {...q};
        },
        create({quote_id, payment_method, contact, idempotency_key}) {
            if (idem.has(idempotency_key)) return {...orders.get(idem.get(idempotency_key))};
            if (!idempotency_key || payment_method !== 'DEMO_MANUAL' || !contact?.name || !contact?.phone_or_email) throw Error('invalid');
            const q = quotes.get(quote_id);
            if (!q || q.expires_at <= clock()) throw Error('quote_expired');
            const offer=lookup(q.offer_id);
            if (!offer?.in_stock) throw Error('unavailable');
            const current=q.currency==='DZD'?offer.price_dzd:offer.price_usdt;
            if (String(current)!==q.price) throw Error('price_changed');
            const o={order_id:'DEMO-'+(++onum),offer_id:q.offer_id,status:'awaiting_payment',amount:q.price,currency:q.currency,expires_at:clock()+900000};
            quotes.delete(quote_id); orders.set(o.order_id,o); idem.set(idempotency_key,o.order_id); return {...o};
        },
        submit(order_id, reference) {
            const o=orders.get(order_id);
            if (!o || o.status!=='awaiting_payment' || o.expires_at<=clock() || !/^DEMO-[A-Z0-9-]{3,40}$/.test(reference)) throw Error('invalid_demo_proof');
            if (proof.has(reference)) throw Error('reused_reference');
            proof.set(reference, order_id); o.status='payment_submitted'; return {...o};
        },
        verify(order_id) {
            const o=orders.get(order_id);
            if (!o || o.status!=='payment_submitted') throw Error('invalid_state');
            o.status='delivered'; return {...o};
        },
        status(order_id) {
            const o=orders.get(order_id); if(!o)throw Error('not_found');
            return {...o,...(o.status==='delivered'?{delivery:'EXEMPLE UNIQUEMENT — aucun accès réel fourni.'}:{})};
        }
    };
}

function element(doc,tag,copy,cls) {
    const e=doc.createElement(tag); if(copy)e.textContent=copy; if(cls)e.className=cls;return e;
}
export function showMockCheckout({doc,offer,currency,shownPrice,client}) {
    // Browser-only test fixture. Does not contact any service.
    const dialog=element(doc,'dialog','','catalog-details-modal catalog-checkout-demo');
    const h=element(doc,'h2','Simulation de commande');
    const warning=element(doc,'p','TEST UNIQUEMENT : ne saisissez aucune donnée réelle. Aucun paiement ni livraison.', 'catalog-detail-variant');
    const summary=element(doc,'p',offer.name,'catalog-detail-copy');
    const area=element(doc,'div','','catalog-checkout-body');
    const close=element(doc,'button','Fermer','discover-btn');close.type='button';
    close.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>dialog.remove());
    dialog.append(h,warning,summary,area,close);doc.body.append(dialog);dialog.showModal();
    const status=element(doc,'p','','catalog-detail-copy'); status.setAttribute('role','status');
    const input=(label,value)=>{const wrap=element(doc,'label',label);const box=element(doc,'input');box.value=value;box.required=true;box.autocomplete='off';box.readOnly=label!=='Référence fictive';wrap.append(box);return [wrap,box]};
    const btn=(copy,onClick)=>{const b=element(doc,'button',copy,'discover-btn');b.type='button';b.addEventListener('click',onClick);return b;};
    try {
        const quote=client.quote(offer.id,currency);
        const price=element(doc,'p',quote.price+' '+quote.currency,'catalog-detail-variant');
        const [ln,name]=input('Nom fictif','Client Test');
        const [lc,contact]=input('Contact fictif','test@example.invalid');
        const idempotency='demo-'+crypto.randomUUID();
        const confirm=btn(String(shownPrice)===quote.price?'Confirmer la commande fictive':'Prix modifié : confirmer le nouveau montant',()=>{
            if(!name.reportValidity()||!contact.reportValidity())return;
            try {
                const order=client.create({quote_id:quote.quote_id,contact:{name:name.value,phone_or_email:contact.value},payment_method:'DEMO_MANUAL',idempotency_key:idempotency});
                const payment=element(doc,'p','Commande '+order.order_id+' — paiement fictif de '+order.amount+' '+order.currency+'. Aucun versement à faire.','catalog-detail-copy');
                const [lr,ref]=input('Référence fictive','DEMO-'+order.order_id);
                const submit=btn('Envoyer une preuve fictive',()=>{
                    try {
                        client.submit(order.order_id,ref.value);
                        area.replaceChildren(element(doc,'p','Preuve fictive envoyée. En attente de validation.','catalog-detail-copy'),btn('Simuler la validation',()=>{
                            try {
                                client.verify(order.order_id);
                                const complete=client.status(order.order_id);
                                area.replaceChildren(element(doc,'p','Commande fictive livrée','catalog-detail-variant'),element(doc,'p',complete.delivery,'catalog-detail-copy'));
                            } catch(e){status.textContent='Simulation indisponible';area.append(status);}
                        }));
                    } catch(e){status.textContent='Référence fictive invalide ou déjà utilisée.';area.append(status);}
                });
                area.replaceChildren(payment,lr,submit,status);
            } catch(e){status.textContent='Offre expirée, modifiée ou indisponible. Fermez et recommencez.';}
        });
        area.append(price,ln,lc,confirm,status);
    }catch(e){area.append(element(doc,'p','Offre indisponible.','catalog-detail-copy'));}
}
