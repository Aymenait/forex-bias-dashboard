import { LANGS, CURRENCIES } from './i18n.js';
import { initials } from './catalog.js';
import { h, icon, loadingLine } from './ui.js';
import { authGate } from './views-orders.js';

function settingRow(iconName, title, sub, action) {
    return h('div', {class: 'setting'},
        h('span', {class: 'setting-icon'}, icon(iconName)),
        h('span', {class: 'setting-main'},
            h('span', {class: 'setting-title', text: title}),
            sub ? h('span', {class: 'setting-sub', text: sub}) : null
        ),
        action ? h('span', {class: 'setting-action'}, action) : null
    );
}

function segmented(options, current, onPick) {
    return h('div', {class: 'seg', role: 'group'},
        options.map(option => h('button', {
            class: 'seg-btn' + (option.value === current ? ' on' : ''), type: 'button',
            'aria-pressed': option.value === current ? 'true' : 'false',
            text: option.label,
            onclick: () => { if (option.value !== current) onPick(option.value); }
        }))
    );
}

export function renderAccount(ctx, screen, actionbar) {
    const {state, t} = ctx;
    const view = h('div', {class: 'view'},
        h('div', {class: 'topbar'}, h('h1', {text: t('accountTitle')}))
    );
    screen.appendChild(view);

    if (!state.session.loaded) {
        view.appendChild(loadingLine(t('loading')));
        return;
    }

    if (state.session.authenticated) {
        const user = state.session.user || {};
        const name = user.name || user.username || 'Telegram';
        const handle = user.name && user.username ? '@' + user.username : '';
        view.appendChild(h('div', {class: 'profile'},
            h('span', {class: 'avatar', 'aria-hidden': 'true', text: initials(name)}),
            h('div', {class: 'profile-main'},
                h('div', {class: 'profile-name', dir: 'auto', text: name}),
                handle ? h('div', {class: 'profile-handle ltr', text: handle}) : null
            )
        ));
    } else {
        view.appendChild(authGate(ctx, 'account', 'guestText', state.session.expired ? 'sessionExpired' : null));
    }

    const settings = h('div', {class: 'panel settings'},
        settingRow('lang', t('languageLabel'), '',
            segmented(LANGS.map(code => ({value: code, label: code.toUpperCase()})), state.lang, code => ctx.setLang(code))),
        settingRow('swap', t('currencyLabel'), '',
            segmented(CURRENCIES.map(code => ({value: code, label: code})), state.currency, code => ctx.setCurrency(code)))
    );
    view.appendChild(settings);

    let installSub = '';
    let installAction = null;
    if (state.installed) {
        installSub = t('installed');
    } else if (state.installPrompt) {
        installAction = h('button', {
            class: 'btn primary sm', type: 'button', text: t('installButton'),
            onclick: () => ctx.promptInstall()
        });
    } else if (ctx.isIos()) {
        installSub = t('installIos');
    } else {
        installSub = t('installBrowser');
    }
    view.appendChild(h('div', {class: 'panel install-panel'},
        settingRow('install', t('installTitle'), installSub, installAction)
    ));

    view.appendChild(h('div', {class: 'panel support-panel'},
        h('a', {
            class: 'setting setting-link', href: ctx.supportUrl, target: '_blank', rel: 'noopener noreferrer'
        },
            h('span', {class: 'setting-icon'}, icon('chat')),
            h('span', {class: 'setting-main'},
                h('span', {class: 'setting-title', text: t('helpTitle')}),
                h('span', {class: 'setting-sub ltr', text: '@Redikma2'})
            ),
            icon('external', 'i external')
        )
    ));

    if (state.session.authenticated) {
        view.appendChild(h('button', {
            class: 'btn danger block logout', type: 'button', disabled: !!state.loggingOut,
            onclick: () => ctx.logout()
        }, icon('logout'), h('span', {text: state.loggingOut ? t('loggingOut') : t('logout')})));
    }
}
