"""Deterministic Firebase variant; does not deploy or modify source."""
from pathlib import Path
import re, shutil, json, sys, urllib.request
src=Path(__file__).resolve().parents[1]
if len(sys.argv)!=2: raise SystemExit('Usage: python scripts/build-firebase-hosting.py NEW_OUTPUT_DIRECTORY')
dest=Path(sys.argv[1]).resolve()
if dest.exists(): raise SystemExit('Use a fresh output directory to avoid stale files')
pub=dest/'public'
pub.mkdir(parents=True,exist_ok=True)
pages=['index.html','admin.html','admin_dashboard.html','reviews.html','games_landing.html','resellers.html','thank-you.html','native-checkout.html','leads.html']+[p.name for p in src.glob('*_landing.html')]
# Explicit runtime files; no scripts, tests, backups, server source, zips, or logs.
runtime='admin-product-controller.js admin-product-model.js admin-product-ui.js admin-redesign.css admin-validation.js admin.css admin.js approved-hero.css approved-hero.js availability-ui.js catalog-hero.css catalog-preview.mjs chat-widget.css chat-widget.js chatgpt_reviews.js chatgpt_translations.js checkout-payment-guide.mjs currency-config.js currency-manager.js data-migration.js firebase-products-loader.js homepage-redesign.css homepage-redesign.min.css international-expansion-init.js landing-page-products.js landing-pages.css logo-new.png logo-new.jpeg logo.png media-ui.js meta-pixel.js modal_functions.js native-checkout-api.mjs native-checkout-live.mjs native-checkout-session.mjs native-checkout.mjs order-form.css order-form.js order-form.min.css payment-manager.js payment-ui.js premium-catalog-wide.css premium-games.css premium-storefront.css product-id-utils.js product-loader.js product-translations-ui.js products-api.js products-data.js reviews-page.js reviews-translations.js script.js site-gate.css site-gate.js steam-games-admin.js steam-games-data.js style-mobile-enhanced.css style-mobile-enhanced.min.css style-premium-updates.css style.css style.min.css sub-offers-ui.js sync-manager.js translation-manager.js translations.js robots.txt sitemap.xml'.split()
for name in sorted(set(pages+runtime)):
    p=src/name
    if not p.is_file(): raise RuntimeError(name)
    shutil.copy2(p,pub/name)
for name in ['assets','approved-assets','animation-lossless','screenshots','app','miniapp','miniapp-preview']:
    shutil.copytree(src/name,pub/name,dirs_exist_ok=True)
# Mini App's existing API implements same Telegram HMAC verification, exact
# allowed origins and no real payments. Preserve checks in the client too.
p=pub/'miniapp/api.js'
s=p.read_text().replace("const url='/api/miniapp/'+route","const primary=['marketalgeria.store','www.marketalgeria.store'].includes(location.hostname); const url=route==='products' ? (primary?'https://threeadigi-bot.onrender.com/api/catalog/v1':'/preview-catalog/v1.json') : 'https://threeadigi-bot.onrender.com/api/miniapp/'+route")
s=s.replace("const data=await response.json()","const data=await response.json()\n if(route==='session'&&(data.payments_enabled!==false||data.checkout_dry_run!==true))throw Error('offline')\n if(route==='checkout'&&(data.payments_enabled!==false||data.dry_run!==true))throw Error('offline')")
assert '/api/catalog/v1' in s and 'checkout_dry_run' in s
p.write_text(s)
# Mini App previously used only same-origin Cloudflare relay. On Firebase,
# allow only the exact existing Render API hostname in CSP for direct calls.
p=pub/'miniapp/index.html'; s=p.read_text()
assert "connect-src 'self';" in s
s=s.replace("connect-src 'self';","connect-src 'self' https://threeadigi-bot.onrender.com;")
p.write_text(s)
# Optional analytics stays at the existing owner's CAPI service; no token is copied.
p=pub/'meta-pixel.js'; s=p.read_text(); assert "var CAPI_ENDPOINT = '/capi';" in s
s=s.replace("var CAPI_ENDPOINT = '/capi';","var CAPI_ENDPOINT = 'https://forex-bias-dashboard.pages.dev/capi';")
# Do not collect analytics from the Firebase-generated host.
s=s.replace("'use strict';","'use strict';\n    if (!['marketalgeria.store','www.marketalgeria.store'].includes(location.hostname)) return;",1)
p.write_text(s)
# Existing read-only location endpoint, manually selected currency always wins.
p=pub/'catalog-preview.mjs'; s=p.read_text(); assert "fetcher('/api/catalog-currency'," in s
s=s.replace("fetcher('/api/catalog-currency',","fetcher('https://forex-bias-dashboard.pages.dev/api/catalog-currency',")
s=s.replace("const catalog = new URL('/api/catalog/v1', base);", "const catalog = new URL('/api/catalog/v1', base);\n    if(typeof location!=='undefined' && base===location.origin && !['marketalgeria.store','www.marketalgeria.store'].includes(location.hostname)) catalog.pathname='/preview-catalog/v1.json';")
p.write_text(s)
# No real orders can be created on the generated hosting domain. Preview still
# uses current site design and a public catalog snapshot, not stored private data.
with urllib.request.urlopen('https://threeadigi-bot.onrender.com/api/catalog/v1',timeout=30) as resp:
    raw=json.load(resp)
if not isinstance(raw.get('products'),list) or not raw['products']: raise RuntimeError('No public catalog received')
cat_keys={'category','duration','duration_days','id','image_url','in_stock','name','price_dzd','price_usdt','site_assets','site_family','site_parent','site_subgroup','warranty_days','website_description','website_details','website_links'}
snap={'version':1,'products':[{k:v for k,v in x.items() if k in cat_keys} for x in raw['products']]}
api=pub/'preview-catalog';api.mkdir(exist_ok=True);(api/'v1.json').write_text(json.dumps(snap,ensure_ascii=False))
p=pub/'index.html'; s=p.read_text(); s=s.replace("document.documentElement.classList.add('catalog-preview-active');","document.documentElement.classList.add('catalog-preview-active');\n        const isCanonicalStore = ['marketalgeria.store','www.marketalgeria.store'].includes(location.hostname);")
s=s.replace("mode: new URLSearchParams(location.search).get('catalog-preview') === '1'","mode: !isCanonicalStore || new URLSearchParams(location.search).get('catalog-preview') === '1'")
s=s.replace("nativeCheckout: new URLSearchParams(location.search).get('catalog-preview') !== '1'","nativeCheckout: isCanonicalStore && new URLSearchParams(location.search).get('catalog-preview') !== '1'")
s=s.replace("base: 'https://threeadigi-bot.onrender.com',","base: isCanonicalStore ? 'https://threeadigi-bot.onrender.com' : location.origin,")
assert 'isCanonicalStore' in s
staging_guard = '''<script>if (!isCanonicalStore) { document.addEventListener('DOMContentLoaded',()=>{const b=document.createElement('aside');b.style.cssText='position:fixed;bottom:64px;left:12px;right:12px;z-index:2147483000;border:1px solid #d1af55;text-align:center;padding:8px;border-radius:10px;background:#181817;color:#fff;pointer-events:none';b.textContent='TEST HÉBERGEMENT — Paiement désactivé';document.body.append(b);});document.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation()},true); }</script>'''
s=s.replace('</head>',staging_guard+'</head>',1)
p.write_text(s)
# Guard direct checkout on staging; production unchanged.
p=pub/'native-checkout.html'; s=p.read_text();s=s.replace('<head>','<head><script>if(!["marketalgeria.store","www.marketalgeria.store"].includes(location.hostname))location.replace("/");</script>',1);p.write_text(s)
# Preserve the paused PWA. It remains disabled; do not redirect auth/cookie
# requests across origins or accidentally turn it on.
config={'hosting':{'site':'3ahub-marketalgeria','public':'public','ignore':['firebase.json','**/.*','**/node_modules/**'],'cleanUrls':True,'headers':[{'source':'**/*.@(js|mjs|html|css)','headers':[{'key':'Cache-Control','value':'no-cache'}]},{'source':'/miniapp/**','headers':[{'key':'Cache-Control','value':'no-store'}]},{'source':'/app/sw.js','headers':[{'key':'Cache-Control','value':'no-cache'}]}]}}
(dest/'firebase.json').write_text(json.dumps(config,indent=2))
print(len(list(pub.rglob('*'))),'entries,',len(snap['products']),'snapshot products')
