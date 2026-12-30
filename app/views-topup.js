// Wallet top-up sheet. It is only reachable when the backend options endpoint
// answers (separate kill switch, OFF by default server-side); amounts, methods,
// limits and destinations always come from the server, never hardcoded here.
// No balance is ever shown as credited before the server reports `credited`.
import { formatAmount, formatDate, methodName, topUpStatus } from './catalog.js';
import { guide, guideType } from './guide.js';
import { h, icon, notice, statusPill, copyText, showToast, loadingLine } from './ui.js';

const METHOD_ICON = {binance_pay: 'card', usdt_bep20: 'chain', usdt_trc20: 'chain', usdt_plasma: 'chain'};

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

function copyLabelButton(ctx, value, labelKey) {
    const button = h('button', {class: 'copy-inline', type: 'button'}, icon('copy'), h('span', {text: ctx.t(labelKey)}));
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

function payRow(ctx, {label, value, copyValue, mono}) {
    return h('div', {class: 'pay-row'},
        h('div', {class: 'pay-main'},
            h('div', {class: 'pay-label', text: label}),
            h('div', {class: 'pay-value' + (mono ? ' mono' : ''), text: value})
        ),
        copyValue !== undefined && copyValue !== null ? copyIconButton(ctx, copyValue) : null
    );
}

function createErrorMessage(t, code) {
    if (code === 'invalid_amount') return t('topUpAmountInvalid');
    if (code === 'invalid_method' || code === 'unavailable') return t('errUnavailable');
    if (code === 'idempotency_conflict') return t('errConflict');
    if (code === 'topups_disabled') return t('topUpNewDisabled');
    return t('errGeneric');
}

function proofErrorMessage(t, code) {
    const map = {
        invalid_proof: 'proofRequired',
        invalid: 'proofRequired',
        proof_locked: 'proofLimitReached',
        proof_already_submitted: 'topUpErrProofSubmitted',
        already_credited: 'topUpErrAlreadyCredited',
        top_up_expired: 'topUpErrExpired',
        payment_reused: 'topUpErrReused',
        payment_not_verified: 'topUpErrNotVerified',
        wrong_amount: 'topUpErrWrongAmount',
        wrong_currency: 'topUpErrWrongCurrency',
        too_old: 'topUpErrTooOld',
        not_incoming: 'topUpErrNotIncoming',
        tx_pending: 'topUpErrTxPending'
    };
    return t(map[code] || 'submitError');
}

const RESUMABLE = new Set(['pending_payment', 'awaiting_confirmation', 'expired']);

// Server-provided summaries only (no destinations): lets a customer resume a
// pending top-up after a reload, account switch or external payment handoff.
// The exact ref is always reloaded through the authenticated status endpoint.
function buildResume(ctx, body) {
    const {state, t} = ctx;
    const list = state.topUp.list;
    const items = (list?.items || []).filter(item => RESUMABLE.has(item.status));
    const failed = list?.status === 'error';
    const loading = !!list?.loading && !items.length && !failed;
    if (!items.length && !failed && !loading) return false;
    const ordered = [
        ...items.filter(item => item.status !== 'expired'),
        ...items.filter(item => item.status === 'expired')
    ];
    body.appendChild(h('div', {class: 'section-label', text: t('topUpResumeTitle')}));
    // A failed list load must stay visible: a customer who already paid has to
    // see the recovery warning and retry instead of starting a second top-up.
    if (failed) {
        body.appendChild(h('div', {class: 'topup-resume-status', id: 'topup-resume-status'},
            notice('warn', t('topUpResumeError')),
            h('button', {
                class: 'btn secondary block', type: 'button', id: 'topup-list-retry',
                onclick: () => ctx.loadTopUpList(true)
            }, icon('refresh'), h('span', {text: t('retry')}))
        ));
    } else if (loading) {
        body.appendChild(h('div', {class: 'panel pad topup-resume-status', id: 'topup-resume-status'},
            loadingLine(t('loading'))
        ));
    }
    if (items.length) {
        const wrap = h('div', {class: 'panel pad topup-resume-list', id: 'topup-resume', role: 'list'});
        for (const item of ordered) {
            const status = topUpStatus(item.status);
            const meta = [item.ref, methodName(item.method, state.lang)];
            const created = formatDate(item.createdAt, state.lang);
            if (created) meta.push(created);
            const expired = item.status === 'expired';
            wrap.appendChild(h('button', {
                class: 'topup-resume-item' + (expired ? ' is-expired' : ''), type: 'button', role: 'listitem',
                dataset: {ref: item.ref, status: item.status},
                onclick: () => ctx.resumeTopUp(item.ref)
            },
                h('span', {class: 'topup-resume-main'},
                    h('span', {class: 'topup-resume-top'},
                        statusPill(status, t),
                        h('b', {class: 'topup-resume-amount num', text: formatAmount(item.amountUsdt, 'USDT')})
                    ),
                    h('span', {class: 'topup-resume-meta', text: meta.filter(Boolean).join(' · ')})
                ),
                h('span', {class: 'topup-resume-go', text: t(expired ? 'topUpResumeExpired' : 'topUpResume')})
            ));
        }
        body.appendChild(wrap);
    }
    return true;
}

function buildForm(ctx, body, options, {hasResume = false} = {}) {
    const {state, t} = ctx;
    const topUp = state.topUp;
    const form = topUp.form;
    const busy = !!topUp.creating;
    if (hasResume) body.appendChild(h('div', {class: 'section-label', text: t('topUpNewTitle')}));
    body.appendChild(h('p', {class: 'topup-lead', text: t('topUpIntro')}));
    body.appendChild(h('label', {class: 'topup-label', for: 'topup-amount', text: t('topUpAmountLabel')}));
    const input = h('input', {
        type: 'text', id: 'topup-amount', name: 'amount', class: 'topup-amount', inputmode: 'decimal',
        autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '20',
        placeholder: `${options.minAmount} – ${options.maxAmount}`, value: form.amount, disabled: busy
    });
    body.appendChild(input);
    body.appendChild(h('div', {class: 'topup-hint', text: t('topUpRange', {
        min: options.minAmount, max: options.maxAmount
    })}));

    const presets = h('div', {class: 'amount-presets', role: 'group', 'aria-label': t('topUpAmountLabel')});
    for (const preset of options.presets) {
        const on = form.amount === preset;
        presets.appendChild(h('button', {
            class: 'amount-preset' + (on ? ' on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false',
            disabled: busy, dataset: {amount: preset}, text: formatAmount(preset, 'USDT'),
            onclick: () => ctx.pickTopUpPreset(preset)
        }));
    }
    const syncPresets = () => {
        for (const button of presets.querySelectorAll('.amount-preset')) {
            const on = button.dataset.amount === input.value.trim();
            button.classList.toggle('on', on);
            button.setAttribute('aria-pressed', on ? 'true' : 'false');
        }
    };
    input.addEventListener('input', () => {
        ctx.setTopUpAmount(input.value);
        syncPresets();
    });
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); ctx.submitTopUp(); }
    });
    if (options.presets.length) body.appendChild(presets);

    body.appendChild(h('div', {class: 'section-label', text: t('topUpMethodTitle')}));
    const list = h('div', {class: 'panel methods topup-methods', role: 'radiogroup', 'aria-label': t('topUpMethodTitle')});
    for (const method of options.methods.filter(item => item.available)) {
        const on = method.id === form.method;
        const sub = [method.verification === 'auto' ? t('verifyAuto') : t('verifyManual')];
        if (method.network) sub.push(method.network);
        list.appendChild(h('button', {
            class: 'method' + (on ? ' on' : ''), type: 'button', role: 'radio',
            'aria-checked': on ? 'true' : 'false', disabled: busy,
            onclick: () => ctx.pickTopUpMethod(method.id)
        },
            h('span', {class: 'method-icon'}, icon(METHOD_ICON[method.id] || 'card')),
            h('span', {class: 'method-main'},
                h('span', {class: 'method-name', text: methodName(method.id, state.lang)}),
                h('span', {class: 'method-sub', text: sub.join(' · ')})
            ),
            h('span', {class: 'method-radio', 'aria-hidden': 'true'})
        ));
    }
    body.appendChild(list);

    if (topUp.createError) body.appendChild(notice('error', createErrorMessage(t, topUp.createError.code)));
    body.appendChild(notice('info', t('topUpSafety'), 'lock'));
    body.appendChild(h('button', {
        class: 'btn primary block', type: 'button', id: 'topup-submit', disabled: busy,
        text: busy ? t('processing') : t('topUpSubmit'), onclick: () => ctx.submitTopUp()
    }));
}

function topUpPayBox(ctx, data) {
    const {state, t} = ctx;
    const info = data.instructions;
    if (!info) return null;
    const rows = [
        payRow(ctx, {
            label: t('exactAmount'), value: formatAmount(data.amountUsdt, 'USDT'),
            copyValue: data.amountUsdt, mono: true
        }),
        payRow(ctx, {
            label: t('destination'), value: info.destination, copyValue: info.destination,
            mono: data.method !== 'binance_pay'
        })
    ];
    if (info.network) rows.push(payRow(ctx, {label: t('network'), value: info.network, mono: true}));
    if (info.reference && info.reference !== data.ref) {
        rows.push(payRow(ctx, {label: t('orderRef'), value: info.reference, copyValue: info.reference, mono: true}));
    }
    const lang = ['ar', 'fr', 'en'].includes(state.lang) ? state.lang : 'fr';
    const type = guideType(data.method);
    const steps = type ? (guide[lang]?.[type] || guide.fr[type] || []) : [];
    const verification = data.verification === 'auto' ? t('verifyAuto') : t('verifyManual');
    return h('div', {class: 'pay-box topup-pay'},
        h('div', {class: 'pay-head'},
            h('b', {text: methodName(data.method, state.lang)}),
            h('span', {class: 'pay-head-note', text: verification})
        ),
        rows,
        steps.length ? h('div', {class: 'pay-guide'},
            h('div', {class: 'pay-sub', text: t('howToPay')}),
            h('ol', {class: 'steps'}, steps.map(step => h('li', {text: step})))
        ) : null
    );
}

function proofForm(ctx, data) {
    const {state, t} = ctx;
    const topUp = state.topUp;
    const binance = data.method === 'binance_pay';
    const input = h('input', {
        type: 'text', id: 'topup-proof-input', name: 'payment_ref', maxlength: '128',
        autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', required: true,
        inputmode: 'text', value: topUp.proofDraft, disabled: !!topUp.proofSubmitting
    });
    input.addEventListener('input', () => ctx.setTopUpProofDraft(input.value));
    const form = h('form', {class: 'panel pad proof-form topup-proof-form', novalidate: true},
        h('label', {for: 'topup-proof-input', text: t(binance ? 'proofLabelBinance' : 'proofLabelTxid')}),
        input,
        h('button', {
            class: 'btn primary block', type: 'submit', disabled: !!topUp.proofSubmitting,
            text: topUp.proofSubmitting ? t('processing') : t('proofSubmit')
        })
    );
    form.addEventListener('submit', event => {
        event.preventDefault();
        ctx.submitTopUpProof(input.value);
    });
    return form;
}

function supportLink(ctx) {
    return h('a', {
        class: 'btn secondary block', href: ctx.supportUrl, target: '_blank', rel: 'noopener noreferrer',
        text: 'Support · @Redikma2'
    });
}

function buildStatus(ctx, body, current) {
    const {state, t} = ctx;
    const topUp = state.topUp;
    const data = current.data;
    if (!data) {
        if (current.errorCode) {
            const missing = current.errorCode === 'not_found';
            body.appendChild(notice('error', t(missing ? 'topUpNotFound' : 'errGeneric')));
            if (!missing) {
                body.appendChild(h('button', {
                    class: 'btn secondary block', type: 'button', id: 'topup-retry-btn', text: t('retry'),
                    onclick: () => ctx.refreshTopUp()
                }));
            }
            body.appendChild(h('button', {
                class: 'btn secondary block', type: 'button', id: 'topup-close-btn', text: t('topUpClose'),
                onclick: () => ctx.closeTopUp()
            }));
        } else {
            body.appendChild(loadingLine(t('loading')));
        }
        return;
    }
    const status = topUpStatus(data.status);
    const meta = [];
    const method = methodName(data.method, state.lang);
    if (method) meta.push(h('span', {text: method}));
    const created = formatDate(data.createdAt, state.lang);
    if (created) meta.push(h('span', {class: 'meta-date', text: created}));
    if (data.expiresAt && data.status === 'pending_payment') {
        const expires = formatDate(data.expiresAt, state.lang);
        if (expires) meta.push(h('span', {class: 'meta-date', text: t('orderExpiry', {date: expires})}));
    }
    body.appendChild(h('div', {class: 'topup-status'},
        h('div', {class: 'topup-status-top'},
            statusPill(status, t),
            h('div', {class: 'topup-amount-view num', text: formatAmount(data.amountUsdt, 'USDT')})
        ),
        meta.length ? h('div', {class: 'order-meta topup-meta'}, meta) : null
    ));
    body.appendChild(h('div', {class: 'ref-row'},
        h('span', {class: 'info-label', text: t('orderRef')}),
        h('span', {class: 'ref-value mono', text: data.ref}),
        copyLabelButton(ctx, data.ref, 'copy')
    ));

    const canShowProofError = ['pending_payment', 'awaiting_confirmation'].includes(data.status);
    if (topUp.proofError && canShowProofError) {
        body.appendChild(notice('error', proofErrorMessage(t, topUp.proofError)));
    }

    if (data.status === 'pending_payment') {
        body.appendChild(notice('info', t('topUpPendingNote')));
        const box = topUpPayBox(ctx, data);
        if (box) body.appendChild(box);
        if (data.proofAttemptsRemaining === 0) {
            body.appendChild(notice('warn', t('proofLimitReached')));
            body.appendChild(supportLink(ctx));
        } else {
            body.appendChild(proofForm(ctx, data));
        }
    } else if (data.status === 'awaiting_confirmation') {
        body.appendChild(notice('info', t('topUpAwaitingNote')));
        body.appendChild(supportLink(ctx));
    } else if (data.status === 'credited') {
        body.appendChild(notice('ok', t('topUpCreditedNote')));
        if (data.balanceUsdt !== null) {
            body.appendChild(h('div', {class: 'topup-new-balance', text: t('topUpCreditedBalance', {
                amount: formatAmount(data.balanceUsdt, 'USDT')
            })}));
        }
    } else if (data.status === 'expired') {
        body.appendChild(notice('warn', t('topUpExpiredNote')));
        body.appendChild(h('div', {class: 'topup-hint', text: t('topUpLateProof')}));
        body.appendChild(supportLink(ctx));
    } else {
        body.appendChild(notice('warn', t('statusUnknown')));
    }

    const active = ['pending_payment', 'awaiting_confirmation'].includes(data.status);
    if (active) {
        body.appendChild(h('button', {
            class: 'btn secondary block', type: 'button', id: 'topup-refresh', disabled: !!topUp.refreshing,
            onclick: () => ctx.refreshTopUp()
        }, topUp.refreshing ? icon('spinner', 'i spin') : icon('refresh'), h('span', {text: t('refresh')})));
        body.appendChild(h('div', {class: 'auto-note'}, icon('clock'), h('span', {text: t('autoRefresh')})));
        body.appendChild(h('button', {
            class: 'btn secondary block', type: 'button', id: 'topup-new-btn', text: t('topUpNew'),
            disabled: !ctx.topUpReady(), onclick: () => ctx.newTopUp()
        }));
        body.appendChild(h('button', {
            class: 'btn secondary block', type: 'button', id: 'topup-close-btn', text: t('topUpClose'),
            onclick: () => ctx.closeTopUp()
        }));
    } else if (data.status === 'credited' || data.status === 'expired') {
        if (data.status === 'credited') {
            body.appendChild(h('button', {
                class: 'btn primary block', type: 'button', id: 'topup-close-btn', text: t('topUpClose'),
                onclick: () => ctx.closeTopUp()
            }));
            body.appendChild(h('button', {
                class: 'btn secondary block', type: 'button', id: 'topup-new-btn', text: t('topUpNew'),
                disabled: !ctx.topUpReady(), onclick: () => ctx.newTopUp()
            }));
        } else {
            body.appendChild(h('button', {
                class: 'btn primary block', type: 'button', id: 'topup-new-btn', text: t('topUpNew'),
                disabled: !ctx.topUpReady(), onclick: () => ctx.newTopUp()
            }));
            body.appendChild(h('button', {
                class: 'btn secondary block', type: 'button', id: 'topup-close-btn', text: t('topUpClose'),
                onclick: () => ctx.closeTopUp()
            }));
        }
    } else {
        body.appendChild(h('button', {
            class: 'btn secondary block', type: 'button', id: 'topup-close-btn', text: t('topUpClose'),
            onclick: () => ctx.closeTopUp()
        }));
    }
    body.appendChild(notice('info', t('topUpSafety'), 'lock'));
}

export function renderTopUpSheet(ctx, dialog) {
    const {state, t} = ctx;
    const topUp = state.topUp;
    if (!topUp.open) {
        if (dialog.open) dialog.close();
        return;
    }
    const options = topUp.options.data;
    if (!options || !ctx.topUpAvailable()) {
        if (dialog.open) dialog.close();
        state.topUp.open = false;
        return;
    }
    const active = document.activeElement;
    const focusId = active && dialog.contains(active) ? active.id : '';
    const caret = focusId && typeof active.selectionStart === 'number' ? active.selectionStart : null;
    clear(dialog);
    dialog.appendChild(h('div', {class: 'sheet-grip'}));
    const body = h('div', {class: 'sheet-body topup-body'});
    dialog.appendChild(body);
    body.appendChild(h('div', {class: 'topup-head'},
        h('h2', {text: t('topUpTitle')}),
        h('button', {
            class: 'icon-btn topup-close', type: 'button', 'aria-label': t('topUpClose'),
            onclick: () => ctx.closeTopUp()
        }, icon('close'))
    ));
    if (!topUp.current) {
        const hasResume = buildResume(ctx, body);
        if (ctx.topUpReady()) {
            buildForm(ctx, body, options, {hasResume});
        } else {
            // New top-up mutations are disabled (or no method is available):
            // recovery of existing records stays available, never a new form.
            body.appendChild(notice('info', t('topUpNewDisabled')));
            body.appendChild(h('button', {
                class: 'btn secondary block', type: 'button', id: 'topup-close-btn', text: t('topUpClose'),
                onclick: () => ctx.closeTopUp()
            }));
        }
    } else {
        buildStatus(ctx, body, topUp.current);
    }
    if (focusId) {
        const next = document.getElementById(focusId);
        if (next && typeof next.focus === 'function') {
            next.focus({preventScroll: true});
            if (caret !== null && typeof next.setSelectionRange === 'function') {
                try { next.setSelectionRange(caret, caret); } catch { /* non-text input */ }
            }
        }
    }
}

function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
}
