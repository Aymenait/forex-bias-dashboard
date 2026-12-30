import {
    formatAmount, formatDate, initials, methodName, orderStatus
} from './catalog.js';
import { h, icon, loadingLine, thumb, notice, statusPill, spinner } from './ui.js';

function gate(ctx, iconName, textKey, noticeKey) {
    const {state, t} = ctx;
    const loginHref = state.session.auth?.telegramLogin ? ctx.loginUrl : null;
    return h('div', {class: 'gate'},
        h('span', {class: 'gate-icon'}, icon(iconName)),
        h('b', {text: t('loginTitle')}),
        h('p', {text: t(textKey)}),
        noticeKey ? notice('warn', t(noticeKey)) : null,
        loginHref
            ? h('a', {class: 'btn primary', href: loginHref}, h('span', {text: t('loginButton')}))
            : notice('warn', t('loginUnavailable'))
    );
}

export { gate as authGate };

export function renderOrders(ctx, screen, actionbar) {
    const {state, t} = ctx;
    if (!state.session.loaded) {
        screen.appendChild(h('div', {class: 'view'}, loadingLine(t('loading'))));
        return;
    }
    const topbar = (refresh) => h('div', {class: 'topbar'},
        h('h1', {text: t('ordersTitle')}),
        refresh ? h('button', {
            class: 'icon-btn', type: 'button', 'aria-label': t('refresh'),
            disabled: state.orders.loading, onclick: () => ctx.loadOrders(true)
        }, state.orders.loading ? spinner() : icon('refresh')) : null
    );
    if (!state.session.authenticated) {
        screen.appendChild(h('div', {class: 'view'},
            topbar(false),
            gate(ctx, 'orders', 'loginText', state.session.expired ? 'sessionExpired' : null)
        ));
        return;
    }
    const orders = state.orders;
    const view = h('div', {class: 'view'}, topbar(true));
    screen.appendChild(view);

    if (!orders.list.length && (orders.status === 'idle' || orders.status === 'loading')) {
        const stack = h('div', {class: 'stack', 'aria-hidden': 'true'});
        for (let i = 0; i < 4; i++) stack.appendChild(h('div', {class: 'skeleton'}));
        view.appendChild(stack);
        view.appendChild(h('span', {class: 'visually-hidden', role: 'status', text: t('loading')}));
        return;
    }
    if (!orders.list.length && orders.status === 'error') {
        view.appendChild(h('div', {class: 'empty', role: 'alert'},
            h('span', {class: 'empty-icon'}, icon('alert')),
            h('b', {text: t('ordersError')}),
            h('button', {class: 'btn secondary', type: 'button', text: t('retry'), onclick: () => ctx.loadOrders(true)})
        ));
        return;
    }
    if (orders.status === 'error') {
        view.appendChild(h('div', {class: 'view-gap'}, notice('error', t('ordersError'))));
        view.appendChild(h('button', {
            class: 'btn secondary block', type: 'button', text: t('retry'),
            onclick: () => ctx.loadOrders(true)
        }));
        view.appendChild(h('div', {class: 'view-gap'}));
    }
    if (!orders.list.length) {
        view.appendChild(h('div', {class: 'empty'},
            h('span', {class: 'empty-icon'}, icon('orders')),
            h('b', {text: t('ordersEmptyTitle')}),
            h('p', {text: t('ordersEmptyText')}),
            h('button', {class: 'btn primary', type: 'button', text: t('browseStore'), onclick: () => ctx.go('#/store')})
        ));
        return;
    }
    const list = h('div', {class: 'list', role: 'list'});
    for (const order of orders.list) {
        const status = orderStatus(order.status);
        const date = formatDate(order.createdAt, state.lang);
        const method = methodName(order.method, state.lang);
        const sub = [date, method].filter(Boolean).join(' · ');
        list.appendChild(h('button', {
            class: 'row-btn order-row', type: 'button', role: 'listitem',
            onclick: () => ctx.go('#/order/' + encodeURIComponent(order.ref))
        },
            thumb(null, initials(order.productName || '3A'), 'thumb order-thumb'),
            h('span', {class: 'row-main'},
                h('span', {class: 'row-name', dir: 'auto', text: order.productName || order.ref}),
                h('span', {class: 'row-sub', text: sub})
            ),
            h('span', {class: 'row-side'},
                h('span', {class: 'row-price num', text: formatAmount(order.amount, order.currency)}),
                statusPill(status, t, true)
            )
        ));
    }
    view.appendChild(list);
}

export function renderBalance(ctx, screen, actionbar) {
    const {state, t} = ctx;
    if (!state.session.loaded) {
        screen.appendChild(h('div', {class: 'view'}, loadingLine(t('loading'))));
        return;
    }
    const topbar = h('div', {class: 'topbar'}, h('h1', {text: t('balanceTitle')}));
    if (!state.session.authenticated) {
        screen.appendChild(h('div', {class: 'view'},
            topbar,
            gate(ctx, 'wallet', 'loginText', state.session.expired ? 'sessionExpired' : null)
        ));
        return;
    }
    const balance = state.balance;
    const view = h('div', {class: 'view'}, topbar);
    screen.appendChild(view);

    if (balance.status === 'error' && !balance.data) {
        view.appendChild(h('div', {class: 'empty', role: 'alert'},
            h('span', {class: 'empty-icon'}, icon('alert')),
            h('b', {text: t('balanceError')}),
            h('button', {class: 'btn secondary', type: 'button', text: t('retry'), onclick: () => ctx.loadBalance(true)})
        ));
        return;
    }
    if (!balance.data) {
        view.appendChild(h('div', {class: 'skeleton tall', 'aria-hidden': 'true'}));
        view.appendChild(loadingLine(t('loading')));
        return;
    }
    const formatted = formatAmount(balance.data.balanceUsdt, 'USDT');
    const cut = formatted.lastIndexOf(' ');
    const number = cut > 0 ? formatted.slice(0, cut) : formatted;
    const code = cut > 0 ? formatted.slice(cut + 1) : 'USDT';
    view.appendChild(h('div', {class: 'balance-card'},
        h('div', {class: 'balance-label', text: t('balanceAvailable')}),
        h('div', {class: 'balance-value'},
            h('span', {class: 'num', text: number}),
            h('span', {class: 'balance-cur', text: code})
        ),
        h('p', {class: 'balance-note', text: t('balanceNote')})
    ));
    if (balance.status === 'error') {
        view.appendChild(h('div', {class: 'view-gap'}, notice('error', t('balanceError'))));
    }
    const actions = h('div', {class: 'balance-actions'},
        h('button', {
            class: 'btn secondary block', type: 'button', id: 'balance-refresh', disabled: !!balance.loading,
            onclick: () => ctx.loadBalance(true)
        }, balance.loading ? spinner() : icon('refresh'), h('span', {text: t('refresh')}))
    );
    // The top-up entry point exists only when the server options endpoint
    // answered 200 (kill switch ON). New top-ups need at least one available
    // method and new mutations enabled; when they are disabled, existing
    // pending/paid top-ups (or a failed list load) still get a recovery entry
    // so a customer who already paid can resume instead of starting again.
    const canCreate = ctx.topUpReady();
    const canRecover = ctx.topUpAvailable() && (ctx.topUpResumableCount() > 0 || ctx.topUpListFailed());
    if (canCreate || canRecover) {
        actions.appendChild(h('button', {
            class: 'btn primary block', type: 'button', id: 'balance-topup',
            onclick: () => ctx.openTopUp()
        }, icon('wallet'), h('span', {text: t(canCreate ? 'topUpCta' : 'topUpResumeEntry')})));
    }
    view.appendChild(actions);
}
