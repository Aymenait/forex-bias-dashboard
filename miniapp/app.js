const icons=['M4 10v11h16V10M2 10l3-7h14l3 7q-2 4-5 0-5 4-10 0-3 4-5 0M10 21v-6h4v6','M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6M9 13h5','M20 8H4V5l14-2v5M4 8v12h17V8zM21 12h-6v4h6','M3 21a9 8 0 0118 0M12 3a4 4 0 100 8 4 4 0 000-8']

import {catalogImageUrl,catalogDelivery,priceFor} from '../catalog-preview.mjs'
import {request,telegram} from './api.js'
const app=document.querySelector('#app')
let lang='ar',tab=0,query='',category='',offer=null,review=false,scroll=0
let products=[],account=null,orders=null,wallet=null,state='loading',quote=null,busy=false,revision=0
try{lang=localStorage.getItem('3ahub.preview.lang')||navigator.language.slice(0,2)}catch{}
if(!['ar','fr','en'].includes(lang))lang='en'
const t=(a,f,e)=>({ar:a,fr:f,en:e})[lang]
function node(tag,text,cls){
 const el=document.createElement(tag)
 if(text!=null)el.textContent=String(text)
 if(cls)el.className=cls
 return el
}
const box=(...children)=>{const el=node('div',null,'panel');el.append(...children);return el}
function button(label,action,cls){
 const el=node('button',label,cls)
 el.onclick=action
 return el
}
const status=(value)=>value==='loading'?t('جار التحميل…','Chargement…','Loading…'):value==='auth'?t('افتح من تيليغرام بحساب مصرح له','Ouvrez dans Telegram avec un compte autorisé','Open in Telegram with an authorized account'):t('تعذّر تحميل البيانات','Données indisponibles','Data unavailable')
const retry=()=>button(t('إعادة المحاولة','Réessayer','Retry'),load)
const name=p=>p.site_parent?.title||p.site_family?.title||p.name
const family=p=>p.site_parent?.id||p.site_family?.id||p.id
const price=p=>priceFor(p,'DZD')?priceFor(p,'DZD')+' DZD':priceFor(p,'USDT')?priceFor(p,'USDT')+' USDT':'—'
const stock=p=>p.in_stock===true?t('متوفر','En stock','In stock'):t('غير متوفر','Indisponible','Unavailable')
function total(p){
 const unit=price(p)
 if(unit==='—'||quantity===1)return unit
 const [amount,currency]=unit.split(' ')
 const [whole,fraction='']=amount.split('.')
 const digits=(BigInt(whole+fraction)*BigInt(quantity)).toString().padStart(fraction.length+1,'0')
 return (fraction?digits.slice(0,-fraction.length)+'.'+digits.slice(-fraction.length):digits)+' '+currency
}
function art(p){
 const tile=node('div',null,'art')
 const mark=node('span',name(p).replace(/[^\p{L}\p{N}]/gu,'').slice(0,2).toUpperCase())
 tile.append(mark)
 const url=catalogImageUrl(p.image_url)||catalogImageUrl(products.find(x=>x.image_url&&p.site_parent?.id&&x.site_parent?.id===p.site_parent.id)?.image_url)
 if(url){
  const image=node('img');image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer'
  image.onload=()=>mark.remove()
  image.onerror=()=>image.remove()
  image.src=url;tile.append(image)
 }
 return tile
}
function languages(){
 const row=node('div',null,'languages')
 for(const code of ['ar','fr','en']){
  const b=button(code.toUpperCase(),()=>{
   lang=code
   try{localStorage.setItem('3ahub.preview.lang',code)}catch{}
   render()
  },code===lang?'on':'')
  b.setAttribute('aria-pressed',String(code===lang));row.append(b)
 }
 return row
}
function brand(){
 const el=node('img',null,'brand')
 el.alt='3Ahub';el.src='/assets/performance/logo-fast.webp'
 return el
}
function store(main){
 const welcome=node('section',null,'welcome')
 const person=account?.first_name
 welcome.append(brand(),node('h1',person?t('أهلاً، ','Bonjour, ','Hi, ')+person+'!':t('أهلاً بك','Bienvenue','Welcome')))

 const filters=node('section');filters.id='filters'
 const input=node('input');input.type='search';input.value=query
 input.placeholder=t('ابحث عن خدمة…','Rechercher un service…','Search services…')
 input.setAttribute('aria-label',input.placeholder)
 const chips=node('div');chips.id='chips'
 for(const c of new Set(['',...products.map(p=>p.category).filter(Boolean)])){
  chips.append(button(c||t('الكل','Tout','All'),()=>{category=c;scroll=0;render()},c===category?'on':''))
 }
 filters.append(input,chips);main.append(welcome,filters);const results=node('section');main.append(results)
 function fill(){
  const grid=node('div',null,'grid'),groups=new Map()
  for(const p of products){
   if(category&&p.category!==category)continue
   if(![name(p),p.name,p.website_description?.[lang]].join(' ').toLowerCase().includes(query.trim().toLowerCase()))continue
   if(!groups.has(family(p))||!groups.get(family(p)).in_stock)groups.set(family(p),p)
  }
  for(const p of groups.values()){
   const card=button(null,()=>{scroll=main.scrollTop;offer=p;quantity=1;render()},'card')
   card.append(art(p),node('b',name(p)),node('small',stock(p)+'  ·  '+price(p),p.in_stock?'available':''),node('span',lang==='ar'?'‹':'›','chevron'))
   grid.append(card)
  }
  results.replaceChildren(grid)
  if(!groups.size)results.append(box(node('p',t('لا توجد نتائج','Aucun résultat','No matches')),button(t('عرض الكل','Tout afficher','Show all'),()=>{query=category='';render()})))
 }
 input.oninput=()=>{query=input.value;scroll=0;fill();main.scrollTop=welcome.offsetHeight}
 fill();main.scrollTop=scroll
}
function back(){
 if(busy)return
 if(review)review=false
 else offer=null
 quote=null;render()
}
function detail(main){
 const p=offer
 main.append(button(t('رجوع','Retour','Back'),back),node('h1',review?t('مراجعة الطلب','Récapitulatif','Review order'):name(p)),art(p))
 if(!review){
  for(const v of products.filter(x=>family(x)===family(p))){
   const b=button((v===p?'✓ ':'')+v.name,()=>{offer=v;quantity=1;render()},'choice'+(v===p?' on':''))
   if(v.site_subgroup?.title)b.prepend(node('small',v.site_subgroup.title))
   b.append(node('small',stock(v)+' · '+price(v)));main.append(b)
  }
 }else main.append(node('h2',p.name),node('b',quantity+' × '+price(p)))
 const limit=limits.get(p.id)??(p.in_stock?1:0)
 if(!review&&limit){
  const row=node('div',null,'row count')
  const minus=button('−',()=>{quantity--;render()}),plus=button('+',()=>{quantity++;render()})
  minus.disabled=quantity<=1;plus.disabled=quantity>=Math.min(10,limit)
  row.append(node('small',t('الكمية','Quantité','Quantity')),minus,node('b',quantity),plus)
  main.append(row)
 }
 const warranty=p.warranty_days
 const unknown=t('غير مذكور','Non précisé','Not specified')
 main.append(node('p',p.website_description?.[lang]||p.description||''),
 box(node('small',t('الضمان','Garantie','Warranty')),node('b',Number.isInteger(warranty)?warranty+t(' يوم',' jours',' days'):unknown),
 node('small',t('التسليم','Livraison','Delivery')),node('p',catalogDelivery(p,lang)||p.delivery||unknown)))
 if(review){
  main.append(node('p',t('اختبار فقط · لا دفع ولا تسليم','Test uniquement · Aucun débit ni livraison','Test only · No charge or delivery')))
  if(quote)main.append(box(typeof quote==='string'?node('b',quote):summary(quote),account?button(t('أعد الاختبار','Retester','Retry test'),()=>{quote=null;testCheckout()}):''))
 }
 const footer=node('footer')
 const cta=button(review?(busy?t('انتظر…','Patientez…','Please wait…'):t('اختبار الطلب','Tester la commande','Test checkout')):t('مراجعة','Vérifier','Review')+' · '+total(p),()=>{if(review)testCheckout();else{review=true;render()}},'cta')
 cta.disabled=quantity>limit||busy||!p.in_stock||price(p)==='—'||(review&&!!quote)
 footer.append(cta);app.append(footer)
 if(quote)main.scrollTop=main.scrollHeight
}
import {init} from './api.js'
let quantity=1,limits=new Map()
let privateState='loading',attempt
function clearAccount(){
 account=orders=wallet=quote=null
 attempt=null;limits.clear()
}
async function load(){
 const id=++revision
 clearAccount();state=privateState='loading';offer=null;review=false;render()
 const catalog=request('products').then(data=>{
  if(id!==revision)return
  products=data.products.filter(p=>typeof p.id==='string'&&typeof p.name==='string'&&p.name)
  state='ok'
 }).catch(()=>{if(id===revision)state='error'}).finally(()=>{if(id===revision)render()})
 try{
  const session=await request('session')
  if(session.checkout_dry_run!==true||!Number.isSafeInteger(session.user?.id)||session.payments_enabled!==false)throw Error('auth')
  const [balance,history,stockData]=await Promise.all([request('balance'),request('orders'),request('catalog')])
  if(id!==revision)return
  if(!Array.isArray(history.orders)||typeof balance.balance_usdt!=='string'||balance.currency!=='USDT')throw Error('offline')
  for(const row of stockData.products){
   const limit=row.max_quantity??row.available;limits.set(String(row.id),row.in_stock===false||row.available===false?0:Number.isSafeInteger(limit)?Math.min(10,limit):10)
  }
  account=session.user;orders=history.orders;wallet=balance;privateState='ok'
 }catch(e){if(id===revision)privateState=e.message==='auth'?'auth':'error'}
 if(id===revision)render()
 await catalog
}
function summary(q){
 const names=new Map([['wallet',t('المحفظة','Portefeuille','Wallet')],['binance_pay','Binance Pay'],['usdt_bep20','USDT BEP20'],['usdt_trc20','USDT TRC20'],['usdt_plasma','USDT Plasma'],['baridimob','BaridiMob']])
 const panel=node('section')
 panel.append(node('b',q.quantity+' × '+q.unit_amount_usdt+' USDT = '+q.amount_usdt+' USDT'))
 if(Number.isSafeInteger(q.amount_dzd))panel.append(node('p',q.quantity+' × '+q.unit_amount_dzd+' DZD = '+q.amount_dzd+' DZD'))
 panel.append(node('h2',t('طرق الدفع · عرض فقط','Moyens de paiement · Aperçu','Payment methods · Preview')))
 for(const method of q.payment_methods){
  if(!names.has(method?.id))continue
  const row=node('p',null,'row')
  const low=method.id==='wallet'&&!q.sufficient_balance
  const label=low?t('رصيد غير كافٍ','Solde insuffisant','Insufficient balance'):method.available===true?t('متاح','Disponible','Available'):t('غير متاح','Indisponible','Unavailable')
  row.append(node('span',names.get(method.id)),node('small',label))
  panel.append(row)
 }
 return panel
}
async function testCheckout(){
 if(busy||!review||!account)return
 busy=true;render()
 const id=revision
 if(attempt?.product_id!==offer.id||attempt.quantity!==quantity)attempt={quantity,product_id:offer.id,idempotency_key:crypto.randomUUID()}
 try{
  const data=await request('checkout',attempt)
  if(id!==revision)return
  if(data.dry_run!==true||data.payments_enabled!==false||data.quantity!==quantity||String(data.product_id)!==String(offer.id)||!/^\d+(\.\d+)?$/.test(data.amount_usdt)||typeof data.sufficient_balance!=='boolean')throw Error()
  if(!Array.isArray(data.payment_methods)||!/^\d+(\.\d+)?$/.test(data.unit_amount_usdt))throw Error()
  quote=data
 }catch(e){
  if(id!==revision)return
  if(e.message==='auth'){clearAccount();privateState='auth'}
  const unavailable=t('الكمية غير متوفرة','Quantité indisponible','Quantity unavailable')
  const messages={
   out_of_stock:quantity>1?unavailable:t('نفد المخزون','Épuisé','Sold out'),
   invalid_quantity:unavailable,
   price_unavailable:t('السعر غير متوفر','Prix indisponible','Price unavailable'),
   idempotency_conflict:t('تغيّر الطلب. راجع الاختيار.','Commande modifiée. Vérifiez la sélection.','Order changed. Review your selection.')
  }
  if(e.message==='idempotency_conflict')attempt=null
  quote=messages[e.message]||t('تعذر تأكيد السعر. لم يتم الدفع.','Prix non confirmé. Aucun débit.','Price unavailable. No charge.')
 }finally{if(id===revision){busy=false;render()}}
}
function profile(user){
 const clean=value=>typeof value==='string'?value.trim():''
 const names=[clean(user.first_name),clean(user.last_name)].filter(Boolean)
 const handle=clean(user.username).replace(/^@+/,'')
 const title=names.join(' ')||handle||String(user.id)
 const initials=(names.length?names:[title]).map(part=>Array.from(part)[0]).join('').toUpperCase()
 const avatar=node('div',initials,'avatar')
 avatar.setAttribute('aria-hidden','true')
 const src=catalogImageUrl(user.photo_url)
 if(src){
  const image=node('img')
  image.alt=''
  image.referrerPolicy='no-referrer'
  image.onerror=()=>image.remove()
  image.src=src
  avatar.append(image)
 }
 const section=node('section',null,'identity')
 const full=node('h2',title)
 full.dir='auto'
 section.append(avatar,full)
 if(handle){
  const tag=node('bdi','@'+handle)
  tag.dir='ltr'
  section.append(tag)
 }
 return section
}
function render(){
 document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr'
 const header=node('header'),logo=node('strong');logo.dir='ltr';logo.append(node('em','3A'),'hub')
 header.append(logo,languages())
 const main=node('main')
 app.replaceChildren(header,main)
 const tabs=[t('المتجر','Boutique','Store'),t('طلباتي','Commandes','Orders'),t('الرصيد','Solde','Balance'),t('حسابي','Profil','Profile')]
 const tg=telegram()
 if(tg?.isVersionAtLeast('6.1'))tg.BackButton[offer?'show':'hide']()
 if(offer){
  detail(main)
  if(review&&!account){app.querySelector('.cta').disabled=true;main.append(box(node('p',status(privateState)),retry()))}
  return
 }
 const nav=node('nav')
 tabs.forEach((title,i)=>{
  const btn=button(title,()=>{
   if(!tab)scroll=main.scrollTop
   tab=i;render()
  },tab===i?'on':'')
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  const path=document.createElementNS(svg.namespaceURI,'path')
  svg.setAttribute('viewBox','0 0 24 24');path.setAttribute('d',icons[i]);svg.append(path);btn.prepend(svg)
  nav.append(btn)
 })
 app.append(nav)
 if(!tab){
  if(wallet){
   const balance=button(wallet.balance_usdt+' USDT',()=>{tab=2;render()},'balance')
   balance.prepend(nav.children[2].firstChild.cloneNode(true))
   const label=t('الشحن غير متاح','Recharge indisponible','Top-up unavailable')
   const top=button(label,null,'top')
   top.dir='auto'
   top.setAttribute('aria-label',label)
   top.disabled=true
   header.dir='ltr';header.replaceChildren(balance,top)
  }
  if(state==='ok')store(main)
  else main.append(box(node('p',status(state)),state==='loading'?'':retry()))
  return
 }
 main.className='section'+tab;main.append(node('h1',tabs[tab]))
 if(!account){main.append(box(node('p',status(privateState)),privateState==='loading'?'':retry()));return}
 if(tab===1){
  if(!orders.length)main.append(box(node('p',t('لا توجد طلبات','Aucune commande','No orders yet'))))
  for(const order of orders){
   const title=node('div',null,'row'),meta=node('div',null,'row')
   title.append(node('b',order.product_name),node('em',order.amount+' '+order.currency))
   const label={delivered:t('تم التسليم','Livrée','Delivered'),pending:t('قيد الانتظار','En attente','Pending'),cancelled:t('ملغى','Annulée','Cancelled')}
   meta.append(node('small',order.ref),node('small',order.created_at))
   main.append(box(title,node('p',Object.hasOwn(label,order.status)?label[order.status]:order.status,'badge'),meta))
  }
 }
 if(tab===2){
  const amount=node('h1',wallet.balance_usdt);amount.append(node('em',' '+wallet.currency))
  main.append(box(nav.children[2].firstChild.cloneNode(true),amount,node('small',t('للقراءة فقط','Consultation uniquement','Read only'))))
 }
 if(tab===3){
  main.append(profile(account))
  const settings=box(node('small',t('اللغة','Langue','Language')),languages())
  settings.classList.add('row')
  header.replaceChildren(logo)
  main.append(settings)
 }
 main.append(button(t('تحديث','Actualiser','Refresh'),load))
}
render()
init().catch(()=>{}).finally(()=>{
 const tg=telegram()
 if(tg?.isVersionAtLeast('6.1'))tg.BackButton.onClick(()=>{if(offer)back()})
 const resize=()=>{if(tg?.viewportStableHeight>0)app.style.setProperty('--stable',tg.viewportStableHeight+'px')}
 resize();tg?.onEvent('viewportChanged',resize)
 load()
})
window.addEventListener('pagehide',()=>{revision++;clearAccount();app.replaceChildren()})
window.addEventListener('pageshow',e=>{if(e.persisted){busy=false;load()}})
