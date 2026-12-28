
/**
 * 3Ahub Order Form & Meta Pixel Optimization Logic
 */

(function () {
    if (window.__threeAhubOrderFormInitialized) {
        return;
    }
    window.__threeAhubOrderFormInitialized = true;

    // 1. Capture FBCLID from URL
    const urlParams = new URLSearchParams(window.location.search);
    const fbclid = urlParams.get('fbclid');
    if (fbclid) {
        localStorage.setItem('fbclid', fbclid);
        console.log('✅ Captured FBCLID:', fbclid);
    }

    // Anti-Duplicate Tracker
    let lastEventTime = 0;
    function canTrack() {
        if (window.MarketCatalogPreviewConfig && window.MarketCatalogPreviewConfig.mode !== 'production') return false;
        const now = Date.now();
        if (now - lastEventTime < 1000) return false; // Block if less than 1 second
        lastEventTime = now;
        return true;
    }

    // 💱 Convert any price to USD for Meta Pixel (1 USD = 250 DZD)
    const DZD_TO_USD_RATE = 250;
    function toPixelUSD(value, currency) {
        const num = parseFloat(value) || 0;
        if (currency === 'USDT') return undefined;
        if (currency === 'USD') return parseFloat(num.toFixed(2));
        return parseFloat((num / DZD_TO_USD_RATE).toFixed(2)); // DZD → USD
    }

    function pixelProductId(name) {
        return String(name || 'product').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }

    // 2. Initialize Modal HTML
    document.addEventListener('DOMContentLoaded', () => {
        const modalHTML = `
            <div id="order-form-modal" class="custom-modal">
                <div class="modal-overlay"></div>
                <div class="modal-content glass-effect">
                    <button class="modal-close" id="close-order-form">&times;</button>
                    <div class="modal-header">
                        <div id="social-proof" class="social-proof-badge">
                            <span>🔥 12 people ordered today</span>
                        </div>
                        <h2 id="order-form-title">إتمام الطلب</h2>
                        <p id="order-form-subtitle">يرجى ملء البيانات للمتابعة إلى الواتساب</p>
                    </div>

                    <!-- Product Summary Card -->
                    <div id="product-summary" class="product-summary">
                        <span id="summary-product">📦 ---</span>
                        <span id="summary-price" class="summary-price">💰 ---</span>
                    </div>

                    <form id="order-info-form">
                        <div class="form-group input-validated">
                            <label for="customer-name" data-i18n="form.name">الاسم الكامل</label>
                            <div class="input-wrapper">
                                <input type="text" id="customer-name" name="name" required placeholder="e.g. John Doe">
                                <span class="field-status" id="name-status"></span>
                            </div>
                        </div>
                        <div class="form-group input-validated">
                            <label for="customer-contact" data-i18n="form.contact">رقم الهاتف (أو الإيميل)</label>
                            <div class="phone-input-group">
                                <select id="country-code" class="country-select">
                                    <optgroup label="North Africa">
                                        <option value="+213">🇩🇿 +213 (Algeria)</option>
                                        <option value="+212">🇲🇦 +212 (Morocco)</option>
                                        <option value="+216">🇹🇳 +216 (Tunisia)</option>
                                        <option value="+218">🇱🇾 +218 (Libya)</option>
                                        <option value="+222">🇲🇷 +222 (Mauritania)</option>
                                    </optgroup>
                                    <optgroup label="Middle East">
                                        <option value="+966">🇸🇦 +966 (Saudi Arabia)</option>
                                        <option value="+971">🇦🇪 +971 (UAE)</option>
                                        <option value="+20">🇪🇬 +20 (Egypt)</option>
                                        <option value="+974">🇶🇦 +974 (Qatar)</option>
                                        <option value="+965">🇰🇼 +965 (Kuwait)</option>
                                        <option value="+968">🇴🇲 +968 (Oman)</option>
                                        <option value="+962">🇯🇴 +962 (Jordan)</option>
                                        <option value="+961">🇱🇧 +961 (Lebanon)</option>
                                        <option value="+964">🇮🇶 +964 (Iraq)</option>
                                    </optgroup>
                                    <optgroup label="Europe & World">
                                        <option value="+33">🇫🇷 +33 (France)</option>
                                        <option value="+34">🇪🇸 +34 (Spain)</option>
                                        <option value="+39">🇮🇹 +39 (Italy)</option>
                                        <option value="+49">🇩🇪 +49 (Germany)</option>
                                        <option value="+44">🇬🇧 +44 (UK)</option>
                                        <option value="+1">🇺🇸 +1 (USA / Canada)</option>
                                        <option value="+90">🇹🇷 +90 (Turkey)</option>
                                    </optgroup>
                                    <option value="">🌎 Other</option>
                                </select>
                                <input type="text" id="customer-contact" name="contact" required placeholder="770XXXXXX أو الإيميل">
                            </div>
                        </div>
                        <input type="hidden" id="order-product-name">
                        <input type="hidden" id="order-product-price">
                        <input type="hidden" id="order-product-currency">
                        <span class="field-status" id="contact-status" style="display:block; text-align:right; margin-top:4px; font-size:0.75rem;"></span>
                        <button type="submit" class="submit-order-btn">
                            <span data-i18n="form.submit">تأكيد ومتابعة للواتساب</span>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                                <path d="M5 12h14M12 5l7 7-7 7"/>
                            </svg>
                        </button>
                    </form>
                    <p class="modal-footer-text" data-i18n="form.footer">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" style="margin-bottom: -2px;">
                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                            <path d="M7 11V7a5 5 0 0110 0v4"></path>
                        </svg>
                        بياناتك آمنة ومحمية
                    </p>

                    <!-- Trust Badges -->
                    <div class="trust-badges">
                        <div class="trust-item">
                            <div class="trust-icon">🛡️</div>
                            <span id="trust-1">ضمان 100%</span>
                        </div>
                        <div class="trust-item">
                            <div class="trust-icon">⚡</div>
                            <span id="trust-2">تسليم فوري</span>
                        </div>
                        <div class="trust-item">
                            <div class="trust-icon">💬</div>
                            <span id="trust-3">دعم 24/7</span>
                        </div>
                    </div>

                    <!-- Success Screen (hidden by default) -->
                    <div id="success-screen" class="success-screen" style="display:none;">
                        <div class="success-checkmark">
                            <svg width="60" height="60" viewBox="0 0 24 24" fill="none">
                                <circle cx="12" cy="12" r="11" stroke="#4ade80" stroke-width="2" opacity="0.3"/>
                                <path d="M7 12.5l3 3 7-7" stroke="#4ade80" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="check-path"/>
                            </svg>
                        </div>
                        <h3 id="success-title">✅ تم بنجاح!</h3>
                        <p id="success-subtitle">جاري التحويل إلى الواتساب...</p>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);

        // Event Listeners
        const modal = document.getElementById('order-form-modal');
        const closeBtn = document.getElementById('close-order-form');
        const form = document.getElementById('order-info-form');

        closeBtn.addEventListener('click', () => {
            modal.classList.remove('show');
        });

        // Overlay click DISABLED — only the ✕ button closes the modal

        form.addEventListener('submit', handleOrderSubmit);

        // ── 1. LIVE VALIDATION ──────────────────────────────────────
        const nameInput = document.getElementById('customer-name');
        const contactInput = document.getElementById('customer-contact');
        const nameStatus = document.getElementById('name-status');
        const contactStatus = document.getElementById('contact-status');

        nameInput.addEventListener('input', () => {
            const val = nameInput.value.trim();
            if (val.length >= 2) {
                nameStatus.textContent = '✅';
                nameStatus.style.color = '#4ade80';
            } else if (val.length > 0) {
                nameStatus.textContent = '❌';
                nameStatus.style.color = '#f87171';
            } else {
                nameStatus.textContent = '';
            }
        });

        contactInput.addEventListener('input', () => {
            const val = contactInput.value.trim();
            const isEmail = val.includes('@');
            const isPhone = /^\d{5,}$/.test(val.replace(/\s/g, ''));
            if (isEmail || isPhone) {
                contactStatus.textContent = '✅ Looks good!';
                contactStatus.style.color = '#4ade80';
            } else if (val.length > 2) {
                contactStatus.textContent = '❌ Enter a valid phone or email';
                contactStatus.style.color = '#f87171';
            } else {
                contactStatus.textContent = '';
            }
        });

        // ── 2. SWIPE TO CLOSE (mobile) ──────────────────────────────
        // Only trigger when user is at the TOP of modal content (scrollTop ≈ 0)
        // and swipes down a significant distance (150px+)
        const modalContent = modal.querySelector('.modal-content');
        let touchStartY = 0;
        let swipeEnabled = false;
        modalContent.addEventListener('touchstart', (e) => {
            touchStartY = e.touches[0].clientY;
            // Only allow swipe-close if content is scrolled to the very top
            swipeEnabled = modalContent.scrollTop <= 5;
        }, { passive: true });
        modalContent.addEventListener('touchmove', (e) => {
            if (!swipeEnabled) return;
            const delta = e.touches[0].clientY - touchStartY;
            if (delta > 0) {
                modalContent.style.transform = `translateY(${Math.min(delta * 0.4, 100)}px)`;
                modalContent.style.transition = 'none';
            }
        }, { passive: true });
        modalContent.addEventListener('touchend', (e) => {
            const delta = e.changedTouches[0].clientY - touchStartY;
            modalContent.style.transition = '';
            modalContent.style.transform = '';
            // Require 150px+ deliberate swipe AND must have been at scroll top
            if (swipeEnabled && delta > 150) {
                modal.classList.remove('show');
            }
            swipeEnabled = false;
        });

        // ── 3. AUTO-FILL from localStorage ─────────────────────────
        const savedName = localStorage.getItem('3ahub_name');
        const savedContact = localStorage.getItem('3ahub_contact');
        const savedCode = localStorage.getItem('3ahub_code');
        if (savedName) nameInput.value = savedName;
        if (savedContact) contactInput.value = savedContact;
        if (savedCode) {
            const sel = document.getElementById('country-code');
            if (sel) sel.value = savedCode;
        }

        // Setup Translation for the form
        if (window.i18n) {
            translateForm();
        }
    });

    function translateForm() {
        const translations = {
            ar: {
                title: 'إتمام الطلب',
                subtitle: 'يرجى ملء البيانات للمتابعة إلى الواتساب',
                name: 'الاسم الكامل',
                contact: 'رقم الهاتف (أو الإيميل)',
                placeholderContact: '770XXXXXX أو الإيميل',
                submit: 'تأكيد ومتابعة للواتساب',
                footer: 'بياناتك آمنة ومحمية',
                redirecting: 'جاري التحويل... ⏳',
                social: '🔥 طلب ${n} زبائن هذا المنتج اليوم',
                trust1: 'ضمان 100%',
                trust2: 'تسليم فوري',
                trust3: 'دعم 24/7'
            },
            en: {
                title: 'Complete Order',
                subtitle: 'Please fill in your details to continue to WhatsApp',
                name: 'Full Name',
                contact: 'Phone Number (or Email)',
                placeholderContact: '770XXXXXX or Email',
                submit: 'Confirm & Continue to WhatsApp',
                footer: 'Your data is safe and protected',
                redirecting: 'Redirecting... ⏳',
                social: '🔥 ${n} people ordered this today',
                trust1: '100% Guarantee',
                trust2: 'Instant Delivery',
                trust3: '24/7 Support'
            },
            fr: {
                title: 'Finaliser la commande',
                subtitle: 'Veuillez remplir vos coordonnées pour continuer vers WhatsApp',
                name: 'Nom complet',
                contact: 'Numéro de téléphone (ou Email)',
                placeholderContact: '770XXXXXX ou Email',
                submit: 'Confirmer et continuer sur WhatsApp',
                footer: 'Vos données sont sécurisées et protégées',
                redirecting: 'Redirection... ⏳',
                social: '🔥 ${n} personnes ont commandé aujourd\'hui',
                trust1: 'Garantie 100%',
                trust2: 'Livraison Instantanée',
                trust3: 'Support 24/7'
            }
        };

        const lang = window.currentLang || 'ar';
        const t = translations[lang] || translations.ar;

        // Random Social Proof Number between 8 and 25
        const randomNum = Math.floor(Math.random() * (25 - 8 + 1)) + 8;

        document.getElementById('order-form-title').innerText = t.title;
        document.getElementById('order-form-subtitle').innerText = t.subtitle;
        document.querySelector('label[for="customer-name"]').innerText = t.name;
        document.querySelector('label[for="customer-contact"]').innerText = t.contact;
        document.getElementById('customer-contact').placeholder = t.placeholderContact;
        document.querySelector('.submit-order-btn span').innerText = t.submit;
        document.querySelector('.modal-footer-text').innerHTML = `
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" style="margin-bottom: -2px;">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0110 0v4"></path>
            </svg>
            ${t.footer}
        `;

        document.getElementById('social-proof').innerText = t.social.replace('${n}', randomNum);
        document.getElementById('trust-1').innerText = t.trust1;
        document.getElementById('trust-2').innerText = t.trust2;
        document.getElementById('trust-3').innerText = t.trust3;

        // Populate Product Summary Card
        const productName = document.getElementById('order-product-name')?.value;
        const price = document.getElementById('order-product-price')?.value;
        const currency = document.getElementById('order-product-currency')?.value || 'DZD';
        const currSym = currency === 'USD' ? '$' : currency === 'USDT' ? 'USDT' : 'DA';

        const summaryEl = document.getElementById('product-summary');
        if (summaryEl && productName && productName !== '') {
            summaryEl.style.display = '';
            document.getElementById('summary-product').innerText = '📦 ' + productName;
            document.getElementById('summary-price').innerText = '💰 ' + price + ' ' + currSym;
        } else if (summaryEl) {
            summaryEl.style.display = 'none';
        }
    }

    // Intercept original order functions
    let previewOfferId = null;
    const originalOrderProduct = window.orderProduct;
    const originalRedirectToWhatsApp = window.redirectToWhatsApp;

    window.orderProduct = function (arg1) {
        previewOfferId = null;
        console.log('🚀 Intercepted orderProduct with:', arg1);

        let productName = '';
        let price = 0;
        let currency = (window.currencyManager && window.currencyManager.currentCurrency) || 'DZD';

        // Check if we are on a landing page (which uses orderProduct(method))
        if (typeof PRODUCT_CONFIG !== 'undefined' && typeof currentDuration !== 'undefined') {
            const config = PRODUCT_CONFIG[currentDuration];

            // Determine product name based on page context
            if (window.location.pathname.includes('adobe')) productName = `Adobe Creative Cloud (${currentDuration})`;
            else if (window.location.pathname.includes('chatgpt')) productName = `ChatGPT Premium (${currentDuration})`;
            else if (window.location.pathname.includes('canva')) productName = `Canva Pro (${currentDuration})`;
            else if (window.location.pathname.includes('capcut')) productName = `CapCut Pro (${currentDuration})`;
            else if (window.location.pathname.includes('gamma')) productName = `Gamma AI (${currentDuration})`;
            else productName = document.title.split('-')[0].trim() + ` (${currentDuration})`;

            const isUSDPage = localStorage.getItem('currency') === 'USD' || window.location.search.includes('USD');
            price = isUSDPage ? config.usd : config.dzd;
            currency = isUSDPage ? 'USD' : 'DZD';
        } else {
            // Standard homepage/catalog orderProduct(productName)
            productName = arg1;

            if (typeof PRODUCTS !== 'undefined') {
                // Try by ID first
                let product = PRODUCTS[productName];

                // Then by name
                if (!product) {
                    product = Object.values(PRODUCTS).find(p => p.name === productName);
                }

                if (product) {
                    price = currency === 'USD' ? product.price_usd : product.price_dzd;
                    if (product.name) productName = product.name;
                }
            }

            if (!price) {
                const activeButton = document.activeElement?.closest?.('[data-product]');
                if (activeButton && activeButton.dataset.product === productName) {
                    price = currency === 'USD'
                        ? activeButton.dataset.priceUsd
                        : activeButton.dataset.price;
                }
            }

            if (!price) {
                const buttons = document.querySelectorAll(`[onclick*="orderProduct('${productName}')"]`);
                buttons.forEach(btn => {
                    const card = btn.closest('.product-card');
                    if (card) {
                        const priceTag = card.querySelector('.price-tag');
                        if (priceTag) {
                            const attr = currency === 'USD' ? 'data-price-usd' : 'data-price-dzd';
                            const p = priceTag.getAttribute(attr);
                            if (p) price = p;
                        }
                    }
                });
            }
        }

        // 1. Track InitiateCheckout (always in USD) — Pixel + CAPI
        if (window.metaPixel && canTrack()) {
            const usdValue = toPixelUSD(price, currency);
            window.metaPixel.trackEvent('InitiateCheckout', {
                content_name: productName,
                content_ids: [pixelProductId(productName)],
                content_type: 'product',
                ...(usdValue === undefined ? {} : { value: usdValue, currency: 'USD' }),
                num_items: 1
            });

        }

        showOrderForm(productName, price, currency);
    };

    function showOrderForm(productName, price, currency) {
        // 2. Populate and Show Modal
        document.getElementById('order-product-name').value = productName;
        document.getElementById('order-product-price').value = price;
        document.getElementById('order-product-currency').value = currency;

        // Reset: show form, hide success screen
        document.getElementById('order-info-form').style.display = '';
        document.querySelector('.modal-footer-text').style.display = '';
        document.querySelector('.trust-badges').style.display = '';
        document.getElementById('success-screen').style.display = 'none';

        translateForm(); // Refresh translation + populate product summary
        document.getElementById('order-form-modal').classList.add('show');
    }

    // 3. Global Interceptor for direct WhatsApp links
    document.addEventListener('click', function (e) {
        const target = e.target.closest('a');
        if (target && target.href && target.href.includes('wa.me')) {
            // Check if this link should be intercepted (ignore if it's already inside our modal)
            if (target.closest('.custom-modal')) return;

            e.preventDefault();
            console.log('🔗 Intercepted direct WhatsApp link:', target.href);

            // Try to guess product name from the page or link text
            let productName = target.innerText.replace(/🚀|اطلب الآن|اشترك الآن|Order Now/gi, '').trim();
            if (!productName || productName.length < 3) {
                productName = document.title.split('-')[0].trim();
            }

            // Trigger the intercepted orderProduct logic
            window.orderProduct(productName);
        }
    }, true);

    // Also intercept special product order functions
    const specialFunctions = [
        'orderAdobe', 'orderChatGPT', 'orderCapcut', 'orderGamma',
        'orderNetflix', 'orderCanva', 'orderGemini', 'orderYouTube', 'orderDuolingo',
        'orderHma', 'orderCursor', 'orderScispace', 'orderLovable'
    ];

    specialFunctions.forEach(funcName => {
        // Use an interval to catch functions even if they load slowly
        let attempts = 0;
        const interval = setInterval(() => {
            if (window[funcName]) {
                const original = window[funcName];
                window[funcName] = function () {
                    const originalRedirect = window.redirectToWhatsApp;
                    window.redirectToWhatsApp = function (name, price, currency) {
                        previewOfferId = null;
                        document.getElementById('order-product-name').value = name;
                        document.getElementById('order-product-price').value = price;
                        document.getElementById('order-product-currency').value = currency;

                        if (window.metaPixel && canTrack()) {
                            const usdValue = toPixelUSD(price, currency);
                            window.metaPixel.trackEvent('InitiateCheckout', {
                                content_name: name,
                                content_ids: [pixelProductId(name)],
                                content_type: 'product',
                                ...(usdValue === undefined ? {} : { value: usdValue, currency: 'USD' }),
                                num_items: 1
                            });
                            console.log('🎯 Meta Pixel tracked: InitiateCheckout (Special)');
                        }
                        translateForm();
                        document.getElementById('order-form-modal').classList.add('show');
                        window.redirectToWhatsApp = originalRedirect;
                    };
                    original();
                };
                clearInterval(interval);
            }
            if (++attempts > 20) clearInterval(interval);
        }, 500);
    });

    // One delegated handler keeps Order Now working for static and Firebase-rendered cards.
    document.addEventListener('click', function (e) {
        const button = e.target.closest('.order-btn, .mobile-expand-actions button');
        if (!button || button.disabled) return;

        const href = button.getAttribute('href');
        if (button.tagName === 'A' && href && href !== '#') return;

        const inlineAction = button.getAttribute('onclick') || '';
        const shouldHandleDirectly = !inlineAction || inlineAction.includes('orderProduct(');
        if (!shouldHandleDirectly) return;

        const productName = button.dataset.product;
        if (!productName || typeof window.orderProduct !== 'function') return;

        e.preventDefault();
        e.stopPropagation();
        window.orderProduct(productName);
    }, true);

    // Intercept window.open for WhatsApp links as a final fallback
    const originalOpen = window.open;
    window.open = function (url, target, features) {
        if (typeof url === 'string' && url.includes('wa.me')) {
            // Check if we are currently handling a form submission (don't intercept our own redirect)
            // We use a custom flag on the form to signal submission
            const form = document.getElementById('order-info-form');
            if (form && form.dataset.submitting === 'true') {
                return originalOpen.apply(window, arguments);
            }

            console.log('🌐 Intercepted window.open for WhatsApp:', url);
            window.orderProduct(document.title.split('-')[0].trim());
            return null;
        }
        return originalOpen.apply(window, arguments);
    };

    const catalogPreview = window.MarketCatalogPreviewConfig
        ? import('./catalog-preview.mjs?v=single-currency').then(module => {
            const config = window.MarketCatalogPreviewConfig;
            const client = module.createPreview(config);
            const currencyPicker = document.getElementById('catalog-currency');
            let storage;
            try { storage = window.localStorage; } catch {}
            const currency = module.createCatalogCurrency({
                storage,
                onChange(value) {
                    if (currencyPicker) currencyPicker.value = value;
                    document.dispatchEvent(new Event('catalog-currency-change'));
                }
            });
            const catalogCurrency = currency.get;
            if (currencyPicker) {
                currencyPicker.value = currency.get();
                currencyPicker.parentElement.hidden = false;
                currencyPicker.addEventListener('change', () => currency.select(currencyPicker.value));
            }
            const updateCurrencyLabel = () => {
                const labels = {fr: 'Devise', ar: 'العملة', en: 'Currency'};
                const label = currencyPicker?.parentElement.querySelector('span');
                if (label) label.textContent = labels[document.documentElement.lang] || labels.en;
            };
            updateCurrencyLabel();
            const regionReady = currency.detect();
            const hero = module.renderPreview(client, document, catalogCurrency, false);
            hero.then(render => {
                const observer = new MutationObserver(records => {
                    if (records.some(record => record.type === 'attributes' && record.attributeName === 'lang')) {
                        updateCurrencyLabel();
                    }
                    render();
                });
                observer.observe(document.documentElement, {
                    subtree: true, childList: true, attributes: true,
                    attributeFilter: ['lang', 'data-catalog-offer', 'data-catalog-currency']
                });
                document.addEventListener('click', () => setTimeout(render, 0));
                document.addEventListener('catalog-currency-change', render);
                render();
            });
            module.mountDigitalCatalog({
                client: {
                    async list() {
                        const [offers] = await Promise.all([client.list(), regionReady]);
                        return offers;
                    }
                },
                root: document,
                metadata: window.MarketCatalogPreviewConfig.metadata || {},
                currency: catalogCurrency,
                onSnapshot: offers => hero.then(render => render(offers)),
                onOrder(offer, currency, price) {
                    previewOfferId = offer.id;
                    showOrderForm(offer.name, price, currency);
                }
            });
            return client;
        }).catch(() => null)
        : null;

    async function handleOrderSubmit(e) {
        e.preventDefault();
        const form = e.target;

        if (form.dataset.submitting === 'true') return;
        form.dataset.submitting = 'true';

        const submitBtn = form.querySelector('.submit-order-btn');
        const name = document.getElementById('customer-name').value.trim();
        const contactRaw = document.getElementById('customer-contact').value.trim();
        const countryCode = document.getElementById('country-code').value;

        // Build final contact string
        let contact = contactRaw;
        // If it looks like a phone number (no @), prepend country code
        if (!contactRaw.includes('@')) {
            // Remove leading zero if present in the rest of number
            let cleanNum = contactRaw.replace(/\D/g, '');
            if (cleanNum.startsWith('0')) cleanNum = cleanNum.slice(1);
            contact = countryCode + cleanNum;
        }

        // Simple Validation
        if (contactRaw.length < 5) {
            alert(window.currentLang === 'ar' ? 'يرجى إدخال بيانات صحيحة' : 'Please enter valid contact details');
            form.dataset.submitting = 'false';
            return;
        }

        // Set Loading State
        form.dataset.submitting = 'true';
        submitBtn.disabled = true;
        const originalBtnText = submitBtn.innerHTML;
        submitBtn.innerHTML = window.currentLang === 'ar' ? 'جاري التحويل... ⏳' : 'Redirecting... ⏳';

        const productName = document.getElementById('order-product-name').value;
        const price = document.getElementById('order-product-price').value;
        const currency = document.getElementById('order-product-currency').value;
        if (catalogPreview) {
            const client = await catalogPreview;
            const result = client ? await client.check({
                path: location.pathname, name: productName, currency, shownPrice: price, offerId: previewOfferId
            }) : { status: 'unavailable' };

            if (result.status !== 'ok') {
                submitBtn.innerHTML = originalBtnText;
                const changed = result.status === 'changed';
                if (changed) {
                    document.getElementById('order-product-price').value = result.price;
                    translateForm();
                }
                const messages = {
                    ar: ['العرض غير متاح أو تعذّر التحقق من السعر.', 'تغيّر السعر. راجع السعر الجديد ثم أكّد مرة أخرى.'],
                    fr: ['Offre indisponible ou prix non vérifiable.', 'Le prix a changé. Vérifiez-le, puis confirmez à nouveau.'],
                    en: ['Offer unavailable or price could not be verified.', 'The price changed. Review it and confirm again.']
                };
                form.dataset.submitting = 'false';
                submitBtn.disabled = false;
                alert((messages[document.documentElement.lang] || messages.en)[changed ? 1 : 0]);
                return;
            }

            if (window.MarketCatalogPreviewConfig.mode !== 'production') {
                // Preview only: continue neither to Firebase nor payment/analytics.
                form.dataset.submitting = 'false';
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalBtnText;
                form.dispatchEvent(new CustomEvent('catalog-preview-confirmed', {
                    bubbles: true, detail: { price: result.price, currency }
                }));
                return;
            }
        }
        const fbclid = localStorage.getItem('fbclid') || '';

        // 💾 Save to localStorage for next auto-fill
        localStorage.setItem('3ahub_name', name);
        localStorage.setItem('3ahub_contact', contactRaw);
        localStorage.setItem('3ahub_code', countryCode);

        // 1. Send Lead Event — Pixel + CAPI with hashed Advanced Matching
        if (window.metaPixel) {
            const isEmail = contactRaw.includes('@');
            const userData = await window.metaPixel.buildUserData({
                email: isEmail ? contactRaw : '',
                phone: isEmail ? '' : contactRaw,
                countryCode: countryCode,
                firstName: name.split(' ')[0],
                lastName: name.split(' ').slice(1).join(' '),
                externalId: fbclid
            });

            // Re-init pixel with hashed advanced matching for the rest of the session
            if (typeof fbq !== 'undefined') {
                fbq('init', window.metaPixel.PIXEL_ID, userData);
            }

            const usdValueLead = toPixelUSD(price, currency);
            window.metaPixel.trackEvent('Lead', {
                content_name: productName,
                content_ids: [pixelProductId(productName)],
                content_type: 'product',
                ...(usdValueLead === undefined ? {} : { value: usdValueLead, currency: 'USD' }),
                content_category: 'Prospect',
                lead_type: 'order_form'
            }, userData);

        }

        // 2. Save to Firebase — FIRE AND FORGET (no await, runs in background)
        if (window.db) {
            const { collection, addDoc, serverTimestamp } = window.firebaseFirestore || window.firebaseModules;
            addDoc(collection(window.db, "leads"), {
                name: name,
                contact: contact,
                product: productName,
                price: price,
                currency: currency,
                fbclid: fbclid,
                source: window.location.pathname,
                timestamp: serverTimestamp(),
                status: 'new'
            }).then(() => console.log('📦 Lead saved to Firebase'))
                .catch(err => console.error('❌ Firebase save error:', err));
        }

        // 3. Build Thank You URL immediately (before showing success screen)
        const lang = window.currentLang || 'ar';

        localStorage.setItem('3ahub_last_product', productName);
        localStorage.setItem('3ahub_last_price', price);
        localStorage.setItem('3ahub_last_currency', currency);

        const tyParams = new URLSearchParams({
            product: productName,
            price: price,
            currency: currency
        });
        const tyUrl = `thank-you.html?${tyParams.toString()}`;

        // 4. Show SUCCESS screen instantly — redirect after 800ms only
        const successTitles = { ar: '✅ تم بنجاح!', en: '✅ Success!', fr: '✅ Succès !' };
        const successSubs = { ar: 'جاري التحويل...', en: 'Redirecting...', fr: 'Redirection...' };

        document.getElementById('order-info-form').style.display = 'none';
        document.querySelector('.modal-footer-text').style.display = 'none';
        document.querySelector('.trust-badges').style.display = 'none';
        document.getElementById('product-summary').style.display = 'none';

        const successScreen = document.getElementById('success-screen');
        successScreen.style.display = 'flex';
        document.getElementById('success-title').innerText = successTitles[lang] || successTitles.ar;
        document.getElementById('success-subtitle').innerText = successSubs[lang] || successSubs.ar;

        // ⚡ Redirect after 800ms (was 1500ms)
        setTimeout(() => {
            window.location.href = tyUrl;
        }, 800);
    }

})();
