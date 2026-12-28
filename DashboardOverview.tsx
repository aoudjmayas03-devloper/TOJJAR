import { AlertTriangle, MessageSquareText, PackagePlus, Plus, Receipt } from 'lucide-react';
import type { Translations } from '../../i18n/translations';
import { formatDzd } from '../../lib/commerce';
import type { AppRoute, DashboardSummary, Language, Order } from '../../types';

interface DashboardOverviewProps {
  t: Translations;
  language: Language;
  summary: DashboardSummary | null;
  orders: Order[];
  periodDays: number;
  loading: boolean;
  onPeriodChange: (days: number) => void;
  onNavigate: (route: AppRoute) => void;
}

export function DashboardOverview({
  t,
  language,
  summary,
  orders,
  periodDays,
  loading,
  onPeriodChange,
  onNavigate,
}: DashboardOverviewProps) {
  if (loading || !summary) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-28 rounded-xl bg-white/70 dark:bg-[#121C24]/70 border border-[#E2DFD5] dark:border-[#22323F]" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-white/70 dark:bg-[#121C24]/70 border border-[#E2DFD5] dark:border-[#22323F]" />
      </div>
    );
  }

  const maxChartVal = Math.max(
    1000,
    ...summary.dailySeries.flatMap((d) => [d.revenueDzd, d.costsDzd, Math.abs(d.profitDzd)])
  );

  return (
    <div className="space-y-6">
      {/* Header + Period filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
            {t.dash.overview.title}
          </h1>
          <p className="mt-1 text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.overview.subtitle}</p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] self-start">
          {[
            { days: 7, label: t.dash.overview.period7 },
            { days: 30, label: t.dash.overview.period30 },
            { days: 90, label: t.dash.overview.period90 },
          ].map((opt) => (
            <button
              key={opt.days}
              type="button"
              onClick={() => onPeriodChange(opt.days)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                periodDays === opt.days
                  ? 'bg-[#0E5B4B] text-white dark:bg-[#2DA387] dark:text-[#0B1218]'
                  : 'text-[#51606B] dark:text-[#93A4B2] hover:text-[#0F1A24] dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Incomplete cost warning (honest accounting per PDF Section 6.4) */}
      {summary.hasIncompleteCostData && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-semibold">{t.dash.overview.incompleteData}: </span>
            <span className="opacity-90">{t.dash.overview.incompleteDataDesc}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'dashboard', section: 'products' })}
            className="text-xs font-semibold underline shrink-0 cursor-pointer"
          >
            {t.dash.nav.products}
          </button>
        </div>
      )}

      {/* Primary KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24]">
          <p className="text-xs font-medium text-[#51606B] dark:text-[#93A4B2]">{t.dash.overview.deliveredRevenue}</p>
          <p className="mt-2 font-display font-extrabold text-2xl text-[#0F1A24] dark:text-[#EFF3F5] tabular-nums">
            {formatDzd(summary.deliveredRevenueDzd, language)}
          </p>
          <p className="mt-1 text-xs text-[#51606B] dark:text-[#93A4B2] tabular-nums">
            {summary.ordersDelivered} {t.dash.overview.deliveredOrders.toLowerCase()}
          </p>
        </div>

        <div className="p-5 rounded-xl border border-[#0E5B4B]/25 dark:border-[#2DA387]/35 bg-[#E5F0EC]/70 dark:bg-[#102A24]">
          <p className="text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387]">
            {t.dash.overview.estimatedProfit}
          </p>
          <p
            className={`mt-2 font-display font-extrabold text-2xl tabular-nums ${
              (summary.estimatedProfitDzd ?? 0) >= 0
                ? 'text-[#0E5B4B] dark:text-[#2DA387]'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatDzd(summary.estimatedProfitDzd ?? 0, language)}
          </p>
          <p className="mt-1 text-xs text-[#51606B] dark:text-[#93A4B2] tabular-nums">
            {t.dash.overview.knownCosts}: {formatDzd(summary.knownProductCostsDzd + summary.sellerShippingCostsDzd + summary.totalExpensesDzd, language)}
          </p>
        </div>

        <div className="p-5 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24]">
          <p className="text-xs font-medium text-[#51606B] dark:text-[#93A4B2]">{t.dash.overview.pendingOrders}</p>
          <p className="mt-2 font-display font-extrabold text-2xl text-[#0F1A24] dark:text-[#EFF3F5] tabular-nums">
            {summary.ordersPending}
          </p>
          <p className="mt-1 text-xs text-[#51606B] dark:text-[#93A4B2] tabular-nums">
            {t.dash.overview.ordersToday}: {summary.ordersToday}
          </p>
        </div>

        <div className="p-5 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24]">
          <p className="text-xs font-medium text-[#51606B] dark:text-[#93A4B2]">{t.dash.overview.returnedOrders}</p>
          <p className="mt-2 font-display font-extrabold text-2xl text-[#0F1A24] dark:text-[#EFF3F5] tabular-nums">
            {summary.ordersCancelledOrReturned}
          </p>
          <p className="mt-1 text-xs text-[#51606B] dark:text-[#93A4B2] tabular-nums">
            {t.dash.overview.lowStock}: {summary.lowStockProducts}
          </p>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'dashboard', section: 'ai' })}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0E5B4B] hover:bg-[#0A4639] dark:bg-[#2DA387] dark:hover:bg-[#38B899] text-white dark:text-[#0B1218] text-xs font-semibold cursor-pointer"
        >
          <MessageSquareText className="w-3.5 h-3.5" />
          <span>{t.dash.overview.openAi}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'dashboard', section: 'orders' })}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-[#0F1A24] dark:text-[#EFF3F5] text-xs font-semibold hover:border-[#0E5B4B] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t.dash.overview.newOrder}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'dashboard', section: 'products' })}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-[#0F1A24] dark:text-[#EFF3F5] text-xs font-semibold hover:border-[#0E5B4B] cursor-pointer"
        >
          <PackagePlus className="w-3.5 h-3.5" />
          <span>{t.dash.overview.addProduct}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'dashboard', section: 'expenses' })}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-[#0F1A24] dark:text-[#EFF3F5] text-xs font-semibold hover:border-[#0E5B4B] cursor-pointer"
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>{t.dash.overview.logExpense}</span>
        </button>
      </div>

      {/* Chart + Top Products Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 p-6 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <h2 className="font-display font-bold text-base text-[#0F1A24] dark:text-[#EFF3F5]">
              {t.dash.overview.chartTitle}
            </h2>
            <div className="flex items-center gap-4 text-xs text-[#51606B] dark:text-[#93A4B2]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0E5B4B] dark:bg-[#2DA387]" aria-hidden="true" />
                {t.dash.overview.chartLegendRev}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#93A4B2]" aria-hidden="true" />
                {t.dash.overview.chartLegendCost}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F2A832]" aria-hidden="true" />
                {t.dash.overview.chartLegendProfit}
              </span>
            </div>
          </div>

          <div className="relative">
            <div className="flex justify-between text-[10px] font-mono-num text-[#51606B] dark:text-[#93A4B2] mb-1">
              <span>{formatDzd(maxChartVal, language)}</span>
              <span>{formatDzd(Math.round(maxChartVal / 2), language)}</span>
            </div>
            <div className="relative h-52 flex items-end justify-between gap-1.5 sm:gap-2.5 pt-4 border-t border-b border-dashed border-[#E2DFD5] dark:border-[#22323F]">
              {summary.dailySeries.map((pt) => {
                const revH = Math.max(pt.revenueDzd > 0 ? 6 : 2, Math.round((pt.revenueDzd / maxChartVal) * 100));
                const costH = Math.max(pt.costsDzd > 0 ? 6 : 2, Math.round((pt.costsDzd / maxChartVal) * 100));
                const profH = Math.max(pt.profitDzd > 0 ? 6 : 2, Math.round((Math.max(0, pt.profitDzd) / maxChartVal) * 100));
                return (
                  <div key={pt.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group">
                    <div className="w-full flex items-end justify-center gap-0.5 sm:gap-1 h-44">
                      <div
                        style={{ height: `${revH}%` }}
                        title={`${pt.label} · ${t.dash.overview.chartLegendRev}: ${formatDzd(pt.revenueDzd, language)}`}
                        className="flex-1 max-w-[12px] rounded-t bg-[#0E5B4B] dark:bg-[#2DA387] opacity-90 group-hover:opacity-100 transition-opacity"
                      />
                      <div
                        style={{ height: `${costH}%` }}
                        title={`${pt.label} · ${t.dash.overview.chartLegendCost}: ${formatDzd(pt.costsDzd, language)}`}
                        className="flex-1 max-w-[12px] rounded-t bg-[#93A4B2]/75 group-hover:opacity-100 transition-opacity"
                      />
                      <div
                        style={{ height: `${profH}%` }}
                        title={`${pt.label} · ${t.dash.overview.chartLegendProfit}: ${formatDzd(pt.profitDzd, language)}`}
                        className="flex-1 max-w-[12px] rounded-t bg-[#F2A832] opacity-90 group-hover:opacity-100 transition-opacity"
                      />
                    </div>
                    <span className="text-[10px] font-mono-num text-[#51606B] dark:text-[#93A4B2] truncate max-w-full">
                      {pt.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Top Products */}
        <div className="lg:col-span-4 p-6 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] flex flex-col">
          <h2 className="font-display font-bold text-base text-[#0F1A24] dark:text-[#EFF3F5] mb-4">
            {t.dash.overview.topProducts}
          </h2>
          {summary.topProducts.length === 0 ? (
            <p className="text-sm text-[#51606B] dark:text-[#93A4B2] py-8">{t.dash.overview.noOrdersYet}</p>
          ) : (
            <ul className="divide-y divide-[#E2DFD5] dark:divide-[#22323F] flex-1">
              {summary.topProducts.map((item) => (
                <li key={item.productName} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1A24] dark:text-[#EFF3F5] truncate">
                      {item.productName}
                    </p>
                    <p className="text-xs text-[#51606B] dark:text-[#93A4B2] tabular-nums">
                      {item.unitsSold}{' '}
                      {language === 'en' && item.unitsSold === 1 ? 'unit' : t.dash.overview.unitsSold}
                      {item.marginDzd === null ? ` · ${t.dash.overview.marginIncomplete}` : ''}
                    </p>
                  </div>
                  <span className="text-xs font-mono-num font-semibold text-[#0E5B4B] dark:text-[#2DA387] shrink-0">
                    {formatDzd(item.revenueDzd, language)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Recent Orders */}
      <div className="rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2DFD5] dark:border-[#22323F] flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-[#0F1A24] dark:text-[#EFF3F5]">
            {t.dash.overview.recentOrders}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'dashboard', section: 'orders' })}
            className="text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387] hover:underline cursor-pointer"
          >
            {t.dash.nav.orders}
          </button>
        </div>

        {orders.length === 0 ? (
          <p className="px-6 py-10 text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.overview.noOrdersYet}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F7F6F1]/70 dark:bg-[#0E171E] text-xs text-[#51606B] dark:text-[#93A4B2]">
                <tr>
                  <th className="text-start font-semibold px-6 py-3">{t.dash.orders.orderId}</th>
                  <th className="text-start font-semibold px-4 py-3">{t.dash.orders.customer}</th>
                  <th className="text-start font-semibold px-4 py-3">{t.dash.orders.source}</th>
                  <th className="text-start font-semibold px-4 py-3">{t.dash.orders.orderStatus}</th>
                  <th className="text-end font-semibold px-6 py-3">{t.dash.orders.total}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DFD5] dark:divide-[#22323F]">
                {orders.slice(0, 6).map((o) => (
                  <tr key={o.id} className="hover:bg-[#F7F6F1]/50 dark:hover:bg-[#182530]/40">
                    <td className="px-6 py-3 font-mono-num font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">
                      {o.orderNumber}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-[#0F1A24] dark:text-[#EFF3F5]">{o.customerName}</span>
                      <span className="text-xs text-[#51606B] dark:text-[#93A4B2] block">{o.customerWilaya}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#51606B] dark:text-[#93A4B2]">{t.sources[o.source]}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387]">
                      {t.status[o.status]}
                    </td>
                    <td className="px-6 py-3 text-end font-mono-num font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">
                      {formatDzd(o.totalDzd, language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
