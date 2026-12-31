# 3Ahub Firebase Hosting

The storefront is built from the `create-product-catalog-website` branch. Use an empty output directory outside the checkout:

```sh
python scripts/build-firebase-hosting.py /tmp/3ahub-firebase-build
cd /tmp/3ahub-firebase-build
firebase deploy --only hosting --project the-real-world-review
```

The generated `firebase.json` names **3ahub-marketalgeria** explicitly. Do not deploy the repository root, the default Firebase Hosting site, Firestore rules, or Storage rules. Firebase-generated domains are previews; live checkout uses only marketalgeria.store / www.marketalgeria.store. The Telegram bot admin and live inventory, prices, payment and checkout backend stay on Render. The paused PWA stays paused. Country currency detection and Meta CAPI are retained at the existing owner-controlled Cloudflare Pages service; the browser fallback currency remains DZD and manual choice takes priority. Do not remove that Pages service until these dependencies are ported. Keep Cloudflare Pages available for rollback. No credentials in source or CI.

Before cutover, check that both Firebase-managed HTTPS certificates are ready, verify the live-origin catalog and checkout quote endpoints, and test the Mini App with valid Telegram init data without submitting a payment. After cutover verify root and www DNS/TLS, storefront, reviews and games; check anonymous session rejection and verify the Mini App in Telegram. Restore old proxied CNAME records if there is a critical failure. Use Firebase Hosting's previous-version rollback for a broken release. Do not enable PWA payments or change stock, balances or prices during hosting migration.
