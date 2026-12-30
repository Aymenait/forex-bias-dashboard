// Payment steps adapted from checkout-payment-guide.mjs so the PWA stays
// self-contained inside /app/ (same wording as the native web checkout).
export const guide = {
    fr: {
        send: 'Envoyer', transfer: 'Valider le virement', network: 'Réseau',
        how: 'Comment payer ?', amount: 'Montant exact',
        copy: 'Copier', copied: 'Copié', copyFailed: 'Copie impossible. Réessayez.',
        binance: ['Dans Pay → Send, choisissez USDT puis Send to Binance users. Sélectionnez Binance ID et collez l’identifiant du destinataire affiché ci-dessus. Vérifiez le montant exact sous Payee will Receive avant de confirmer.',
            'Dans Pay → History, ouvrez le paiement et copiez son Order ID.',
            'Saisissez cet Order ID ci-dessous. La référence de la boutique sert au suivi de la commande.'],
        chain: ['Dans votre portefeuille, choisissez USDT et le réseau indiqué ci-dessus.',
            'Vérifiez le réseau, le montant exact et l’adresse du destinataire avant de confirmer.',
            'Ouvrez le transfert terminé dans l’historique, copiez le TxID (hash de transaction) et envoyez-le ci-dessous.'],
        baridi: ['Dans BaridiMob, ouvrez Virement et saisissez le bénéficiaire et le montant indiqués.',
            'Vérifiez les données, confirmez le virement et enregistrez le reçu.',
            'Ajoutez une image lisible du reçu ci-dessous pour la vérification.']
    },
    en: {
        send: 'Send', transfer: 'Confirm transfer', network: 'Network',
        how: 'How do I pay?', amount: 'Exact amount',
        copy: 'Copy', copied: 'Copied', copyFailed: 'Could not copy. Try again.',
        binance: ['In Pay → Send, choose USDT, then Send to Binance users. Select Binance ID and paste the recipient’s ID shown above. Check the exact amount under Payee will Receive before confirming.',
            'Go to Pay → History, open the payment and copy its Order ID.',
            'Enter that Order ID below. Use the store reference to track your order.'],
        chain: ['In your wallet, choose USDT and the network shown above.',
            'Check the network, exact amount and recipient address before confirming.',
            'Open the completed transfer in your history, copy the TxID (transaction hash) and submit it below.'],
        baridi: ['In BaridiMob, open Transfer and enter the recipient and amount shown above.',
            'Check the details, confirm the transfer and save the receipt.',
            'Upload a clear image of that receipt below for verification.']
    },
    ar: {
        send: 'إرسال', transfer: 'تأكيد التحويل', network: 'الشبكة',
        how: 'كيف أدفع؟', amount: 'المبلغ المطلوب',
        copy: 'نسخ', copied: 'تم النسخ', copyFailed: 'تعذّر النسخ. حاول مجددًا.',
        binance: ['افتح Pay ثم Send، واختر USDT ثم Send to Binance users. اختر Binance ID والصق معرّف المستفيد الظاهر أعلاه. تأكّد من المبلغ تحت Payee will Receive قبل التأكيد.',
            'افتح Pay ثم History، وافتح عملية الدفع وانسخ Order ID.',
            'أدخل Order ID أدناه. مرجع المتجر يُستخدم لمتابعة طلبك.'],
        chain: ['اختر USDT في محفظتك واختر نفس الشبكة الظاهرة أعلاه.',
            'راجع الشبكة والمبلغ وعنوان المستفيد قبل تأكيد التحويل.',
            'افتح التحويل المكتمل في السجل وانسخ معرّف المعاملة (TxID) وأرسله أدناه.'],
        baridi: ['افتح التحويل في BaridiMob وأدخل المستفيد والمبلغ الظاهرين أعلاه.',
            'راجع المعلومات، أكّد التحويل واحفظ الوصل.',
            'أرفق صورة واضحة للوصل أدناه للتحقق.']
    }
};

export function guideType(method) {
    if (method === 'binance_pay') return 'binance';
    if (method === 'baridimob') return 'baridi';
    if (typeof method === 'string' && method.startsWith('usdt_')) return 'chain';
    return '';
}
