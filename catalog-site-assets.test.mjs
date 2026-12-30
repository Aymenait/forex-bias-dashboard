import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogSiteAssets, createPreview, groupCatalogOffers, priceFor } from './catalog-preview.mjs';
const good='https://threeadigi-bot.onrender.com/api/catalog/v1/assets/'+'a'.repeat(64);
const bg='https://threeadigi-bot.onrender.com/api/catalog/v1/assets/'+'b'.repeat(64);
const defaults={icon:null,background:null};
test('no assets or explicit reset gracefully uses previous design',()=>{
 assert.deepEqual(catalogSiteAssets({},'parent:netflix'),defaults);
 assert.deepEqual(catalogSiteAssets({site_assets:{key:'parent:netflix',icon_url:null,background_url:null}},'parent:netflix'),defaults);
});
test('custom icon and background are both optional independent',()=>{
 assert.deepEqual(catalogSiteAssets({site_assets:{key:'parent:netflix',icon_url:good,background_url:bg}},'parent:netflix'),{icon:good,background:bg});
 assert.deepEqual(catalogSiteAssets({site_assets:{key:'parent:netflix',icon_url:good}},'parent:netflix'),{icon:good,background:null});
 assert.deepEqual(catalogSiteAssets({site_assets:{key:'offer:abc',background_url:bg}},'offer:abc'),{icon:null,background:bg});
});
test('mismatched stable grouping keys rejected',()=>{
 for(const key of ['offer:x','family:netflix','parent:other','wrong',null]){
 assert.deepEqual(catalogSiteAssets({site_assets:{key,icon_url:good,background_url:bg}},'parent:netflix'),defaults);
 }
});
test('reject URLs other than the strict approved public hashed WebP endpoint',()=>{
 const evil=['http://threeadigi-bot.onrender.com/api/catalog/v1/assets/'+'a'.repeat(64),good+'?cache=1',good+'#frag',good+'/',good.replace('onrender.com','onrender.com.evil.com'),good.replace('https://','https://evil@'),good.replace('a'.repeat(64),'a'.repeat(63)),good.replace('/api/catalog/v1/assets/','/api/admin/assets/'),'javascript:alert(1)','data:image/svg+xml,<svg/>','//threeadigi-bot.onrender.com/api/catalog/v1/assets/'+'a'.repeat(64),'/api/catalog/v1/assets/'+'a'.repeat(64)];
 for(const u of evil)assert.deepEqual(catalogSiteAssets({site_assets:{key:'parent:x',icon_url:u,background_url:u}},'parent:x'),defaults,u);
});
test('malformed fields are safely ignored individually',()=>{
 for(const bad of [[],{},42,null,undefined,'not a map']){
  assert.deepEqual(catalogSiteAssets({site_assets:bad},'parent:x'),defaults);
 }
 assert.deepEqual(catalogSiteAssets({site_assets:{key:'parent:x',icon_url:{},background_url:bg}},'parent:x'),{icon:null,background:bg});
});
test('official list retains optional metadata and group key varies by parent/family/offer without affecting prices',async()=>{
 const x={id:'abcd1',name:'Netflix',site_parent:{id:'netflix',title:'Netflix'},in_stock:true,price_dzd:250,price_usdt:'1.00',site_assets:{key:'parent:netflix',icon_url:good,background_url:bg}};
 const y={...x,id:'abcd2',price_dzd:550,price_usdt:'2.20'};
 const z={id:'other1',name:'Other',site_family:{id:'other',title:'Other'},in_stock:true,price_dzd:800,price_usdt:'3.2',site_assets:{key:'family:other',icon_url:good}};
 const w={id:'single1',name:'Single',in_stock:true,price_dzd:999,price_usdt:'4',site_assets:{key:'offer:single1',background_url:bg}};
 const c=createPreview({base:'https://threeadigi-bot.onrender.com',bindings:[],fetcher:async()=>({ok:true,json:async()=>({version:1,products:[x,y,z,w]})})});
 const m=await c.list(),g=groupCatalogOffers(m);
 assert.deepEqual(g.map(v=>v.key),['parent:netflix','family:other','offer:single1']);
 assert.deepEqual(g[0].entries.map(e=>catalogSiteAssets(e.offer,g[0].key)),[{icon:good,background:bg},{icon:good,background:bg}]);
 assert.equal(priceFor(m.get('abcd2'),'DZD'),'550');assert.equal(priceFor(m.get('abcd2'),'USDT'),'2.20');
});
