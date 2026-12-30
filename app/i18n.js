export const LANGS = ['ar', 'fr', 'en'];
export const CURRENCIES = ['DZD', 'USDT'];

const STRINGS = {
    tabStore: { ar: 'المتجر', fr: 'Boutique', en: 'Store' },
    tabOrders: { ar: 'طلباتي', fr: 'Commandes', en: 'Orders' },
    tabBalance: { ar: 'الرصيد', fr: 'Solde', en: 'Balance' },
    tabAccount: { ar: 'حسابي', fr: 'Compte', en: 'Account' },

    searchPlaceholder: { ar: 'ابحث عن منتج…', fr: 'Rechercher un produit…', en: 'Search products…' },
    searchLabel: { ar: 'البحث في المتجر', fr: 'Rechercher dans la boutique', en: 'Search the store' },
    all: { ar: 'الكل', fr: 'Tout', en: 'All' },
    stockIn: { ar: 'متوفر', fr: 'En stock', en: 'In stock' },
    stockOut: { ar: 'غير متوفر', fr: 'Épuisé', en: 'Sold out' },
    optionsCount: { ar: '{n} عروض', fr: '{n} offres', en: '{n} offers' },
    emptyTitle: { ar: 'لا توجد نتائج', fr: 'Aucun résultat', en: 'No matches' },
    emptyText: { ar: 'جرّب بحثًا أو فئة أخرى.', fr: 'Essayez une autre recherche ou catégorie.', en: 'Try another search or category.' },
    showAll: { ar: 'عرض الكل', fr: 'Tout afficher', en: 'Show all' },
    catalogError: { ar: 'تعذّر تحميل المتجر.', fr: 'Impossible de charger la boutique.', en: 'Could not load the store.' },
    retry: { ar: 'إعادة المحاولة', fr: 'Réessayer', en: 'Retry' },
    loading: { ar: 'جارٍ التحميل…', fr: 'Chargement…', en: 'Loading…' },
    offline: { ar: 'أنت غير متصل بالإنترنت.', fr: 'Vous êtes hors ligne.', en: 'You are offline.' },

    back: { ar: 'رجوع', fr: 'Retour', en: 'Back' },
    warranty: { ar: 'الضمان', fr: 'Garantie', en: 'Warranty' },
    warrantyDays: { ar: '{n} يوم', fr: '{n} jours', en: '{n} days' },
    warrantyOneDay: { ar: 'يوم واحد', fr: '1 jour', en: '1 day' },
    warrantyNone: { ar: 'بدون ضمان', fr: 'Sans garantie', en: 'No warranty' },
    warrantyUnknown: { ar: 'غير محدّد', fr: 'Non précisée', en: 'Not specified' },
    delivery: { ar: 'التسليم', fr: 'Livraison', en: 'Delivery' },
    moreDetails: { ar: 'تفاصيل أكثر', fr: 'Plus de détails', en: 'More details' },
    buy: { ar: 'اشترِ', fr: 'Acheter', en: 'Buy' },
    unavailable: { ar: 'غير متوفر', fr: 'Indisponible', en: 'Unavailable' },
    buyPrice: { ar: 'اشترِ · {price}', fr: 'Acheter · {price}', en: 'Buy · {price}' },

    loginTitle: { ar: 'تسجيل الدخول', fr: 'Connexion', en: 'Sign in' },
    loginText: {
        ar: 'سجّل الدخول عبر Telegram لمتابعة طلباتك وإتمام الشراء.',
        fr: 'Connectez-vous avec Telegram pour commander et suivre vos commandes.',
        en: 'Sign in with Telegram to order and track your orders.'
    },
    loginButton: { ar: 'تسجيل الدخول عبر Telegram', fr: 'Se connecter avec Telegram', en: 'Sign in with Telegram' },
    loginUnavailable: {
        ar: 'تسجيل الدخول عبر Telegram غير متاح حاليًا.',
        fr: 'La connexion avec Telegram est indisponible pour le moment.',
        en: 'Telegram sign-in is currently unavailable.'
    },
    loginRequired: {
        ar: 'سجّل الدخول لإتمام الشراء.',
        fr: 'Connectez-vous pour finaliser votre achat.',
        en: 'Sign in to complete your purchase.'
    },
    cancel: { ar: 'إلغاء', fr: 'Annuler', en: 'Cancel' },
    sessionExpired: { ar: 'انتهت صلاحية الجلسة. سجّل الدخول من جديد.', fr: 'Votre session a expiré. Reconnectez-vous.', en: 'Your session has expired. Please sign in again.' },

    checkoutTitle: { ar: 'الدفع', fr: 'Paiement', en: 'Payment' },
    methodTitle: { ar: 'طريقة الدفع', fr: 'Moyen de paiement', en: 'Payment method' },
    payAmount: { ar: 'ادفع · {amount}', fr: 'Payer · {amount}', en: 'Pay · {amount}' },
    processing: { ar: 'جارٍ المعالجة…', fr: 'Traitement…', en: 'Processing…' },
    quoteLoading: { ar: 'جارٍ تأكيد السعر…', fr: 'Confirmation du prix…', en: 'Confirming price…' },
    quoteError: { ar: 'تعذّر تأكيد السعر. لم يتم الدفع.', fr: 'Prix non confirmé. Aucun paiement effectué.', en: 'Price not confirmed. No payment taken.' },
    noMethods: { ar: 'لا توجد طريقة دفع متاحة بـ {currency}.', fr: 'Aucun moyen de paiement disponible en {currency}.', en: 'No payment method available in {currency}.' },
    tryOther: { ar: 'جرّب {other}', fr: 'Essayer en {other}', en: 'Try {other}' },
    priceChanged: {
        ar: 'تغيّر السعر: المبلغ الجديد {price}. راجع قبل الدفع.',
        fr: 'Le prix a changé : nouveau montant {price}. Vérifiez avant de payer.',
        en: 'The price changed: new amount {price}. Review before paying.'
    },
    errOutOfStock: { ar: 'نفد المخزون.', fr: 'Produit épuisé.', en: 'Sold out.' },
    errInsufficient: { ar: 'رصيدك غير كافٍ.', fr: 'Solde insuffisant.', en: 'Insufficient balance.' },
    errUnavailable: { ar: 'هذا الخيار غير متاح.', fr: 'Cette option n’est pas disponible.', en: 'This option is unavailable.' },
    errConflict: { ar: 'تغيّر الطلب. راجع اختيارك.', fr: 'La commande a changé. Vérifiez votre sélection.', en: 'The order changed. Review your selection.' },
    errGeneric: { ar: 'تعذّر إتمام العملية. حاول مجددًا.', fr: 'L’opération a échoué. Réessayez.', en: 'The operation failed. Try again.' },

    methodWallet: { ar: 'الرصيد', fr: 'Solde', en: 'Balance' },
    methodBinance: { ar: 'Binance Pay', fr: 'Binance Pay', en: 'Binance Pay' },
    methodTrc20: { ar: 'USDT · TRC20', fr: 'USDT · TRC20', en: 'USDT · TRC20' },
    methodBep20: { ar: 'USDT · BEP20', fr: 'USDT · BEP20', en: 'USDT · BEP20' },
    methodPlasma: { ar: 'USDT · Plasma', fr: 'USDT · Plasma', en: 'USDT · Plasma' },
    methodBaridi: { ar: 'BaridiMob', fr: 'BaridiMob', en: 'BaridiMob' },
    verifyAuto: { ar: 'تحقّق تلقائي', fr: 'Vérification automatique', en: 'Automatic verification' },
    verifyManual: { ar: 'تحقّق يدوي', fr: 'Vérification manuelle', en: 'Manual verification' },
    verifyWallet: { ar: 'خصم فوري من الرصيد', fr: 'Débit immédiat du solde', en: 'Instant balance payment' },

    orderTitle: { ar: 'الطلب', fr: 'Commande', en: 'Order' },
    orderRef: { ar: 'المرجع', fr: 'Référence', en: 'Reference' },
    orderMethod: { ar: 'طريقة الدفع', fr: 'Moyen de paiement', en: 'Payment method' },
    destination: { ar: 'المستفيد', fr: 'Destinataire', en: 'Recipient' },
    beneficiary: { ar: 'صاحب الحساب', fr: 'Bénéficiaire', en: 'Beneficiary' },
    network: { ar: 'الشبكة', fr: 'Réseau', en: 'Network' },
    exactAmount: { ar: 'المبلغ المطلوب', fr: 'Montant exact', en: 'Exact amount' },
    howToPay: { ar: 'كيف أدفع؟', fr: 'Comment payer ?', en: 'How do I pay?' },
    copy: { ar: 'نسخ', fr: 'Copier', en: 'Copy' },
    copied: { ar: 'تم النسخ', fr: 'Copié', en: 'Copied' },
    copyFailed: { ar: 'تعذّر النسخ.', fr: 'Copie impossible.', en: 'Copy failed.' },
    pendingNote: {
        ar: 'أرسل المبلغ المطلوب ثم أدخل إثبات الدفع أدناه.',
        fr: 'Envoyez le montant exact, puis ajoutez votre preuve de paiement ci-dessous.',
        en: 'Send the exact amount, then submit your payment proof below.'
    },
    proofLabelBinance: { ar: 'رقم طلب Binance Pay (Order ID)', fr: 'Order ID Binance Pay', en: 'Binance Pay Order ID' },
    proofLabelTxid: { ar: 'معرّف المعاملة (TxID)', fr: 'Identifiant de transaction (TxID)', en: 'Transaction ID (TxID)' },
    proofSubmit: { ar: 'إرسال', fr: 'Envoyer', en: 'Submit' },
    proofRequired: { ar: 'أدخل قيمة صحيحة.', fr: 'Saisissez une valeur valide.', en: 'Enter a valid value.' },
    receiptLabel: { ar: 'صورة الوصل', fr: 'Image du reçu', en: 'Receipt image' },
    receiptChoose: { ar: 'اختر صورة', fr: 'Choisir une image', en: 'Choose an image' },
    receiptHint: { ar: 'PNG أو JPEG أو WebP · 2 ميغابايت كحد أقصى', fr: 'PNG, JPEG ou WebP · 2 Mo max.', en: 'PNG, JPEG or WebP · 2 MB max.' },
    receiptSubmit: { ar: 'إرسال الوصل', fr: 'Envoyer le reçu', en: 'Submit receipt' },
    receiptInvalid: {
        ar: 'صورة غير صالحة. استخدم PNG أو JPEG أو WebP (2 ميغابايت كحد أقصى).',
        fr: 'Image invalide. Utilisez PNG, JPEG ou WebP (2 Mo max.).',
        en: 'Invalid image. Use PNG, JPEG or WebP (2 MB max.).'
    },
    customerInputDefault: { ar: 'معلومة مطلوبة للتسليم', fr: 'Information requise pour la livraison', en: 'Information required for delivery' },
    customerInputSubmit: { ar: 'إرسال', fr: 'Envoyer', en: 'Send' },
    refresh: { ar: 'تحديث', fr: 'Actualiser', en: 'Refresh' },
    autoRefresh: { ar: 'تحديث تلقائي', fr: 'Mise à jour automatique', en: 'Auto refresh' },
    awaitingNote: {
        ar: 'تم استلام الإثبات. نتحقق من الدفع الآن.',
        fr: 'Preuve reçue. Nous vérifions votre paiement.',
        en: 'Proof received. We are verifying your payment.'
    },
    paidNote: {
        ar: 'تم التحقق من الدفع. الطلب قيد التجهيز.',
        fr: 'Paiement vérifié. Votre commande est en préparation.',
        en: 'Payment verified. Your order is being prepared.'
    },
    deliveredNote: { ar: 'تم تسليم طلبك.', fr: 'Votre commande est livrée.', en: 'Your order has been delivered.' },
    expiredNote: { ar: 'انتهت صلاحية هذا الطلب.', fr: 'Cette commande a expiré.', en: 'This order has expired.' },
    rejectedNote: { ar: 'تم رفض الإثبات. تواصل مع الدعم مع رقم المرجع.', fr: 'Preuve refusée. Contactez le support avec votre référence.', en: 'Proof rejected. Contact support with your reference.' },
    canceledNote: { ar: 'تم إلغاء هذا الطلب.', fr: 'Cette commande a été annulée.', en: 'This order was canceled.' },
    refundedNote: { ar: 'تمت إعادة مبلغ هذا الطلب.', fr: 'Cette commande a été remboursée.', en: 'This order was refunded.' },
    deliveryTitle: { ar: 'محتوى الطلب', fr: 'Contenu de la commande', en: 'Order content' },
    copyDelivery: { ar: 'نسخ المحتوى', fr: 'Copier le contenu', en: 'Copy content' },
    newOrder: { ar: 'طلب جديد', fr: 'Nouvelle commande', en: 'New order' },
    backToStore: { ar: 'العودة إلى المتجر', fr: 'Retour à la boutique', en: 'Back to store' },
    viewOrders: { ar: 'طلباتي', fr: 'Mes commandes', en: 'My orders' },
    orderLoading: { ar: 'جارٍ تحميل الطلب…', fr: 'Chargement de la commande…', en: 'Loading order…' },
    orderNotFound: { ar: 'الطلب غير موجود.', fr: 'Commande introuvable.', en: 'Order not found.' },
    submitError: { ar: 'تعذّر الإرسال. حاول مجددًا.', fr: 'Envoi impossible. Réessayez.', en: 'Could not submit. Try again.' },
    orderExpiry: { ar: 'تنتهي في {date}', fr: 'Expire le {date}', en: 'Expires {date}' },
    orderDate: { ar: 'التاريخ', fr: 'Date', en: 'Date' },

    statusPending: { ar: 'بانتظار الدفع', fr: 'En attente de paiement', en: 'Awaiting payment' },
    statusAwaiting: { ar: 'قيد التحقق', fr: 'En cours de vérification', en: 'Under review' },
    statusPaid: { ar: 'قيد التجهيز', fr: 'En préparation', en: 'Preparing' },
    statusDelivered: { ar: 'تم التسليم', fr: 'Livré', en: 'Delivered' },
    statusExpired: { ar: 'منتهي الصلاحية', fr: 'Expiré', en: 'Expired' },
    statusCredited: { ar: 'تمت الإضافة', fr: 'Crédité', en: 'Credited' },
    statusRejected: { ar: 'مرفوض', fr: 'Refusé', en: 'Rejected' },
    statusRefunded: { ar: 'مُسترد', fr: 'Remboursé', en: 'Refunded' },
    statusCanceled: { ar: 'ملغى', fr: 'Annulé', en: 'Canceled' },
    statusUnknown: { ar: 'الحالة غير معروفة', fr: 'Statut inconnu', en: 'Unknown status' },

    ordersTitle: { ar: 'طلباتي', fr: 'Commandes', en: 'Orders' },
    ordersEmptyTitle: { ar: 'لا توجد طلبات', fr: 'Aucune commande', en: 'No orders yet' },
    ordersEmptyText: { ar: 'ستظهر مشترياتك هنا.', fr: 'Vos achats apparaîtront ici.', en: 'Your purchases will appear here.' },
    browseStore: { ar: 'تصفّح المتجر', fr: 'Voir la boutique', en: 'Browse the store' },
    ordersError: { ar: 'تعذّر تحميل الطلبات.', fr: 'Impossible de charger les commandes.', en: 'Could not load orders.' },

    balanceTitle: { ar: 'الرصيد', fr: 'Solde', en: 'Balance' },
    balanceAvailable: { ar: 'الرصيد المتاح', fr: 'Solde disponible', en: 'Available balance' },
    balanceNote: { ar: 'يمكن استعماله للدفع عند إتمام الطلب.', fr: 'Utilisable pour payer vos commandes.', en: 'Usable to pay for your orders.' },
    balanceError: { ar: 'تعذّر تحميل الرصيد.', fr: 'Impossible de charger le solde.', en: 'Could not load the balance.' },

    topUpCta: { ar: 'شحن الرصيد', fr: 'Recharger le solde', en: 'Top up balance' },
    topUpTitle: { ar: 'شحن الرصيد', fr: 'Recharger le solde', en: 'Top up balance' },
    topUpIntro: {
        ar: 'اختر مبلغًا بعملة USDT. لا يُضاف الرصيد إلا بعد تأكيد الدفع.',
        fr: 'Choisissez un montant en USDT. Le solde n’est crédité qu’après confirmation du paiement.',
        en: 'Choose an amount in USDT. Your balance is only credited once the payment is confirmed.'
    },
    topUpAmountLabel: { ar: 'المبلغ (USDT)', fr: 'Montant (USDT)', en: 'Amount (USDT)' },
    topUpRange: { ar: 'بين {min} و{max} USDT، برقمين عشريين كحد أقصى.', fr: 'Entre {min} et {max} USDT, 2 décimales max.', en: 'Between {min} and {max} USDT, 2 decimals max.' },
    topUpAmountInvalid: {
        ar: 'مبلغ غير صالح. استعمل رقمين عشريين كحد أقصى ضمن الحدود المبينة.',
        fr: 'Montant invalide. Utilisez au plus 2 décimales dans les limites indiquées.',
        en: 'Invalid amount. Use at most 2 decimals within the shown limits.'
    },
    topUpMethodTitle: { ar: 'طريقة الشحن', fr: 'Moyen de recharge', en: 'Top-up method' },
    topUpSubmit: { ar: 'إنشاء طلب الشحن', fr: 'Créer la demande de recharge', en: 'Create top-up request' },
    topUpResumeTitle: { ar: 'طلبات الشحن السابقة', fr: 'Recharges précédentes', en: 'Previous top-ups' },
    topUpResume: { ar: 'متابعة', fr: 'Reprendre', en: 'Resume' },
    topUpResumeExpired: { ar: 'عرض', fr: 'Voir', en: 'View' },
    topUpResumeEntry: { ar: 'شحناتي', fr: 'Mes recharges', en: 'My top-ups' },
    topUpResumeError: {
        ar: 'تعذّر تحميل طلبات الشحن السابقة. إذا كنت قد دفعت بالفعل فلا تبدأ طلبًا جديدًا: أعد المحاولة لاستعادته.',
        fr: 'Impossible de charger vos recharges précédentes. Si vous avez déjà payé, ne recommencez pas : réessayez pour les retrouver.',
        en: 'Could not load your previous top-ups. If you already paid, do not start again: retry to recover them.'
    },
    topUpNewDisabled: {
        ar: 'الشحن الجديد غير متاح مؤقتًا. تبقى طلبات الشحن الموجودة قابلة للمتابعة.',
        fr: 'Les nouvelles recharges sont temporairement indisponibles. Vos recharges existantes restent accessibles.',
        en: 'New top-ups are temporarily unavailable. Your existing top-ups remain accessible.'
    },
    topUpNewTitle: { ar: 'طلب شحن جديد', fr: 'Nouvelle recharge', en: 'New top-up' },
    topUpNotFound: {
        ar: 'لم يُعثر على طلب الشحن هذا أو أنه لا يخص حسابك.',
        fr: 'Cette recharge est introuvable ou n’appartient pas à votre compte.',
        en: 'This top-up was not found or does not belong to your account.'
    },
    topUpNoMethods: {
        ar: 'لا توجد طريقة شحن متاحة حاليًا.',
        fr: 'Aucun moyen de recharge disponible pour le moment.',
        en: 'No top-up method is available right now.'
    },
    topUpInstructionsNote: {
        ar: 'أرسل المبلغ المطلوب بالضبط. لا يُضاف الرصيد إلا بعد التحقق من الدفع.',
        fr: 'Envoyez exactement le montant demandé. Le solde n’est crédité qu’après vérification du paiement.',
        en: 'Send exactly the requested amount. The balance is only credited after the payment is verified.'
    },
    topUpPendingNote: {
        ar: 'نفّذ الدفع أدناه ثم أدخل إثبات الدفع.',
        fr: 'Effectuez le paiement ci-dessous, puis saisissez votre preuve de paiement.',
        en: 'Make the payment below, then submit your payment proof.'
    },
    topUpAwaitingNote: {
        ar: 'تم استلام الإثبات. عملية الشحن قيد المراجعة اليدوية، وسيُضاف الرصيد بعد الموافقة فقط.',
        fr: 'Preuve reçue. La recharge est en cours de vérification manuelle ; le solde sera crédité après validation uniquement.',
        en: 'Proof received. The top-up is under manual review; the balance is credited only after approval.'
    },
    topUpCreditedNote: { ar: 'تم شحن الرصيد بعد تأكيد الدفع.', fr: 'Solde rechargé après confirmation du paiement.', en: 'Balance topped up after payment confirmation.' },
    topUpExpiredNote: {
        ar: 'انتهت صلاحية طلب الشحن. لم يُضف أي مبلغ.',
        fr: 'Cette demande de recharge a expiré. Aucun montant n’a été crédité.',
        en: 'This top-up request has expired. No amount was credited.'
    },
    topUpSafety: { ar: 'لا شحن بدون تأكيد الدفع.', fr: 'Aucun crédit sans paiement confirmé.', en: 'No credit without confirmed payment.' },
    topUpLateProof: {
        ar: 'إن كنت أرسلت الدفعة قبل انتهاء المدة، تواصل مع الدعم مع رقم المرجع.',
        fr: 'Si vous avez envoyé le paiement avant l’expiration, contactez le support avec votre référence.',
        en: 'If you sent the payment before expiry, contact support with your reference.'
    },
    topUpNew: { ar: 'طلب شحن جديد', fr: 'Nouvelle recharge', en: 'New top-up' },
    topUpClose: { ar: 'إغلاق', fr: 'Fermer', en: 'Close' },
    topUpCreditedBalance: { ar: 'الرصيد الجديد: {amount}', fr: 'Nouveau solde : {amount}', en: 'New balance: {amount}' },
    topUpErrAlreadyCredited: { ar: 'تمت إضافة هذه العملية بالفعل.', fr: 'Cette recharge est déjà créditée.', en: 'This top-up is already credited.' },
    topUpErrProofSubmitted: {
        ar: 'تم إرسال إثبات مسبقًا لهذه العملية.',
        fr: 'Une preuve a déjà été envoyée pour cette recharge.',
        en: 'A proof was already submitted for this top-up.'
    },
    topUpErrReused: {
        ar: 'هذا الدفع مستعمل مسبقًا في عملية شحن أو طلب آخر.',
        fr: 'Ce paiement est déjà utilisé pour une autre recharge ou commande.',
        en: 'This payment was already used for another top-up or order.'
    },
    topUpErrNotVerified: {
        ar: 'لم يتم التحقق من الدفع. تحقق من المبلغ والعملة والمرجع.',
        fr: 'Paiement non vérifié. Vérifiez le montant, la devise et la référence.',
        en: 'Payment not verified. Check the amount, currency and reference.'
    },
    topUpErrWrongAmount: {
        ar: 'المبلغ المستلم لا يطابق المبلغ المطلوب.',
        fr: 'Le montant reçu ne correspond pas au montant demandé.',
        en: 'The received amount does not match the requested amount.'
    },
    topUpErrWrongCurrency: {
        ar: 'عملة الدفع غير مطابقة (USDT مطلوب).',
        fr: 'La devise du paiement ne correspond pas (USDT requis).',
        en: 'The payment currency does not match (USDT required).'
    },
    topUpErrTooOld: {
        ar: 'الدفع أقدم من المدة المسموحة لهذا الطلب.',
        fr: 'Paiement trop ancien pour cette demande.',
        en: 'The payment is too old for this request.'
    },
    topUpErrNotIncoming: {
        ar: 'الدفع ليس تحويلًا واردًا إلى المستفيد المبيّن.',
        fr: 'Le paiement n’est pas un transfert entrant vers le destinataire indiqué.',
        en: 'The payment is not an incoming transfer to the shown recipient.'
    },
    topUpErrTxPending: {
        ar: 'المعاملة لا تزال بانتظار التأكيد. أعد المحاولة بعد قليل (هذا الفحص لا يستهلك محاولة).',
        fr: 'Transaction encore en attente de confirmation. Réessayez dans quelques instants (cette vérification ne consomme pas de tentative).',
        en: 'Transaction still awaiting confirmation. Try again shortly (this check does not use an attempt).'
    },
    topUpErrExpired: {
        ar: 'انتهت صلاحية طلب الشحن. لم يُضف أي مبلغ.',
        fr: 'Cette demande de recharge a expiré. Aucun montant n’a été crédité.',
        en: 'This top-up request has expired. No amount was credited.'
    },

    accountTitle: { ar: 'حسابي', fr: 'Compte', en: 'Account' },
    guestTitle: { ar: 'مرحبًا', fr: 'Bienvenue', en: 'Welcome' },
    guestText: { ar: 'سجّل الدخول عبر Telegram لمتابعة طلباتك.', fr: 'Connectez-vous avec Telegram pour suivre vos commandes.', en: 'Sign in with Telegram to track your orders.' },
    installTitle: { ar: 'تثبيت التطبيق', fr: 'Installer l’application', en: 'Install the app' },
    installButton: { ar: 'تثبيت', fr: 'Installer', en: 'Install' },
    installed: { ar: 'التطبيق مثبّت', fr: 'Application installée', en: 'App installed' },
    installIos: { ar: 'من المشاركة اختر « إضافة إلى الشاشة الرئيسية ».', fr: 'Partagez puis « Sur l’écran d’accueil ».', en: 'Share, then “Add to Home Screen”.' },
    installBrowser: { ar: 'من قائمة المتصفح اختر « تثبيت التطبيق ».', fr: 'Menu du navigateur → Installer l’application.', en: 'Browser menu → Install app.' },
    helpTitle: { ar: 'المساعدة', fr: 'Aide', en: 'Support' },
    logout: { ar: 'تسجيل الخروج', fr: 'Se déconnecter', en: 'Sign out' },
    loggingOut: { ar: 'جارٍ الخروج…', fr: 'Déconnexion…', en: 'Signing out…' },

    catStreaming: { ar: 'بث', fr: 'Streaming', en: 'Streaming' },
    catAI: { ar: 'ذكاء اصطناعي وأدوات', fr: 'IA & Outils', en: 'AI & Tools' },
    catVPN: { ar: 'VPN', fr: 'VPN', en: 'VPN' },
    catSoftware: { ar: 'برامج', fr: 'Logiciels', en: 'Software' },
    catMusic: { ar: 'موسيقى', fr: 'Musique', en: 'Music' },
    catOther: { ar: 'أخرى', fr: 'Autres', en: 'Other' },

    orderStatusLabel: { ar: 'الحالة', fr: 'Statut', en: 'Status' },
    totalLabel: { ar: 'المجموع', fr: 'Total', en: 'Total' },
    languageLabel: { ar: 'اللغة', fr: 'Langue', en: 'Language' },
    currencyLabel: { ar: 'العملة', fr: 'Devise', en: 'Currency' },
    proofLimitReached: {
        ar: 'استنفدت محاولات إرسال الإثبات. تواصل مع الدعم مع رقم المرجع.',
        fr: 'Tentatives de preuve épuisées. Contactez le support avec votre référence.',
        en: 'No proof attempts left. Contact support with your reference.'
    },
    signalChecking: { ar: 'جارٍ التحقق من الدفع…', fr: 'Vérification du paiement…', en: 'Checking payment…' },
    signalDelivered: { ar: 'تم التسليم', fr: 'Commande livrée', en: 'Order delivered' }
};

export const CATEGORY_ORDER = ['streaming', 'ai', 'vpn', 'software', 'music', 'other'];

const CATEGORY_KEYS = new Map([
    ['streaming', 'catStreaming'],
    ['ai & outils', 'catAI'], ['ai & tools', 'catAI'], ['ai', 'catAI'],
    ['vpns', 'catVPN'], ['vpn', 'catVPN'],
    ['logiciels', 'catSoftware'], ['software', 'catSoftware'],
    ['musique', 'catMusic'], ['music', 'catMusic'],
    ['عام', 'catOther'], ['general', 'catOther'], ['autres', 'catOther'], ['other', 'catOther'], ['divers', 'catOther']
]);

export function normalizeLang(value) {
    const code = String(value || '').toLowerCase().slice(0, 2);
    return LANGS.includes(code) ? code : null;
}

export function normalizeCurrency(value) {
    const code = String(value || '').toUpperCase();
    return CURRENCIES.includes(code) ? code : null;
}

export function isRtl(lang) {
    return lang === 'ar';
}

export function hasString(key) {
    return Object.hasOwn(STRINGS, key);
}

export function translate(lang, key, params = {}) {
    const entry = Object.hasOwn(STRINGS, key) ? STRINGS[key] : null;
    const template = entry ? (entry[lang] ?? entry.en) : key;
    return template.replace(/\{(\w+)\}/g, (_, name) => (Object.hasOwn(params, name) ? String(params[name]) : ''));
}

// The catalogue's `category` field is sometimes a real category and sometimes
// a variant label (warranty, balance...). Only these canonical categories are
// shown as filters; anything else stays a variant label.
export function canonicalCategory(category) {
    const raw = typeof category === 'string' ? category.trim().toLowerCase() : '';
    const key = CATEGORY_KEYS.get(raw);
    if (!key) return null;
    return {
        catStreaming: 'streaming', catAI: 'ai', catVPN: 'vpn',
        catSoftware: 'software', catMusic: 'music', catOther: 'other'
    }[key];
}

export function categoryLabel(category, lang) {
    const raw = typeof category === 'string' ? category.trim() : '';
    if (!raw) return '';
    const key = CATEGORY_KEYS.get(raw.toLowerCase());
    return key ? translate(lang, key) : raw.slice(0, 40);
}

export function stringsFor(lang) {
    return Object.fromEntries(Object.keys(STRINGS).map(key => [key, translate(lang, key)]));
}

export const STRING_KEYS = Object.keys(STRINGS);
