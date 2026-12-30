export const SVG_NS = 'http://www.w3.org/2000/svg';

const PATHS = {
    store: 'M4 10v10h16V10M3 10l2-6h14l2 6M9 20v-6h6v6',
    orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
    balance: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 13h2',
    account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    close: 'M6 6l12 12M18 6 6 18',
    swap: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
    back: 'M15 5l-7 7 7 7',
    chevron: 'M9 5l7 7-7 7',
    copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01',
    alert: 'M12 4 2.5 20h19zM12 10v4M12 17h.01',
    card: 'M3 6h18v12H3zM3 10h18',
    chain: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
    bank: 'M3 10 12 4l9 6M5 10v9h14v-9M9 19v-5h6v5',
    install: 'M12 4v11M7.5 11.5 12 16l4.5-4.5M5 20h14',
    chat: 'M4 5h16v12H9l-5 4zM8 10h8M8 13h5',
    logout: 'M10 5H5v14h5M14 8l4 4-4 4M18 12H9',
    external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
    lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    refresh: 'M20 11a8 8 0 0 0-14.6-4.2L4 8M4 4v4h4M4 13a8 8 0 0 0 14.6 4.2L20 16M20 20v-4h-4',
    card2: 'M3 6h18v12H3zM3 10h18M7 15h4',
    lang: 'M4 5h9M8.5 3v2M11 5c-.5 4-2.8 7-7 8.5M6 8c1 2.2 2.7 4 5 5M13 20l4-10 4 10M14.5 16.5h5',
    wallet: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 13h2',
    spinner: 'M12 3a9 9 0 1 0 9 9',
    arrow: 'M5 12h14M13 6l6 6-6 6'
};

export function icon(name, className = 'i') {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', className);
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', PATHS[name] || PATHS.info);
    svg.appendChild(path);
    return svg;
}

function appendChildren(parent, children) {
    for (const child of children) {
        if (child == null || child === false || child === true) continue;
        if (Array.isArray(child)) appendChildren(parent, child);
        else if (child instanceof Node) parent.appendChild(child);
        else parent.appendChild(document.createTextNode(String(child)));
    }
}

const BOOLEAN_PROPS = new Set(['disabled', 'hidden', 'readOnly', 'required', 'selected', 'open', 'checked', 'multiple', 'autofocus']);

export function h(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
        if (value == null || value === false) continue;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else if (key === 'dataset') Object.assign(node.dataset, value);
        else if (key === 'value') node.value = String(value);
        else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
        else if (BOOLEAN_PROPS.has(key)) node[key] = !!value;
        else node.setAttribute(key, value === true ? '' : String(value));
    }
    appendChildren(node, children);
    return node;
}

export function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
}

export function spinner() {
    return icon('spinner', 'i spin');
}

export function loadingLine(text) {
    return h('div', {class: 'loading-line', role: 'status'}, spinner(), h('span', {text}));
}

export function thumb(image, label, className = 'thumb') {
    const box = h('span', {class: className, 'aria-hidden': 'true'},
        h('span', {class: 'mono-mark', text: label}));
    if (image) {
        const img = h('img', {
            src: image, alt: '', loading: 'lazy', decoding: 'async',
            referrerpolicy: 'no-referrer',
            onerror: () => img.remove()
        });
        box.appendChild(img);
    }
    return box;
}

export function hero(image, label) {
    const box = h('div', {class: 'hero'}, h('span', {class: 'mono-mark', text: label}));
    if (image) {
        const img = h('img', {
            src: image, alt: '', decoding: 'async', referrerpolicy: 'no-referrer',
            onerror: () => img.remove()
        });
        box.appendChild(img);
    }
    return box;
}

export function notice(tone, message, iconName) {
    const cls = tone === 'error' ? 'alert' : tone === 'ok' ? 'check' : tone === 'warn' ? 'alert' : 'info';
    return h('div', {class: 'notice ' + tone, role: tone === 'error' ? 'alert' : 'status'},
        icon(iconName || cls), h('span', {text: message}));
}

export function statusPill(status, t, small = false) {
    return h('span', {class: 'status-pill tone-' + status.tone + (small ? ' sm' : '')}, t(status.key));
}

let toastTimer = 0;
export function showToast(text) {
    const node = document.getElementById('toast');
    if (!node) return;
    node.textContent = text;
    node.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('on'), 1900);
}

export async function copyText(text) {
    const value = String(text);
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(value);
            return true;
        }
    } catch { /* fall through to the selection fallback */ }
    try {
        const area = h('textarea', {class: 'clip-temp', readonly: true, 'aria-hidden': 'true'});
        area.value = value;
        document.body.appendChild(area);
        area.focus({preventScroll: true});
        area.select();
        const ok = document.execCommand('copy');
        area.remove();
        return ok;
    } catch {
        return false;
    }
}

export function openSheet(dialog, {title, text, noticeText, loginHref, loginLabel, unavailableText, closeLabel}) {
    if (!dialog) return;
    if (dialog.open) dialog.close();
    clear(dialog);
    const body = h('div', {class: 'sheet-body'},
        h('h2', {text: title}),
        text ? h('p', {text}) : null);
    if (noticeText) body.appendChild(h('div', {class: 'sheet-notice'}, notice('warn', noticeText)));
    if (loginHref) {
        body.appendChild(h('a', {class: 'btn primary block', href: loginHref}, h('span', {text: loginLabel})));
    } else if (unavailableText) {
        body.appendChild(notice('warn', unavailableText));
    }
    body.appendChild(h('button', {class: 'btn secondary block', type: 'button', text: closeLabel, onclick: () => dialog.close()}));
    dialog.appendChild(h('div', {class: 'sheet-grip'}));
    dialog.appendChild(body);
    dialog.showModal();
}
