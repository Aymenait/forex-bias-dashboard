(() => {
    function initSiteGate() {
        const gate = document.querySelector('.site-gate');
        if (!gate || gate.dataset.initialized === 'true') return;
        gate.dataset.initialized = 'true';
        const choices = Array.from(gate.querySelectorAll('.site-gate-choice'));
        const subtitle = gate.querySelector('.site-gate-subtitle');
        const showPage = () => {
            document.documentElement.classList.remove('gate-open');
            document.body.classList.remove('gate-open');
            document.body.classList.add('gate-passed');
            window.dispatchEvent(new Event('siteGatePassed'));
        };
        let passed = false;
        try { passed = sessionStorage.getItem('siteGatePassed') === 'true'; } catch {}
        if (passed || window.location.hash) {
            gate.remove(); showPage(); return;
        }
        document.documentElement.classList.add('gate-open');
        document.body.classList.add('gate-open');
        gate.classList.remove('is-loading');
        gate.classList.add('is-ready');
        choices.forEach(button => { button.disabled = false; });
        if (subtitle) subtitle.textContent = 'Choose your section';
        const passGate = (target = 'products') => {
            if (!gate.isConnected) return;
            try { sessionStorage.setItem('siteGatePassed', 'true'); } catch {}
            if (target === 'games') {
                window.location.href = 'games_landing.html'; return;
            }
            gate.querySelectorAll('video').forEach(video => video.pause());
            showPage();
            window.setTimeout(() => gate.remove(), 350);
        };
        choices.forEach(button => button.addEventListener('click', () => passGate(button.dataset.gateTarget || 'products')));
        document.addEventListener('keydown', event => {
            if (event.key === 'Enter' && gate.isConnected && document.body.classList.contains('gate-open') && !event.target.closest?.('button,a,input,textarea,select')) passGate();
        });
        // Decorative videos should not contend with content. A quick visitor can leave before they download.
        const loadDecoration = () => {
            if (!gate.isConnected || !document.body.classList.contains('gate-open')) return;
            gate.querySelectorAll('video[data-gate-src]').forEach(video => {
                video.src = video.dataset.gateSrc;
                video.play().catch(() => {});
            });
        };
        if ('requestIdleCallback' in window) requestIdleCallback(loadDecoration, {timeout:1000});
        else window.setTimeout(loadDecoration, 350);
    }
    if (document.querySelector('.site-gate')) initSiteGate();
    else document.addEventListener('DOMContentLoaded', initSiteGate, {once:true});
})();