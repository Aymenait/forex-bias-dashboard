// Add these copy functions and confirm payment functions
// They should be in the global scope so onclick handlers can access them

function trackMetaEvent(eventName, params) {
    params = params || {};
    if (window.metaPixel && typeof window.metaPixel.trackEvent === 'function') {
        window.metaPixel.trackEvent(eventName, params);
        return;
    }
    if (typeof fbq !== 'undefined') {
        const command = ['CopyPaymentInfo', 'InterestedLead', 'DeepScroll', 'CategoryFilter'].includes(eventName)
            ? 'trackCustom'
            : 'track';
        fbq(command, eventName, params);
    }
}

// Copy RedotPay ID function
function copyRedotPayID() {
    const redotpayID = document.getElementById('redotpay-id').textContent;

    // Track Copy Event
    trackMetaEvent('CopyPaymentInfo', {
        content_category: 'RedotPay',
        content_type: 'ID'
    });

    navigator.clipboard.writeText(redotpayID).then(() => {
        const copyBtn = document.querySelector('#redotpay-modal .copy-btn');
        const originalHTML = copyBtn.innerHTML;
        copyBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg> Copied!';
        copyBtn.style.backgroundColor = '#39ff14';
        copyBtn.style.color = '#000';
        setTimeout(() => {
            copyBtn.innerHTML = originalHTML;
            copyBtn.style.backgroundColor = '';
            copyBtn.style.color = '';
        }, 2000);
    }).catch(err => {
        alert('Failed to copy: ' + err);
    });
}

// Copy Wallet Address function (for crypto modal)
function copyWalletAddress() {
    const walletAddress = document.getElementById('wallet-address').textContent;

    // Track Copy Event
    trackMetaEvent('CopyPaymentInfo', {
        content_category: 'Crypto',
        content_type: 'Wallet Address'
    });

    navigator.clipboard.writeText(walletAddress).then(() => {
        const copyBtn = document.querySelector('#crypto-modal .copy-btn');
        const originalHTML = copyBtn.innerHTML;
        copyBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg> Copied!';
        copyBtn.style.backgroundColor = '#39ff14';
        copyBtn.style.color = '#000';
        setTimeout(() => {
            copyBtn.innerHTML = originalHTML;
            copyBtn.style.backgroundColor = '';
            copyBtn.style.color = '';
        }, 2000);
    }).catch(err => {
        alert('Failed to copy: ' + err);
    });
}

// Copy BaridiMob RIP function
function copyBaridiMobRIP() {
    const baridimobRIP = document.getElementById('baridimob-rip').textContent;

    // Track Copy Event
    trackMetaEvent('CopyPaymentInfo', {
        content_category: 'BaridiMob',
        content_type: 'RIP'
    });

    navigator.clipboard.writeText(baridimobRIP).then(() => {
        const copyBtn = document.querySelector('#baridimob-modal .copy-btn');
        const originalHTML = copyBtn.innerHTML;
        copyBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg> Copied!';
        copyBtn.style.backgroundColor = '#39ff14';
        copyBtn.style.color = '#000';
        setTimeout(() => {
            copyBtn.innerHTML = originalHTML;
            copyBtn.style.backgroundColor = '';
            copyBtn.style.color = '';
        }, 2000);
    }).catch(err => {
        alert('Failed to copy: ' + err);
    });
}

// The old pages cannot verify payments. Customers who already paid can
// contact support without the browser asserting any order or payment status.
function supportPreviousPayment() {
    const message = 'Hello, I need help verifying a previous 3Ahub payment.';
    window.location.assign('https://wa.me/213782125821?text=' + encodeURIComponent(message));
}
function confirmRedotPayPayment() { supportPreviousPayment(); }
function confirmCryptoPayment() { supportPreviousPayment(); }
function confirmBaridiMobPayment() { supportPreviousPayment(); }
