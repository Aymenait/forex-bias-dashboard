import { translate, categoryLabel } from './i18n.js';
import {
    filterFamilies, familyAvailability, familyImage, offerImage, priceFor, formatAmount,
    warrantyLabel, catalogDescription, catalogDetails, catalogDelivery, initials, defaultOffer
} from './catalog.js';
import { h, icon, loadingLine, thumb, hero, notice } from './ui.js';

function rowSubtitle(ctx, family, availability) {
    const {state, t} = ctx;
    const parts = [];
    if (family.offers.length > 1) parts.push(t('optionsCount', {n: family.offers.length}));
    if (availability.available) parts.push(t('stockIn'));
    else if (family.offers.some(offer => offer.in_stock === true)) parts.push(t('unavailable') + ' · ' + state.currency);
    else parts.push(t('stockOut'));
    return parts.join(' · ');
}

function fillStoreResults(ctx, container) {
    const {state, t} = ctx;
    container.replaceChildren();
    const status = state.products.status;
    if (status === 'idle' || status === 'loading') {
        container.setAttribute('aria-busy', 'true');
        const stack = h('div', {class: 'stack', 'aria-hidden': 'true'});
        for (let i = 0; i < 5; i++) stack.appendChild(h('div', {class: 'skeleton'}));
        container.appendChild(stack);
        container.appendChild(h('span', {class: 'visually-hidden', role: 'status', text: t('loading')}));
        return;
    }
    container.removeAttribute('aria-busy');
    if (status === 'error') {
        container.appendChild(h('div', {class: 'empty', role: 'alert'},
            h('span', {class: 'empty-icon'}, icon('alert')),
            h('b', {text: t('catalogError')}),
            h('button', {class: 'btn secondary', type: 'button', text: t('retry'), onclick: () => ctx.loadProducts(true)})
        ));
        return;
    }
    const families = filterFamilies(state.products.families, {
        query: state.filters.query, category: state.filters.category, lang: state.lang
    });
    if (!families.length) {
        const filtered = !!(state.filters.query.trim() || state.filters.category);
        container.appendChild(h('div', {class: 'empty'},
            h('span', {class: 'empty-icon'}, icon('search')),
            h('b', {text: filtered ? t('emptyTitle') : t('catalogError')}),
            filtered ? h('p', {text: t('emptyText')}) : null,
            filtered ? h('button', {
                class: 'btn secondary', type: 'button', text: t('showAll'),
                onclick: () => { state.filters.query = ''; state.filters.category = ''; ctx.rerender({scroll: false}); }
            }) : h('button', {class: 'btn secondary', type: 'button', text: t('retry'), onclick: () => ctx.loadProducts(true)})
        ));
        return;
    }
    const list = h('div', {class: 'list', role: 'list'});
    for (const family of families) {
        const availability = familyAvailability(family, state.currency);
        const price = availability.available ? formatAmount(availability.price, state.currency) : '—';
        const row = h('button', {
            class: 'row-btn', type: 'button', role: 'listitem',
            'aria-label': family.title + ' — ' + rowSubtitle(ctx, family, availability) + ' — ' + price,
            onclick: () => ctx.go('#/p/' + encodeURIComponent(family.id))
        },
            thumb(familyImage(family), initials(family.title)),
            h('span', {class: 'row-main'},
                h('span', {class: 'row-name', dir: 'auto', text: family.title}),
                h('span', {class: 'row-sub', text: rowSubtitle(ctx, family, availability)})
            ),
            h('span', {class: 'row-side'},
                h('span', {class: 'row-price num', text: price})
            ),
            icon('chevron', 'i chev')
        );
        list.appendChild(row);
    }
    container.appendChild(list);
}

export function renderStore(ctx, screen, actionbar) {
    const {state, t} = ctx;
    const categories = state.products.categories || [];
    const results = h('div', {'aria-live': 'polite'});

    const searchInput = h('input', {
        type: 'search', id: 'store-search', value: state.filters.query,
        placeholder: t('searchPlaceholder'), 'aria-label': t('searchLabel'),
        autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search',
        maxlength: 80
    });
    searchInput.addEventListener('input', () => {
        state.filters.query = searchInput.value;
        fillStoreResults(ctx, results);
    });

    const otherCurrency = state.currency === 'DZD' ? 'USDT' : 'DZD';
    const currencyButton = h('button', {
        class: 'currency-toggle', type: 'button',
        'aria-label': t('currencyLabel') + ': ' + state.currency + ' → ' + otherCurrency,
        onclick: () => ctx.setCurrency(otherCurrency)
    }, icon('swap'), h('span', {class: 'num', text: state.currency}));

    const chips = h('div', {class: 'chips', role: 'group', 'aria-label': t('searchLabel')});
    const chipDefs = [{id: '', label: t('all')}].concat(categories.map(id => ({id, label: categoryLabel(id, state.lang)})));
    const chipButtons = [];
    const syncChips = () => {
        for (const button of chipButtons) {
            const on = (button.dataset.category || '') === state.filters.category;
            button.classList.toggle('on', on);
            button.setAttribute('aria-pressed', on ? 'true' : 'false');
        }
    };
    for (const def of chipDefs) {
        const button = h('button', {
            class: 'chip', type: 'button', dataset: {category: def.id}, text: def.label,
            'aria-pressed': state.filters.category === def.id ? 'true' : 'false',
            onclick: () => {
                state.filters.category = def.id;
                syncChips();
                fillStoreResults(ctx, results);
            }
        });
        if (state.filters.category === def.id) button.classList.add('on');
        chipButtons.push(button);
        chips.appendChild(button);
    }

    const view = h('div', {class: 'view'},
        h('div', {class: 'store-tools'},
            h('div', {class: 'search'}, icon('search'), searchInput),
            currencyButton
        ),
        categories.length ? chips : null,
        results
    );
    screen.appendChild(view);
    fillStoreResults(ctx, results);
}

function notFoundCard(t, titleKey) {
    return h('div', {class: 'empty', role: 'alert'},
        h('span', {class: 'empty-icon'}, icon('alert')),
        h('b', {text: t(titleKey)})
    );
}

export function renderProduct(ctx, screen, actionbar) {
    const {state, t} = ctx;
    const route = ctx.route;
    const back = h('button', {class: 'icon-btn', type: 'button', 'aria-label': t('back'), onclick: () => ctx.go('#/store')},
        icon('back', 'i flip'));

    if (state.products.status === 'idle' || state.products.status === 'loading') {
        screen.appendChild(h('div', {class: 'view'},
            h('div', {class: 'topbar'}, back, h('h1', {text: ''})),
            h('div', {class: 'stack', 'aria-hidden': 'true'},
                h('div', {class: 'skeleton tall'}),
                h('div', {class: 'skeleton'}),
                h('div', {class: 'skeleton'})
            ),
            loadingLine(t('loading'))
        ));
        return;
    }
    if (state.products.status === 'error') {
        screen.appendChild(h('div', {class: 'view'},
            h('div', {class: 'topbar'}, back, h('h1', {text: ''})),
            h('div', {class: 'empty', role: 'alert'},
                h('span', {class: 'empty-icon'}, icon('alert')),
                h('b', {text: t('catalogError')}),
                h('button', {class: 'btn secondary', type: 'button', text: t('retry'), onclick: () => ctx.loadProducts(true)})
            )
        ));
        return;
    }
    const family = ctx.findFamily(route.familyId);
    if (!family) {
        screen.appendChild(h('div', {class: 'view'},
            h('div', {class: 'topbar'}, back, h('h1', {text: ''})),
            h('div', {class: 'empty'},
                h('span', {class: 'empty-icon'}, icon('alert')),
                h('b', {text: t('emptyTitle')}),
                h('button', {class: 'btn secondary', type: 'button', text: t('browseStore'), onclick: () => ctx.go('#/store')})
            )
        ));
        return;
    }

    let selected = family.offers.find(offer => offer.id === state.selectedOfferId && priceFor(offer, state.currency) !== null);
    if (!selected) selected = defaultOffer(family, state.currency);
    const selectedPrice = selected ? priceFor(selected, state.currency) : null;
    if (selected) state.selectedOfferId = selected.id;

    const variants = h('div', {class: 'variants' + (family.offers.length === 1 ? ' single' : ''), role: 'group'});
    for (const offer of family.offers) {
        const price = priceFor(offer, state.currency);
        const on = !!selected && offer.id === selected.id;
        variants.appendChild(h('button', {
            class: 'variant' + (on ? ' on' : ''), type: 'button',
            'aria-pressed': on ? 'true' : 'false', disabled: price === null,
            onclick: () => ctx.selectOffer(offer.id)
        },
            h('span', {class: 'variant-name', dir: 'auto', text: offer.name}),
            h('span', {class: 'variant-foot'},
                h('span', {class: 'variant-price num', text: price === null ? t('unavailable') : formatAmount(price, state.currency)}),
                h('span', {class: 'variant-stock ' + (price === null ? 'stock-out' : 'stock-in'), text: t(price === null ? 'stockOut' : 'stockIn')})
            )
        ));
    }

    const description = selected ? catalogDescription(selected, state.lang) : '';
    const details = selected ? catalogDetails(selected, state.lang) : '';
    const delivery = selected ? catalogDelivery(selected, state.lang) : '';
    const infoRows = [];
    if (selected) {
        infoRows.push(h('div', {class: 'info-row'},
            h('span', {class: 'info-label', text: t('warranty')}),
            h('span', {class: 'info-value', text: warrantyLabel(selected.warranty_days, state.lang)})
        ));
        if (delivery) {
            infoRows.push(h('div', {class: 'info-row'},
                h('span', {class: 'info-label', text: t('delivery')}),
                h('span', {class: 'info-value', text: delivery})
            ));
        }
    }

    const view = h('div', {class: 'view'},
        h('div', {class: 'topbar'}, back, h('h1', {text: ''})),
        hero(offerImage(selected, family), initials(family.title)),
        h('div', {class: 'detail-head'},
            h('h1', {dir: 'auto', text: family.title}),
            selected && selected.name !== family.title ? h('p', {class: 'detail-variant', dir: 'auto', text: selected.name}) : null
        ),
        variants,
        description ? h('p', {class: 'desc', text: description}) : null,
        infoRows.length ? h('div', {class: 'info'}, infoRows) : null,
        details ? h('details', {class: 'more'},
            h('summary', {text: t('moreDetails')}),
            h('div', {class: 'more-body', text: details})
        ) : null
    );
    screen.appendChild(view);

    const label = selectedPrice === null ? t('unavailable') : t('buyPrice', {price: formatAmount(selectedPrice, state.currency)});
    actionbar.appendChild(h('button', {
        class: 'btn primary lg block', type: 'button', disabled: selectedPrice === null,
        text: label, onclick: () => selected && ctx.buy(selected, family)
    }));
    actionbar.hidden = false;
}
