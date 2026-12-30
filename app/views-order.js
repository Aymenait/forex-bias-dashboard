import {
    formatAmount, formatDate, methodName, orderStatus, MAX_PROOF_LENGTH, MAX_RECEIPT_BYTES, RECEIPT_TYPES
} from './catalog.js';
import { guide, guideType } from './guide.js';
import { h, icon, loadingLine, notice, statusPill, copyText, showToast } from './ui.js';
import { authGate } from './views-orders.js';

const ACTIVE = new Set(['pending_payment', 'awaiting_confirmation', 'paid_pending_delivery']);

function copyLabelButton(ctx, value, labelKey) {
    const label = h('span', {text: ctx.t(labelKey)});
    const button = h('button', {class: 'copy-inline', type: 'button'}, icon('copy'), label);
    button.addEventListener('click', async () => {
        const ok = await copyText(value);
        button.classList.toggle('done', ok);
        button.replaceChildren(icon(ok ? 'check' : 'copy'), h('span', {text: ctx.t(ok ? 'copied' : 'copyFailed')}));
        showToast(ctx.t(ok ? 'copied' : 'copyFailed'));
        setTimeout(() => {
            if (button.isConnected) button.replaceChildren(icon('copy'), h('span', {text: ctx.t(labelKey)}));
        }, 1800);
    });
    return button;
}

function copyIconButton(ctx, value) {
    const button = h('button', {class: 'copy-btn', type: 'button', 'aria-label': ctx.t('copy')}, icon('copy'));
    button.addEventListener('click', async () => {
        const ok = await copyText(value);
        button.classList.toggle('done', ok);
        button.replaceChildren(icon(ok ? 'check' : 'copy'));
        showToast(ctx.t(ok ? 'copied' : 'copyFailed'));
    });
    return button;
}

function payRow(ctx, {label, value, copyValue, mono}) {
    return h('div', {class: 'pay-row'},
        h('div', {class: 'pay-main'},
            h('div', {class: 'pay-label', text: label}),
            h('div', {class: 'pay-value' + (mono ? ' mono' : ''), text: value})
        ),
        copyValue !== undefined && copyValue !== null ? copyIconButton(ctx, copyValue) : null
    );
}

function statusNotice(ctx, order) {
    const {t} = ctx;
    const map = {
        pending_payment: ['info', 'pendingNote'],
        awaiting_confirmation: ['info', 'awaitingNote'],
        paid_pending_delivery: ['info', 'paidNote'],
        delivered: ['ok', 'deliveredNote'],
        expired: ['warn', 'expiredNote'],
        rejected: ['error', 'rejectedNote'],
        canceled: ['warn', 'canceledNote'],
        refunded: ['info', 'refundedNote']
    };
    const entry = map[order.status];
    return entry ? notice(entry[0], t(entry[1])) : null;
}

function formSlot() {
    return h('div', {class: 'form-error', hidden: true, role: 'alert'});
}

function showFormError(slot, message, t) {
    slot.replaceChildren(notice('error', message));
    slot.hidden = false;
    if (typeof slot.scrollIntoView === 'function') slot.scrollIntoView({block: 'nearest'});
    void t;
}

function readFileBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = String(reader.result || '');
            const comma = result.indexOf(',');
            resolve(comma >= 0 ? result.slice(comma + 1) : '');
        };
        reader.onerror = () => reject(new Error('read'));
        reader.readAsDataURL(file);
    });
}

function proofForm(ctx, order, ref) {
    const {t} = ctx;
    const binance = order.method === 'binance_pay';
    const input = h('input', {
        type: 'text', id: 'proof-input', name: 'payment_ref', maxlength: MAX_PROOF_LENGTH,
        autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', required: true,
        inputmode: 'text'
    });
    const button = h('button', {class: 'btn primary block', type: 'submit', text: t('proofSubmit')});
    const slot = formSlot();
    const form = h('form', {class: 'panel pad proof-form', novalidate: true},
        h('label', {for: 'proof-input', text: t(binance ? 'proofLabelBinance' : 'proofLabelTxid')}),
        input,
        slot,
        button
    );
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const value = input.value.trim();
        if (!value || value.length > MAX_PROOF_LENGTH || /[\u0000-\u001f\u007f]/.test(value)) {
            showFormError(slot, t('proofRequired'), t);
            input.focus();
            return;
        }
        slot.hidden = true;
        button.disabled = true;
        button.textContent = t('processing');
        input.disabled = true;
        try {
            await ctx.submitProof(ref, value);
        } catch (error) {
            button.disabled = false;
            button.textContent = t('proofSubmit');
            input.disabled = false;
            showFormError(slot, error?.message || t('submitError'), t);
        }
    });
    return form;
}

function receiptForm(ctx, ref) {
    const {t} = ctx;
    const input = h('input', {
        type: 'file', id: 'receipt-input', name: 'receipt',
        accept: 'image/png,image/jpeg,image/webp', required: true
    });
    const button = h('button', {class: 'btn primary block', type: 'submit', text: t('receiptSubmit')});
    const slot = formSlot();
    const form = h('form', {class: 'panel pad proof-form', novalidate: true},
        h('label', {for: 'receipt-input', text: t('receiptLabel')}),
        input,
        h('div', {class: 'hint', text: t('receiptHint')}),
        slot,
        button
    );
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const file = input.files && input.files[0];
        if (!file || !RECEIPT_TYPES.includes(file.type) || file.size <= 0 || file.size > MAX_RECEIPT_BYTES) {
            showFormError(slot, t('receiptInvalid'), t);
            return;
        }
        slot.hidden = true;
        button.disabled = true;
        button.textContent = t('processing');
        input.disabled = true;
        try {
            const dataBase64 = await readFileBase64(file);
            if (!dataBase64) throw new Error(t('receiptInvalid'));
            await ctx.submitReceipt(ref, {filename: file.name, contentType: file.type, dataBase64});
        } catch (error) {
            button.disabled = false;
            button.textContent = t('receiptSubmit');
            input.disabled = false;
            showFormError(slot, error?.message || t('submitError'), t);
        }
    });
    return form;
}

function customerInputForm(ctx, order, ref) {
    const {t} = ctx;
    const input = h('input', {
        type: 'text', id: 'customer-input', name: 'value', maxlength: 500,
        autocomplete: 'off', spellcheck: 'false', required: true
    });
    const button = h('button', {class: 'btn primary block', type: 'submit', text: t('customerInputSubmit')});
    const slot = formSlot();
    const form = h('form', {class: 'panel pad proof-form customer-form', novalidate: true},
        h('label', {for: 'customer-input', text: order.inputLabel || t('customerInputDefault')}),
        order.inputInstructions ? h('div', {class: 'hint', text: order.inputInstructions}) : null,
        input,
        slot,
        button
    );
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const value = input.value.trim();
        if (!value || value.length > 500) {
            showFormError(slot, t('proofRequired'), t);
            input.focus();
            return;
        }
        slot.hidden = true;
        button.disabled = true;
        button.textContent = t('processing');
        input.disabled = true;
        try {
            await ctx.submitCustomerInput(ref, value);
        } catch (error) {
            button.disabled = false;
            button.textContent = t('customerInputSubmit');
            input.disabled = false;
            showFormError(slot, error?.message || t('submitError'), t);
        }
    });
    return form;
}

function paymentBox(ctx, order) {
    const {state, t} = ctx;
    const info = order.instructions;
    if (!info) return null;
    const method = info.method || order.method;
    const rows = [];
    if (info.amount) {
        rows.push(payRow(ctx, {
            label: t('exactAmount'), value: formatAmount(info.amount, info.currency || order.currency),
            copyValue: info.amount, mono: true
        }));
    }
    if (info.method === 'baridimob' && info.beneficiaryName) {
        rows.push(payRow(ctx, {label: t('beneficiary'), value: info.beneficiaryName}));
    }
    if (info.destination) {
        rows.push(payRow(ctx, {
            label: t('destination'), value: info.destination, copyValue: info.destination,
            mono: info.method !== 'binance_pay' && info.method !== 'baridimob'
        }));
    }
    if (info.network) {
        rows.push(payRow(ctx, {label: t('network'), value: info.network, mono: true}));
    }
    if (info.reference && info.reference !== order.ref) {
        rows.push(payRow(ctx, {label: t('orderRef'), value: info.reference, copyValue: info.reference, mono: true}));
    }
    const lang = ['ar', 'fr', 'en'].includes(state.lang) ? state.lang : 'fr';
    const type = guideType(method);
    const steps = type ? (guide[lang]?.[type] || guide.fr[type] || []) : [];
    const verification = info.method === 'wallet' ? t('verifyWallet')
        : info.verification === 'manual' ? t('verifyManual') : t('verifyAuto');
    return h('div', {class: 'pay-box'},
        h('div', {class: 'pay-head'},
            h('b', {text: methodName(method, state.lang)}),
            h('span', {class: 'pay-head-note', text: verification})
        ),
        rows,
        steps.length ? h('div', {class: 'pay-guide'},
            h('div', {class: 'pay-sub', text: t('howToPay')}),
            h('ol', {class: 'steps'}, steps.map(step => h('li', {text: step})))
        ) : null
    );
}

function deliveryBox(ctx, content) {
    return h('div', {class: 'delivery'},
        h('div', {class: 'delivery-head'},
            h('b', {text: ctx.t('deliveryTitle')}),
            copyLabelButton(ctx, content, 'copyDelivery')
        ),
        h('div', {class: 'delivery-body', text: content})
    );
}

export function renderOrder(ctx, screen, actionbar) {
    const {state, t} = ctx;
    const route = ctx.route;
    const ref = typeof route.ref === 'string' ? route.ref : '';
    const record = state.order.ref === ref ? state.order : null;
    const data = record?.data || null;

    const active = data && ACTIVE.has(data.status);
    const topbar = h('div', {class: 'topbar'},
        h('button', {class: 'icon-btn', type: 'button', 'aria-label': t('back'), onclick: () => ctx.go('#/orders')},
            icon('back', 'i flip')),
        h('h1', {text: t('orderTitle')}),
        active ? h('button', {
            class: 'icon-btn', type: 'button', 'aria-label': t('refresh'),
            disabled: !!record.refreshing, onclick: () => ctx.refreshOrder()
        }, record.refreshing ? icon('spinner', 'i spin') : icon('refresh')) : h('span', {class: 'icon-spacer'})
    );
    const view = h('div', {class: 'view'}, topbar);
    screen.appendChild(view);

    if (!record || (record.status === 'loading' && !data)) {
        const stack = h('div', {class: 'stack', 'aria-hidden': 'true'},
            h('div', {class: 'skeleton'}),
            h('div', {class: 'skeleton tall'})
        );
        view.appendChild(stack);
        view.appendChild(loadingLine(t('orderLoading')));
        return;
    }
    if (!data) {
        if (record.errorCode === 'auth') {
            view.appendChild(authGate(ctx, 'lock', 'loginText', 'sessionExpired'));
            return;
        }
        if (record.errorCode === 'not_found') {
            view.appendChild(h('div', {class: 'empty'},
                h('span', {class: 'empty-icon'}, icon('alert')),
                h('b', {text: t('orderNotFound')}),
                h('button', {class: 'btn secondary', type: 'button', text: t('viewOrders'), onclick: () => ctx.go('#/orders')})
            ));
            return;
        }
        view.appendChild(h('div', {class: 'empty', role: 'alert'},
            h('span', {class: 'empty-icon'}, icon('alert')),
            h('b', {text: t('errGeneric')}),
            h('button', {class: 'btn secondary', type: 'button', text: t('retry'), onclick: () => ctx.refreshOrder()})
        ));
        return;
    }

    const status = orderStatus(data.status);
    const date = formatDate(data.createdAt, state.lang);
    const method = methodName(data.method, state.lang);
    const meta = [];
    if (method) meta.push(h('span', {text: method}));
    if (date) meta.push(h('span', {class: 'meta-date', text: date}));
    if (data.expiresAt && data.status === 'pending_payment') {
        const expires = formatDate(data.expiresAt, state.lang);
        if (expires) meta.push(h('span', {class: 'meta-date', text: t('orderExpiry', {date: expires})}));
    }

    view.appendChild(h('div', {class: 'order-head'},
        statusPill(status, t),
        h('div', {class: 'order-amount num', text: formatAmount(data.amount, data.currency)}),
        data.productName ? h('div', {class: 'order-product', dir: 'auto', text: data.productName}) : null,
        meta.length ? h('div', {class: 'order-meta'}, meta) : null
    ));
    view.appendChild(h('div', {class: 'ref-row'},
        h('span', {class: 'info-label', text: t('orderRef')}),
        h('span', {class: 'ref-value mono', text: data.ref}),
        copyLabelButton(ctx, data.ref, 'copy')
    ));

    const statusNode = statusNotice(ctx, data);
    if (statusNode) view.appendChild(h('div', {class: 'order-notice'}, statusNode));

    if (data.status === 'pending_payment' && data.instructions) {
        const box = paymentBox(ctx, data);
        if (box) view.appendChild(box);
    }

    if (data.status === 'pending_payment') {
        if (data.proofAttemptsRemaining === 0) {
            view.appendChild(h('div', {class: 'panel pad'},
                notice('warn', t('proofLimitReached')),
                h('a', {
                    class: 'btn secondary block', href: ctx.supportUrl, target: '_blank', rel: 'noopener noreferrer',
                    text: 'Support · @Redikma2'
                })
            ));
        } else if (data.method === 'baridimob') {
            view.appendChild(receiptForm(ctx, data.ref));
        } else {
            view.appendChild(proofForm(ctx, data, data.ref));
        }
    }

    if (data.needsInput && data.status === 'paid_pending_delivery') {
        view.appendChild(customerInputForm(ctx, data, data.ref));
    }

    if (data.status === 'delivered' && data.delivery) {
        view.appendChild(deliveryBox(ctx, data.delivery));
    }

    const actions = [];
    if (active) {
        actions.push(h('button', {
            class: 'btn secondary block', type: 'button', disabled: !!record.refreshing,
            onclick: () => ctx.refreshOrder()
        }, record.refreshing ? icon('spinner', 'i spin') : icon('refresh'), h('span', {text: t('refresh')})));
        actions.push(h('div', {class: 'auto-note'}, icon('clock'), h('span', {text: t('autoRefresh')})));
    } else if (data.status === 'delivered') {
        actions.push(h('button', {class: 'btn primary block', type: 'button', text: t('newOrder'), onclick: () => ctx.go('#/store')}));
        actions.push(h('button', {class: 'btn secondary block', type: 'button', text: t('viewOrders'), onclick: () => ctx.go('#/orders')}));
    } else if (data.status === 'rejected') {
        actions.push(h('a', {
            class: 'btn secondary block', href: ctx.supportUrl, target: '_blank', rel: 'noopener noreferrer',
            text: 'Support · @Redikma2'
        }));
        actions.push(h('button', {class: 'btn secondary block', type: 'button', text: t('viewOrders'), onclick: () => ctx.go('#/orders')}));
        actions.push(h('button', {class: 'btn primary block', type: 'button', text: t('newOrder'), onclick: () => ctx.go('#/store')}));
    } else {
        actions.push(h('button', {class: 'btn primary block', type: 'button', text: t('newOrder'), onclick: () => ctx.go('#/store')}));
        actions.push(h('button', {class: 'btn secondary block', type: 'button', text: t('viewOrders'), onclick: () => ctx.go('#/orders')}));
    }
    view.appendChild(h('div', {class: 'order-actions'}, actions));
}
