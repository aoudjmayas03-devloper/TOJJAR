import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  Layers,
  MessageSquareText,
  Package,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import { apiRequest } from '../lib/api';
import { calculatePublicProfitEstimate, formatDzd } from '../lib/commerce';
import type { AppRoute, Language, Plan } from '../types';

interface LandingPageProps {
  t: Translations;
  language: Language;
  onNavigate: (route: AppRoute, hash?: string) => void;
  onStartDemo: () => void;
}

const DEFAULT_PLANS: Plan[] = [
  { id: 'free', name: 'Free', monthlyPriceDzd: 0, maxProducts: 20, maxOrdersPerMonth: 40, maxAiDraftsPerMonth: 15, maxTeamMembers: 1, active: true },
  { id: 'starter', name: 'Starter', monthlyPriceDzd: 1000, maxProducts: 100, maxOrdersPerMonth: 200, maxAiDraftsPerMonth: 80, maxTeamMembers: 1, active: true },
  { id: 'pro', name: 'Pro', monthlyPriceDzd: 2000, maxProducts: 500, maxOrdersPerMonth: 1000, maxAiDraftsPerMonth: 350, maxTeamMembers: 2, active: true },
  { id: 'business', name: 'Business', monthlyPriceDzd: 3500, maxProducts: null, maxOrdersPerMonth: null, maxAiDraftsPerMonth: 1200, maxTeamMembers: 6, active: true },
];

export function LandingPage({ t, language, onNavigate, onStartDemo }: LandingPageProps) {
  const [plans, setPlans] = useState<Plan[]>(DEFAULT_PLANS);

  // Public Profit Calculator state (null represents unknown/blank cost)
  const [deliveredOrders, setDeliveredOrders] = useState('45');
  const [returnedOrders, setReturnedOrders] = useState('5');
  const [averageBasket, setAverageBasket] = useState('4800');
  const [unitCost, setUnitCost] = useState('2550');
  const [adsCost, setAdsCost] = useState('18000');
  const [packaging, setPackaging] = useState('120');
  const [sellerShipping, setSellerShipping] = useState('450');
  const [otherExpenses, setOtherExpenses] = useState('3000');

  useEffect(() => {
    apiRequest<{ plans: Plan[] }>('/api/public/plans')
      .then((res) => {
        if (Array.isArray(res.plans) && res.plans.length > 0) setPlans(res.plans);
      })
      .catch(() => {
        // Keep default indicative config if API momentarily unreachable.
      });
  }, []);

  const parseNumOrNull = (val: string): number | null => {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const calc = useMemo(
    () =>
      calculatePublicProfitEstimate({
        deliveredOrders: parseNumOrNull(deliveredOrders) ?? 0,
        returnedOrders: parseNumOrNull(returnedOrders) ?? 0,
        averageBasketDzd: parseNumOrNull(averageBasket) ?? 0,
        unitPurchaseCostDzd: parseNumOrNull(unitCost),
        adsCostDzd: parseNumOrNull(adsCost),
        packagingPerOrderDzd: parseNumOrNull(packaging),
        sellerShippingPerOrderDzd: parseNumOrNull(sellerShipping),
        otherExpensesDzd: parseNumOrNull(otherExpenses) ?? 0,
      }),
    [deliveredOrders, returnedOrders, averageBasket, unitCost, adsCost, packaging, sellerShipping, otherExpenses]
  );

  const isRtl = language === 'ar';

  return (
    <main className="overflow-x-hidden">
      {/* A. Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          <div className="lg:col-span-6 space-y-6 animate-fade-up">
            <p className="text-xs font-semibold tracking-wide text-[#0E5B4B] dark:text-[#2DA387]">
              {t.hero.kicker}
            </p>
            <h1
              className="font-display font-extrabold text-[#0F1A24] dark:text-[#EFF3F5] leading-[1.1] tracking-tight"
              style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.65rem)', textWrap: 'balance' }}
            >
              {t.hero.title}
            </h1>
            <p className="text-base sm:text-lg text-[#51606B] dark:text-[#93A4B2] leading-relaxed max-w-xl">
              {t.hero.subtitle}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'auth', mode: 'register' })}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold bg-[#0E5B4B] hover:bg-[#0A4639] dark:bg-[#2DA387] dark:hover:bg-[#38B899] text-white dark:text-[#0B1218] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{t.hero.primaryCta}</span>
                <ArrowRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
              </button>
              <button
                type="button"
                onClick={onStartDemo}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold bg-white dark:bg-[#121C24] border border-[#E2DFD5] dark:border-[#22323F] text-[#0F1A24] dark:text-[#EFF3F5] hover:border-[#0E5B4B] dark:hover:border-[#2DA387] transition-colors cursor-pointer whitespace-nowrap"
              >
                {t.hero.secondaryCta}
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'store' })}
                className="px-3 py-3 text-sm font-semibold text-[#51606B] dark:text-[#93A4B2] hover:text-[#0E5B4B] dark:hover:text-[#2DA387] underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
              >
                {t.hero.tertiaryCta}
              </button>
            </div>
          </div>

          {/* Right-side Realistic Product Showcase Composition */}
          <div className="lg:col-span-6 animate-fade-up">
            <div className="rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] shadow-[0_20px_50px_-24px_rgba(15,26,36,0.18)] overflow-hidden">
              {/* Showcase Window Bar */}
              <div className="px-5 py-3.5 border-b border-[#E2DFD5] dark:border-[#22323F] bg-[#F7F6F1]/80 dark:bg-[#0E171E] flex items-center justify-between text-xs text-[#51606B] dark:text-[#93A4B2]">
                <span className="font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">{t.hero.previewLabel}</span>
                <span>{t.hero.previewDemoNote}</span>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {/* 1. Incoming Darija customer message */}
                <div className="rounded-xl bg-[#F7F6F1] dark:bg-[#182530] p-4">
                  <p className="text-xs font-medium text-[#51606B] dark:text-[#93A4B2] mb-1.5">
                    {t.hero.previewMessageHeader}
                  </p>
                  <p className="text-sm text-[#0F1A24] dark:text-[#EFF3F5] leading-relaxed">
                    “{t.hero.previewMessageText}”
                  </p>
                </div>

                {/* 2. Extracted structured draft grid */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0E5B4B] dark:text-[#2DA387]">
                      {t.hero.previewExtractedTitle}
                    </span>
                    <span className="text-[#51606B] dark:text-[#93A4B2]">{t.hero.previewVerifyHint}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-lg border border-[#E2DFD5] dark:border-[#22323F] px-3 py-2">
                      <span className="block text-[#51606B] dark:text-[#93A4B2]">{t.dash.products.name}</span>
                      <span className="font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">Atlas Overshirt</span>
                    </div>
                    <div className="rounded-lg border border-[#E2DFD5] dark:border-[#22323F] px-3 py-2">
                      <span className="block text-[#51606B] dark:text-[#93A4B2]">{t.store.size} / {t.store.color}</span>
                      <span className="font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">L · Green</span>
                    </div>
                    <div className="rounded-lg border border-[#E2DFD5] dark:border-[#22323F] px-3 py-2">
                      <span className="block text-[#51606B] dark:text-[#93A4B2]">{t.store.phone}</span>
                      <span dir="ltr" className="font-mono-num font-semibold text-[#0F1A24] dark:text-[#EFF3F5] inline-block">0552481904</span>
                    </div>
                    <div className="rounded-lg border border-[#E2DFD5] dark:border-[#22323F] px-3 py-2">
                      <span className="block text-[#51606B] dark:text-[#93A4B2]">{t.store.wilaya}</span>
                      <span className="font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">Alger · Hydra</span>
                    </div>
                    <div className="col-span-2 rounded-lg border border-amber-300 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 flex items-center gap-2 text-amber-800 dark:text-amber-300 font-medium">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.hero.previewMissingFlag}</span>
                    </div>
                  </div>
                </div>

                {/* 3. Profit snapshot row */}
                <div className="pt-4 border-t border-[#E2DFD5] dark:border-[#22323F] grid grid-cols-3 gap-3">
                  <div>
                    <p className="text-xs text-[#51606B] dark:text-[#93A4B2]">{t.hero.previewCollected}</p>
                    <p className="mt-1 font-display font-bold text-base sm:text-lg text-[#0F1A24] dark:text-[#EFF3F5] tabular-nums">
                      {formatDzd(36500, language)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#51606B] dark:text-[#93A4B2]">{t.hero.previewOrdersPending}</p>
                    <p className="mt-1 font-display font-bold text-base sm:text-lg text-[#0F1A24] dark:text-[#EFF3F5] tabular-nums">
                      {formatDzd(14300, language)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#0E5B4B] dark:text-[#2DA387] font-medium">
                      {t.hero.previewNetProfit}
                    </p>
                    <p className="mt-1 font-display font-extrabold text-base sm:text-lg text-[#0E5B4B] dark:text-[#2DA387] tabular-nums">
                      {formatDzd(11450, language)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* B. Trust & Value Section */}
      <section className="border-y border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#0F1820]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387] mb-2">{t.trust.eyebrow}</p>
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
              {t.trust.title}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#51606B] dark:text-[#93A4B2] leading-relaxed">
              {t.trust.subtitle}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {t.trust.cards.map((card, i) => {
              const Icon = [Layers, Package, BarChart3, ShieldCheck][i] || Layers;
              return (
                <div
                  key={card.title}
                  className="p-6 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-[#F7F6F1]/60 dark:bg-[#121C24] hover:border-[#0E5B4B]/40 dark:hover:border-[#2DA387]/40 transition-colors"
                >
                  <Icon className="w-5 h-5 text-[#0E5B4B] dark:text-[#2DA387] mb-4" />
                  <h3 className="font-display font-bold text-base text-[#0F1A24] dark:text-[#EFF3F5]">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm text-[#51606B] dark:text-[#93A4B2] leading-relaxed">
                    {card.body}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* C. Asymmetric Bento Features Section */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387] mb-2">{t.features.eyebrow}</p>
          <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
            {t.features.title}
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#51606B] dark:text-[#93A4B2]">
            {t.features.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Wide feature 1 */}
          <div className="lg:col-span-2 p-7 rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-4 mb-4">
                <MessageSquareText className="w-6 h-6 text-[#0E5B4B] dark:text-[#2DA387]" />
                <span className="text-xs font-medium text-[#0E5B4B] dark:text-[#2DA387]">
                  {t.features.aiBadge}
                </span>
              </div>
              <h3 className="font-display font-bold text-xl text-[#0F1A24] dark:text-[#EFF3F5]">
                {t.features.aiTitle}
              </h3>
              <p className="mt-2.5 text-sm sm:text-base text-[#51606B] dark:text-[#93A4B2] leading-relaxed max-w-2xl">
                {t.features.aiDesc}
              </p>
            </div>
            <div className="mt-6 pt-5 border-t border-[#E2DFD5] dark:border-[#22323F] flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#51606B] dark:text-[#93A4B2]">
              <span>Darija · العربية · Français</span>
              <span>·</span>
              <span>JSON Schema validated</span>
              <span>·</span>
              <span>Prompt-injection guarded</span>
            </div>
          </div>

          {/* Narrow feature 2 */}
          <div className="p-7 rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-[#0E5B4B] text-white flex flex-col justify-between">
            <div>
              <BarChart3 className="w-6 h-6 text-[#F2A832] mb-4" />
              <h3 className="font-display font-bold text-xl">{t.features.profitTitle}</h3>
              <p className="mt-2.5 text-sm text-white/80 leading-relaxed">{t.features.profitDesc}</p>
            </div>
            <p className="mt-6 pt-5 border-t border-white/15 text-xs text-white/75 font-mono-num">
              DZD · Integer precision
            </p>
          </div>

          {/* Narrow feature 3 */}
          <div className="p-7 rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24]">
            <Package className="w-6 h-6 text-[#0E5B4B] dark:text-[#2DA387] mb-4" />
            <h3 className="font-display font-bold text-xl text-[#0F1A24] dark:text-[#EFF3F5]">
              {t.features.stockTitle}
            </h3>
            <p className="mt-2.5 text-sm text-[#51606B] dark:text-[#93A4B2] leading-relaxed">
              {t.features.stockDesc}
            </p>
          </div>

          {/* Wide feature 4 */}
          <div className="lg:col-span-2 p-7 rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] flex flex-col justify-between">
            <div>
              <Truck className="w-6 h-6 text-[#0E5B4B] dark:text-[#2DA387] mb-4" />
              <h3 className="font-display font-bold text-xl text-[#0F1A24] dark:text-[#EFF3F5]">
                {t.features.deliveryTitle}
              </h3>
              <p className="mt-2.5 text-sm sm:text-base text-[#51606B] dark:text-[#93A4B2] leading-relaxed max-w-2xl">
                {t.features.deliveryDesc}
              </p>
            </div>
            <div className="mt-6 pt-5 border-t border-[#E2DFD5] dark:border-[#22323F] flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#51606B] dark:text-[#93A4B2]">
              <span>Yalidine Express</span>
              <span>·</span>
              <span>ZR Express</span>
              <span>·</span>
              <span>Maystro Delivery</span>
              <span>·</span>
              <span>Noest Express</span>
            </div>
          </div>
        </div>
      </section>

      {/* D. How It Works */}
      <section id="how-it-works" className="border-y border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#0F1820]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387] mb-2">{t.howItWorks.eyebrow}</p>
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
              {t.howItWorks.title}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {t.howItWorks.steps.map((step) => (
              <div key={step.num} className="space-y-3">
                <span className="font-mono-num text-sm font-semibold text-[#F2A832]">
                  {step.num}
                </span>
                <h3 className="font-display font-bold text-lg text-[#0F1A24] dark:text-[#EFF3F5]">
                  {step.title}
                </h3>
                <p className="text-sm text-[#51606B] dark:text-[#93A4B2] leading-relaxed">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* E. Public Real Profit Calculator (PDF Section 6.6) */}
      <section id="calculator" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387] mb-2">{t.calculator.eyebrow}</p>
          <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
            {t.calculator.title}
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-[#51606B] dark:text-[#93A4B2]">
            {t.calculator.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 p-6 sm:p-8 rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { id: 'c-del', label: t.calculator.deliveredOrders, value: deliveredOrders, set: setDeliveredOrders },
                { id: 'c-ret', label: t.calculator.returnedOrders, value: returnedOrders, set: setReturnedOrders },
                { id: 'c-avg', label: t.calculator.averageBasket, value: averageBasket, set: setAverageBasket },
                { id: 'c-cost', label: t.calculator.unitCost, value: unitCost, set: setUnitCost },
                { id: 'c-ads', label: t.calculator.adsCost, value: adsCost, set: setAdsCost },
                { id: 'c-pack', label: t.calculator.packaging, value: packaging, set: setPackaging },
                { id: 'c-ship', label: t.calculator.sellerShipping, value: sellerShipping, set: setSellerShipping },
                { id: 'c-oth', label: t.calculator.otherExpenses, value: otherExpenses, set: setOtherExpenses },
              ].map((field) => (
                <div key={field.id}>
                  <label htmlFor={field.id} className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1.5">
                    {field.label}
                  </label>
                  <input
                    id={field.id}
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={field.value}
                    onChange={(e) => field.set(e.target.value)}
                    placeholder="—"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-[#F7F6F1]/50 dark:bg-[#0B1218] text-[#0F1A24] dark:text-[#EFF3F5] text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#0E5B4B]/40 focus:border-[#0E5B4B]"
                  />
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-[#51606B] dark:text-[#93A4B2]">
              {t.calculator.leaveBlankHint}
            </p>
          </div>

          <div className="lg:col-span-5 p-6 sm:p-8 rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-[#0F1A24] text-white space-y-5">
            <div>
              <p className="text-xs text-white/65">{t.calculator.netProfit}</p>
              <p
                className={`mt-1 font-display font-extrabold text-3xl sm:text-4xl tabular-nums ${
                  (calc.estimatedNetProfitDzd ?? 0) >= 0 ? 'text-[#4CD3B3]' : 'text-red-400'
                }`}
              >
                {formatDzd(calc.estimatedNetProfitDzd ?? 0, language)}
              </p>
              {calc.marginPercent !== null && (
                <p className="mt-1 text-xs text-white/70 tabular-nums">
                  {t.calculator.margin}: {calc.marginPercent}%
                </p>
              )}
            </div>

            {calc.incompleteData && (
              <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">{t.calculator.incompleteWarning}</p>
                  <p className="mt-1 opacity-85">
                    {t.calculator.missingPrefix} {calc.missingFields.join(', ')}
                  </p>
                </div>
              </div>
            )}

            <dl className="space-y-2.5 text-sm border-t border-white/10 pt-4">
              <div className="flex justify-between">
                <dt className="text-white/70">{t.calculator.deliveredRevenue}</dt>
                <dd className="font-mono-num font-semibold">{formatDzd(calc.effectiveDeliveredRevenueDzd, language)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-white/70">{t.calculator.returnedValue}</dt>
                <dd className="font-mono-num text-white/60">{formatDzd(calc.returnedValueDzd, language)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-white/70">{t.calculator.knownCosts}</dt>
                <dd className="font-mono-num text-amber-300">− {formatDzd(calc.knownCostsDzd, language)}</dd>
              </div>
            </dl>

            <p className="text-xs text-white/55 leading-relaxed">{t.calculator.formulaNote}</p>

            <button
              type="button"
              onClick={() => onNavigate({ view: 'auth', mode: 'register' })}
              className="w-full py-2.5 rounded-lg text-sm font-semibold bg-[#2DA387] hover:bg-[#38B899] text-[#0B1218] transition-colors cursor-pointer"
            >
              {t.calculator.ctaCreate}
            </button>
          </div>
        </div>
      </section>

      {/* F. Configurable Indicative Pricing */}
      <section id="pricing" className="border-y border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#0F1820]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387] mb-2">{t.pricing.eyebrow}</p>
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
              {t.pricing.title}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#51606B] dark:text-[#93A4B2]">
              {t.pricing.subtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {plans.map((plan) => {
              const isPro = plan.id === 'pro';
              return (
                <div
                  key={plan.id}
                  className={`p-6 rounded-2xl border flex flex-col justify-between ${
                    isPro
                      ? 'border-[#0E5B4B] dark:border-[#2DA387] bg-[#F7F6F1] dark:bg-[#122026]'
                      : 'border-[#E2DFD5] dark:border-[#22323F] bg-[#F7F6F1]/40 dark:bg-[#121C24]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="font-display font-bold text-lg text-[#0F1A24] dark:text-[#EFF3F5]">
                        {plan.name}
                      </h3>
                      {isPro && (
                        <span className="text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387]">
                          {t.pricing.popular}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#51606B] dark:text-[#93A4B2] min-h-[34px]">
                      {t.pricing.descriptions[plan.id]}
                    </p>
                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="font-display font-extrabold text-2xl text-[#0F1A24] dark:text-[#EFF3F5] tabular-nums">
                        {formatDzd(plan.monthlyPriceDzd, language)}
                      </span>
                      <span className="text-xs text-[#51606B] dark:text-[#93A4B2]">{t.pricing.perMonth}</span>
                    </div>

                    <ul className="mt-6 space-y-2.5 text-sm text-[#0F1A24] dark:text-[#EFF3F5]">
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-[#0E5B4B] dark:text-[#2DA387] shrink-0" />
                        <span className="tabular-nums">
                          {plan.maxProducts ?? t.pricing.features.unlimited} {t.pricing.features.products}
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-[#0E5B4B] dark:text-[#2DA387] shrink-0" />
                        <span className="tabular-nums">
                          {plan.maxOrdersPerMonth ?? t.pricing.features.unlimited} {t.pricing.features.orders}
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-[#0E5B4B] dark:text-[#2DA387] shrink-0" />
                        <span className="tabular-nums">
                          {plan.maxAiDraftsPerMonth ?? t.pricing.features.unlimited} {t.pricing.features.ai}
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-[#0E5B4B] dark:text-[#2DA387] shrink-0" />
                        <span className="tabular-nums">
                          {plan.maxTeamMembers}{' '}
                          {language === 'en' && plan.maxTeamMembers === 1
                            ? 'Team seat'
                            : t.pricing.features.team}
                        </span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'auth', mode: 'register' })}
                    className={`mt-6 w-full py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isPro
                        ? 'bg-[#0E5B4B] hover:bg-[#0A4639] dark:bg-[#2DA387] dark:hover:bg-[#38B899] text-white dark:text-[#0B1218]'
                        : 'border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#0B1218] text-[#0F1A24] dark:text-[#EFF3F5] hover:border-[#0E5B4B]'
                    }`}
                  >
                    {t.pricing.cta}
                  </button>
                </div>
              );
            })}
          </div>
          <p className="mt-6 text-xs text-[#51606B] dark:text-[#93A4B2]">{t.pricing.disclaimer}</p>
        </div>
      </section>

      {/* G. About & Final CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 space-y-16">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387] mb-2">{t.about.eyebrow}</p>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
            {t.about.title}
          </h2>
          <p className="mt-4 text-base text-[#51606B] dark:text-[#93A4B2] leading-relaxed">
            {t.about.body}
          </p>
        </div>

        <div className="rounded-2xl bg-[#0E5B4B] px-6 py-12 sm:px-12 sm:py-16 text-white flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="max-w-xl">
            <h2 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight">
              {t.cta.title}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-white/80 leading-relaxed">
              {t.cta.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'auth', mode: 'register' })}
              className="px-6 py-3 rounded-xl text-sm font-semibold bg-[#F2A832] hover:bg-[#e59b25] text-[#0F1A24] transition-colors cursor-pointer whitespace-nowrap"
            >
              {t.cta.primary}
            </button>
            <button
              type="button"
              onClick={onStartDemo}
              className="px-6 py-3 rounded-xl text-sm font-semibold border border-white/30 hover:bg-white/10 text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {t.cta.secondary}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
