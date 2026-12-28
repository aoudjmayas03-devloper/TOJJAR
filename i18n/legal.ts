import type { Language } from '../types';

export interface LegalDocument {
  title: string;
  sections: Array<{ heading: string; body: string }>;
}

export const LEGAL_DOCS: Record<Language, Record<'terms' | 'privacy' | 'cookies', LegalDocument>> = {
  en: {
    terms: {
      title: 'Terms of Service',
      sections: [
        {
          heading: '1. Pilot scope and service description',
          body: 'TOJJAR is a digital commerce management platform designed for independent merchants and customers. During the pilot phase, pricing tiers, quotas, and experimental features such as Darija AI order drafting are configurable and provided for evaluation without automatic online billing.',
        },
        {
          heading: '2. Merchant responsibility and AI assistance',
          body: 'The AI Order Assistant is an experimental drafting aid. It never automatically creates, confirms, or ships orders. Merchants remain solely responsible for verifying every customer detail, product variant, price, delivery fee, and legal obligation prior to fulfillment.',
        },
        {
          heading: '3. Data isolation and acceptable use',
          body: 'Each merchant workspace is strictly isolated. Users may not attempt unauthorized access to other workspaces, bypass validation safeguards, or submit malicious content targeting the AI extraction service.',
        },
        {
          heading: '4. No implied social platform affiliation',
          body: 'TOJJAR does not claim official automated DM integration with Instagram, Facebook, or WhatsApp unless explicitly announced after formal API verification.',
        },
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      sections: [
        {
          heading: '1. Data minimization',
          body: 'We collect only the information required to operate merchant workspaces and fulfill customer orders: account contact details, business profile, product catalog, order records, delivery status logs, and voluntarily logged expenses.',
        },
        {
          heading: '2. Customer message processing for AI drafts',
          body: 'When a merchant submits a pasted message to the AI Order Assistant, only the minimal message text and catalog product names are sent to the configured server-side AI provider. Stateless requests are used so pasted customer messages are not retained for model training.',
        },
        {
          heading: '3. Security safeguards',
          body: 'Passwords are hashed using salted scrypt derivation, private API keys remain exclusively on the server, and session tokens are kept in memory rather than browser local storage. Export tools allow merchants to download their own records in JSON or CSV.',
        },
        {
          heading: '4. Retention and legal contact',
          body: 'Before commercial launch, the data controller identity, formal retention schedule, and official contact address will be published in accordance with applicable Algerian personal data protection rules (Law 18-07).',
        },
      ],
    },
    cookies: {
      title: 'Cookies & Local Preferences Policy',
      sections: [
        {
          heading: '1. Essential client preferences',
          body: 'TOJJAR stores only minimal UI preferences (selected language AR/FR/EN and light/dark theme mode) locally in your browser so the interface renders correctly across visits.',
        },
        {
          heading: '2. No advertising trackers',
          body: 'This pilot build does not include third-party advertising pixels, behavioral tracking scripts, or cross-site marketing cookies.',
        },
        {
          heading: '3. Session handling',
          body: 'Authenticated merchant sessions use short-lived server-verified bearer tokens kept in memory for the current session.',
        },
      ],
    },
  },
  fr: {
    terms: {
      title: 'Conditions d’utilisation',
      sections: [
        {
          heading: '1. Périmètre du pilote',
          body: 'TOJJAR est une plateforme de gestion commerciale destinée aux commerçants indépendants et à leurs clients. Durant le pilote, les tarifs, quotas et fonctions expérimentales (dont l’assistant IA darija) sont configurables sans facturation automatique.',
        },
        {
          heading: '2. Responsabilité du commerçant et IA',
          body: 'L’assistant IA constitue une aide expérimentale à la saisie. Il ne confirme, ne crée et n’expédie jamais une commande automatiquement. Le commerçant reste seul responsable de la vérification des informations client, variantes, prix et frais de livraison.',
        },
        {
          heading: '3. Isolation et usage loyal',
          body: 'Chaque espace commerçant est isolé côté serveur. Toute tentative d’accès non autorisé ou de détournement du service d’analyse IA est interdite.',
        },
        {
          heading: '4. Absence d’intégration non vérifiée',
          body: 'TOJJAR ne revendique aucune intégration automatique officielle à Instagram, Facebook ou WhatsApp tant que les autorisations API correspondantes ne sont pas validées.',
        },
      ],
    },
    privacy: {
      title: 'Politique de confidentialité',
      sections: [
        {
          heading: '1. Minimisation des données',
          body: 'Seules les données nécessaires à la gestion de l’espace commerçant et des commandes sont traitées : profil compte, boutique, catalogue, commandes, suivi de livraison et dépenses saisies.',
        },
        {
          heading: '2. Traitement des messages pour l’assistant IA',
          body: 'Lors d’une analyse IA, seul le texte collé et les noms du catalogue nécessaires sont transmis au fournisseur IA côté serveur, en mode sans rétention lorsque disponible.',
        },
        {
          heading: '3. Mesures de sécurité',
          body: 'Les mots de passe sont hachés avec scrypt salé, les clés API restent exclusivement côté serveur et un export JSON/CSV permet de récupérer ses données.',
        },
        {
          heading: '4. Conservation et conformité',
          body: 'Avant mise en production commerciale, l’identité du responsable de traitement et les durées de conservation seront précisées conformément à la législation algérienne applicable (loi 18-07).',
        },
      ],
    },
    cookies: {
      title: 'Politique cookies & préférences',
      sections: [
        {
          heading: '1. Préférences d’interface',
          body: 'TOJJAR mémorise uniquement votre langue choisie (AR/FR/EN) et le thème clair/sombre dans le stockage local du navigateur.',
        },
        {
          heading: '2. Absence de traceurs publicitaires',
          body: 'Aucun cookie publicitaire ni traceur marketing tiers n’est intégré dans cette version pilote.',
        },
        {
          heading: '3. Gestion des sessions',
          body: 'Les sessions authentifiées reposent sur des jetons vérifiés côté serveur conservés en mémoire pendant la navigation.',
        },
      ],
    },
  },
  ar: {
    terms: {
      title: 'شروط الاستخدام',
      sections: [
        {
          heading: '1. نطاق المرحلة التجريبية',
          body: 'منصة التجار TOJJAR مخصصة لمساعدة التجار المستقلين والزبائن. خلال المرحلة التجريبية، تكون الباقات والأسعار والميزات التجريبية مثل مساعد الدارجة قابلة للتعديل دون أي اقتطاع مالي تلقائي.',
        },
        {
          heading: '2. مسؤولية التاجر ومساعد الذكاء الاصطناعي',
          body: 'مساعد الذكاء الاصطناعي أداة تجريبية لاقتراح المسودات فقط، ولا ينشئ أو يؤكد أو يشحن أي طلب تلقائياً. يبقى التاجر مسؤولاً عن التحقق من بيانات الزبون والمنتج والسعر والتوصيل.',
        },
        {
          heading: '3. عزل البيانات والاستخدام المشروع',
          body: 'كل مساحة تاجر معزولة تماماً على الخادم. يُمنع أي استخدام يهدف لتجاوز صلاحيات الوصول أو التلاعب بمساعد التحليل.',
        },
        {
          heading: '4. عدم الادعاء بربط غير موثق',
          body: 'لا تدعي المنصة وجود ربط رسمي تلقائي مع إنستغرام أو فيسبوك أو واتساب قبل التحقق الرسمي من الواجهات البرمجية.',
        },
      ],
    },
    privacy: {
      title: 'سياسة الخصوصية',
      sections: [
        {
          heading: '1. تقليل البيانات المجمعة',
          body: 'نجمع فقط المعلومات الضرورية لتشغيل المتجر وتسيير الطلبات: بيانات الحساب والمتجر والمنتجات والطلبات وسجلات التوصيل والمصاريف المسجلة.',
        },
        {
          heading: '2. معالجة الرسائل في مساعد الذكاء الاصطناعي',
          body: 'عند تحليل رسالة، يُرسل فقط النص المُلصق وأسماء المنتجات اللازمة إلى الخادم بدون حفظ طويل الأمد لتدريب النماذج.',
        },
        {
          heading: '3. إجراءات الحماية',
          body: 'يتم تشفير كلمات المرور بخوارزمية scrypt مع ملح عشوائي، وتبقى مفاتيح API على الخادم فقط، مع إتاحة تصدير البيانات بصيغة JSON وCSV.',
        },
        {
          heading: '4. الحفظ والامتثال القانوني',
          body: 'قبل الإطلاق التجاري الكامل سيتم تحديد هوية مسؤول المعالجة ومدة الحفظ وفق القانون الجزائري المعمول به (القانون 18-07).',
        },
      ],
    },
    cookies: {
      title: 'سياسة ملفات الارتباط والتفضيلات',
      sections: [
        {
          heading: '1. تفضيلات الواجهة الأساسية',
          body: 'يحتفظ المتصفح فقط بخيار اللغة (العربية / الفرنسية / الإنجليزية) والوضع الفاتح أو الداكن.',
        },
        {
          heading: '2. بدون متتبعات إعلانية',
          body: 'لا تتضمن هذه النسخة التجريبية أي ملفات تتبع إعلاني أو تسويقي لجهات خارجية.',
        },
        {
          heading: '3. جلسات العمل',
          body: 'تتم المصادقة عبر رموز مؤقتة تُدار في الذاكرة وتُتحقق على الخادم.',
        },
      ],
    },
  },
};
