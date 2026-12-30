import {
    offerImage, formatAmount, initials, methodName
} from './catalog.js';
import { h, icon, loadingLine, thumb, notice } from './ui.js';

const METHOD_ICON = {
    wallet: 'wallet', binance_pay: 'card', usdt_trc20: 'chain',
    usdt_bep20: 'chain', usdt_plasma: 'chain', baridimob: 'bank'
};

function methodSub(t, method) {
    if (method.id === 'wallet') return t('verifyWallet');
    return method.verification === 'manual' ? t('verifyManual') : t('verifyAuto');
}

function createErrorNotice(t, error) {
    if (!error) return null;
    if (error.code === 'price_changed') {
        return notice('warn', t('priceChanged', {price: error.amount || '—'}));
    }
    if (error.code === 'auth') {
        return notice('warn', t('loginRequired'));
    }
    const key = {
        out_of_stock: 'errOutOfStock',
        insufficient_balance: 'errInsufficient',
        invalid_quantity: 'errUnavailable',
        unavailable: 'errConflict',
        idempotency_conflict: 'errConflict',
        invalid_request: 'errGeneric',
        invalid: 'errGeneric',
        rate_limited: 'errGeneric',
        offline: 'errGeneric',
        timeout: 'errGeneric',
        network: 'errGeneric'
    }[error.code] || 'errGeneric';
    return notice('error', t(key));
}

export function renderCheckout(ctx, screen, actionbar) {
    const {state, t} = ctx;
    const offerId = ctx.route.offerId;
    const back = h('button', {
        class: 'icon-btn', type: 'button', 'aria-label': t('back'),
        onclick: () => ctx.go('#/p/' + encodeURIComponent(ctx.familyOfOffer(offerId)?.id || ''))
    }, icon('back', 'i flip'));

    if (state.products.status !== 'ready') {
        const loading = state.products.status !== 'error';
        screen.appendChild(h('div', {class: 'view'},
            h('div', {class: 'topbar'}, back, h('h1', {text: t('checkoutTitle')})),
            loading ? loadingLine(t('loading')) : h('div', {class: 'empty', role: 'alert'},
                h('span', {class: 'empty-icon'}, icon('alert')),
                h('b', {text: t('catalogError')}),
                h('button', {class: 'btn secondary', type: 'button', text: t('retry'), onclick: () => ctx.loadProducts(true)})
            )
        ));
        return;
    }

    const offer = ctx.findOffer(offerId);
    const family = ctx.familyOfOffer(offerId);
    if (!offer || !family) {
        screen.appendChild(h('div', {class: 'view'},
            h('div', {class: 'topbar'}, back, h('h1', {text: t('checkoutTitle')})),
            h('div', {class: 'empty'},
                h('span', {class: 'empty-icon'}, icon('alert')),
                h('b', {text: t('emptyTitle')}),
                h('button', {class: 'btn secondary', type: 'button', text: t('browseStore'), onclick: () => ctx.go('#/store')})
            )
        ));
        return;
    }

    const checkout = state.checkout && state.checkout.offerId === offerId
        ? state.checkout
        : {status: 'loading', currency: state.currency, quote: null, error: null, method: null, createError: null, submitting: false};
    const quote = checkout.quote;
    const currency = checkout.currency || state.currency;
    const summaryPrice = quote ? formatAmount(quote.amount, quote.currency) : '—';

    const summary = h('div', {class: 'panel'},
        h('div', {class: 'summary'},
            thumb(offerImage(offer, family), initials(family.title)),
            h('div', {class: 'summary-main'},
                h('div', {class: 'summary-name', dir: 'auto', text: offer.name}),
                h('div', {class: 'summary-sub', text: family.title})
            ),
            h('div', {class: 'summary-price num', text: summaryPrice})
        )
    );

    const body = h('div', {class: 'checkout-body'});
    if (checkout.status === 'loading' || checkout.status === 'idle') {
        body.appendChild(h('div', {class: 'panel pad'}, loadingLine(t('quoteLoading'))));
    } else if (checkout.status === 'error') {
        const key = checkout.error === 'out_of_stock' ? 'errOutOfStock'
            : checkout.error === 'auth' ? 'loginRequired' : 'quoteError';
        body.appendChild(h('div', {class: 'panel pad'},
            notice('error', t(key)),
            h('button', {
                class: 'btn secondary block', type: 'button', text: t('retry'),
                onclick: () => ctx.retryQuote(offerId)
            })
        ));
    } else if (quote) {
        if (!quote.methods.length) {
            const other = currency === 'DZD' ? 'USDT' : 'DZD';
            body.appendChild(h('div', {class: 'panel pad'},
                notice('warn', t('noMethods', {currency})),
                h('button', {
                    class: 'btn secondary block', type: 'button',
                    text: t('tryOther', {other}),
                    onclick: () => ctx.tryOtherCurrency(offerId)
                })
            ));
        } else {
            body.appendChild(h('div', {class: 'section-label', text: t('methodTitle')}));
            const methods = h('div', {class: 'panel methods', role: 'radiogroup', 'aria-label': t('methodTitle')});
            const selectedMethod = checkout.method && quote.methods.some(m => m.id === checkout.method)
                ? checkout.method : quote.methods[0].id;
            for (const method of quote.methods) {
                const on = method.id === selectedMethod;
                methods.appendChild(h('button', {
                    class: 'method' + (on ? ' on' : ''), type: 'button', role: 'radio',
                    'aria-checked': on ? 'true' : 'false', disabled: checkout.submitting,
                    onclick: () => ctx.selectMethod(method.id)
                },
                    h('span', {class: 'method-icon'}, icon(METHOD_ICON[method.id] || 'card')),
                    h('span', {class: 'method-main'},
                        h('span', {class: 'method-name', text: methodName(method.id, state.lang)}),
                        h('span', {class: 'method-sub', text: methodSub(t, method)})
                    ),
                    h('span', {class: 'method-radio', 'aria-hidden': 'true'})
                ));
            }
            body.appendChild(methods);
            const errorNotice = createErrorNotice(t, checkout.createError);
            if (errorNotice) body.appendChild(h('div', {class: 'checkout-error'}, errorNotice));
        }
    }

    screen.appendChild(h('div', {class: 'view'},
        h('div', {class: 'topbar'}, back, h('h1', {text: t('checkoutTitle')})),
        summary,
        body
    ));

    if (checkout.status === 'ready' && quote && quote.methods.length) {
        actionbar.appendChild(h('button', {
            class: 'btn primary lg block', type: 'button', disabled: !!checkout.submitting,
            text: checkout.submitting ? t('processing') : t('payAmount', {amount: formatAmount(quote.amount, quote.currency)}),
            onclick: () => ctx.submitOrder()
        }));
        actionbar.hidden = false;
    }
}
