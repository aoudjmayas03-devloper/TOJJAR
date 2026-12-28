import { useMemo, useState } from 'react';
import { Download, ExternalLink, Search, Trash2 } from 'lucide-react';
import type { Translations } from '../../i18n/translations';
import { ApiError, apiRequest } from '../../lib/api';
import { formatDzd } from '../../lib/commerce';
import { ALGERIAN_WILAYAS } from '../../lib/wilayas';
import type {
  AppRoute,
  AuditLog,
  DashboardSummary,
  Expense,
  ExpenseCategory,
  Language,
  ThemeMode,
  UserSession,
} from '../../types';

export interface CustomerRow {
  id: string;
  name: string;
  phone: string;
  wilaya: string;
  commune: string;
  address: string;
  orderCount: number;
  deliveredTotalDzd: number;
  lastOrderAt: string;
}

export function CustomersView({
  t,
  language,
  customers,
}: {
  t: Translations;
  language: Language;
  customers: CustomerRow[];
}) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.wilaya.toLowerCase().includes(q)
    );
  }, [customers, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
          {t.dash.customers.title}
        </h1>
        <p className="mt-1 text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.customers.subtitle}</p>
      </div>
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-[#51606B] absolute start-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.dash.customers.search}
          className="w-full ps-9 pe-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm"
        />
      </div>
      <div className="rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="py-12 text-center text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.customers.empty}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-[#F7F6F1]/70 dark:bg-[#0E171E] text-xs text-[#51606B] dark:text-[#93A4B2]">
              <tr>
                <th className="text-start font-semibold px-5 py-3">{t.store.fullName}</th>
                <th className="text-start font-semibold px-4 py-3">{t.store.phone}</th>
                <th className="text-start font-semibold px-4 py-3">{t.store.wilaya}</th>
                <th className="text-end font-semibold px-4 py-3">{t.dash.customers.ordersCount}</th>
                <th className="text-end font-semibold px-5 py-3">{t.dash.customers.totalDelivered}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2DFD5] dark:divide-[#22323F]">
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td className="px-5 py-3 font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">{c.name}</td>
                  <td className="px-4 py-3 font-mono-num text-xs text-[#51606B] dark:text-[#93A4B2]">{c.phone}</td>
                  <td className="px-4 py-3 text-xs text-[#51606B] dark:text-[#93A4B2]">
                    {c.wilaya}
                    {c.commune ? ` · ${c.commune}` : ''}
                  </td>
                  <td className="px-4 py-3 text-end font-mono-num">{c.orderCount}</td>
                  <td className="px-5 py-3 text-end font-mono-num font-bold text-[#0E5B4B] dark:text-[#2DA387]">
                    {formatDzd(c.deliveredTotalDzd, language)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function ExpensesView({
  t,
  language,
  expenses,
  summary,
  onRefresh,
  onToast,
}: {
  t: Translations;
  language: Language;
  expenses: Expense[];
  summary: DashboardSummary | null;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const [category, setCategory] = useState<ExpenseCategory>('ads');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          category,
          amountDzd: Math.max(1, Math.round(Number(amount) || 0)),
          expenseDate: date,
          note,
        }),
      });
      await onRefresh();
      setAmount('');
      setNote('');
      onToast('success', t.dash.expenses.addBtn);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : 'Failed to log expense.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiRequest(`/api/expenses/${id}`, { method: 'DELETE' });
      await onRefresh();
      onToast('success', 'Expense removed.');
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : 'Failed to remove expense.');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
          {t.dash.expenses.title}
        </h1>
        <p className="mt-1 text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.expenses.subtitle}</p>
      </div>

      {/* Transparent Formula Banner */}
      <div className="p-5 rounded-xl border border-[#0E5B4B]/20 bg-[#E5F0EC]/70 dark:bg-[#102A24] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-[#0E5B4B] dark:text-[#2DA387]">{t.dash.expenses.formulaTitle}</p>
          <p className="mt-1 text-sm text-[#0F1A24] dark:text-[#EFF3F5]">{t.dash.expenses.formulaText}</p>
        </div>
        {summary && (
          <div className="text-end shrink-0">
            <p className="text-xs text-[#51606B] dark:text-[#93A4B2]">{t.dash.overview.estimatedProfit}</p>
            <p className="font-display font-extrabold text-2xl text-[#0E5B4B] dark:text-[#2DA387] tabular-nums">
              {formatDzd(summary.estimatedProfitDzd ?? 0, language)}
            </p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleAdd}
          className="lg:col-span-4 p-5 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] space-y-3.5"
        >
          <h2 className="font-display font-bold text-base text-[#0F1A24] dark:text-[#EFF3F5]">
            {t.dash.expenses.addBtn}
          </h2>
          <div>
            <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.dash.expenses.category}</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm"
            >
              {(Object.keys(t.dash.expenses.categories) as ExpenseCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {t.dash.expenses.categories[cat]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.dash.expenses.amount}</label>
            <input
              required
              type="number"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.dash.expenses.date}</label>
            <input
              required
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.dash.expenses.note}</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-lg bg-[#0E5B4B] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            {t.dash.expenses.addBtn}
          </button>
        </form>

        <div className="lg:col-span-8 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] overflow-x-auto">
          {expenses.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.expenses.empty}</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-[#F7F6F1]/70 dark:bg-[#0E171E] text-xs text-[#51606B] dark:text-[#93A4B2]">
                <tr>
                  <th className="text-start font-semibold px-5 py-3">{t.dash.expenses.date}</th>
                  <th className="text-start font-semibold px-4 py-3">{t.dash.expenses.category}</th>
                  <th className="text-start font-semibold px-4 py-3">{t.dash.expenses.note}</th>
                  <th className="text-end font-semibold px-4 py-3">{t.dash.expenses.amount}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DFD5] dark:divide-[#22323F]">
                {expenses.map((exp) => (
                  <tr key={exp.id}>
                    <td className="px-5 py-3 font-mono-num text-xs text-[#51606B] dark:text-[#93A4B2]">
                      {exp.expenseDate}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">
                      {t.dash.expenses.categories[exp.category]}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#51606B] dark:text-[#93A4B2]">{exp.note || '—'}</td>
                    <td className="px-4 py-3 text-end font-mono-num font-bold text-[#0F1A24] dark:text-[#EFF3F5]">
                      {formatDzd(exp.amountDzd, language)}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <button
                        type="button"
                        aria-label={t.dash.expenses.delete}
                        onClick={() => handleDelete(exp.id)}
                        className="text-[#51606B] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

export function StorefrontManageView({
  t,
  user,
  onUserUpdate,
  onNavigate,
  onToast,
}: {
  t: Translations;
  user: UserSession;
  onUserUpdate: (u: UserSession) => void;
  onNavigate: (route: AppRoute) => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const [enabled, setEnabled] = useState(user.merchant.storefrontEnabled);
  const [tagline, setTagline] = useState(user.merchant.storeTagline);
  const [wilaya, setWilaya] = useState(user.merchant.defaultWilaya);
  const [fee, setFee] = useState(String(user.merchant.defaultDeliveryFeeDzd));
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ user: UserSession }>('/api/settings/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          storefrontEnabled: enabled,
          storeTagline: tagline,
          defaultWilaya: wilaya,
          defaultDeliveryFeeDzd: Math.max(0, Number(fee) || 0),
        }),
      });
      onUserUpdate(res.user);
      onToast('success', t.dash.storefront.saved);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
            {t.dash.storefront.title}
          </h1>
          <p className="mt-1 text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.storefront.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'store' })}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-xs font-semibold cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>{t.dash.storefront.openPreview}</span>
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="p-6 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] space-y-5"
      >
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="mt-1 w-4 h-4 accent-[#0E5B4B]"
          />
          <div>
            <span className="block text-sm font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">
              {t.dash.storefront.enabled}
            </span>
            <span className="text-xs text-[#51606B] dark:text-[#93A4B2]">{t.dash.storefront.enabledDesc}</span>
          </div>
        </label>

        <div>
          <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.dash.storefront.tagline}</label>
          <input
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.dash.storefront.wilaya}</label>
            <select
              value={wilaya}
              onChange={(e) => setWilaya(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm"
            >
              {ALGERIAN_WILAYAS.map((w) => (
                <option key={w.code} value={w.name}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.dash.storefront.fee}</label>
            <input
              type="number"
              min="0"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-lg bg-[#0E5B4B] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
        >
          {t.dash.storefront.save}
        </button>
      </form>
    </div>
  );
}

export function AnalyticsView({
  t,
  language,
  summary,
}: {
  t: Translations;
  language: Language;
  summary: DashboardSummary | null;
}) {
  if (!summary || (summary.channelBreakdown.length === 0 && summary.wilayaBreakdown.length === 0)) {
    return (
      <div className="space-y-4">
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5]">
          {t.dash.analytics.title}
        </h1>
        <p className="text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.analytics.empty}</p>
      </div>
    );
  }
  const maxChannel = Math.max(1, ...summary.channelBreakdown.map((c) => c.count));
  const maxWilaya = Math.max(1, ...summary.wilayaBreakdown.map((w) => w.count));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
          {t.dash.analytics.title}
        </h1>
        <p className="mt-1 text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.analytics.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] space-y-4">
          <h2 className="font-display font-bold text-base">{t.dash.analytics.byChannel}</h2>
          {summary.channelBreakdown.map((ch) => (
            <div key={ch.source} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-semibold">{t.sources[ch.source]}</span>
                <span className="font-mono-num text-[#51606B] dark:text-[#93A4B2]">
                  {ch.count} · {formatDzd(ch.revenueDzd, language)}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#F0EEE7] dark:bg-[#182530] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0E5B4B] dark:bg-[#2DA387]"
                  style={{ width: `${Math.round((ch.count / maxChannel) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="p-6 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] space-y-4">
          <h2 className="font-display font-bold text-base">{t.dash.analytics.byWilaya}</h2>
          {summary.wilayaBreakdown.map((w) => (
            <div key={w.wilaya} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-semibold">{w.wilaya}</span>
                <span className="font-mono-num text-[#51606B] dark:text-[#93A4B2]">
                  {w.count} · {formatDzd(w.revenueDzd, language)}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#F0EEE7] dark:bg-[#182530] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#F2A832]"
                  style={{ width: `${Math.round((w.count / maxWilaya) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ActivityView({ t, logs }: { t: Translations; logs: AuditLog[] }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
          {t.dash.activity.title}
        </h1>
        <p className="mt-1 text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.activity.subtitle}</p>
      </div>
      <div className="rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] divide-y divide-[#E2DFD5] dark:divide-[#22323F]">
        {logs.length === 0 ? (
          <p className="py-12 text-center text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.activity.empty}</p>
        ) : (
          logs.map((log) => (
            <div key={log.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-[#0F1A24] dark:text-[#EFF3F5]">{log.summary}</p>
                <p className="text-xs text-[#51606B] dark:text-[#93A4B2]">
                  {log.actorName} · {log.action}
                </p>
              </div>
              <span className="text-xs font-mono-num text-[#51606B] dark:text-[#93A4B2] shrink-0">
                {log.createdAt.slice(0, 16).replace('T', ' ')}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function SettingsView({
  t,
  language,
  theme,
  user,
  onLanguageChange,
  onThemeToggle,
  onUserUpdate,
  onToast,
}: {
  t: Translations;
  language: Language;
  theme: ThemeMode;
  user: UserSession;
  onLanguageChange: (lang: Language) => void;
  onThemeToggle: () => void;
  onUserUpdate: (u: UserSession) => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const [fullName, setFullName] = useState(user.fullName);
  const [businessName, setBusinessName] = useState(user.merchant.businessName);
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ user: UserSession }>('/api/settings/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, businessName, preferredLanguage: language }),
      });
      onUserUpdate(res.user);
      onToast('success', t.dash.settings.saved);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  async function handleExportJson() {
    try {
      const data = await apiRequest<Record<string, unknown>>('/api/settings/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tojjar-export-${user.merchant.storeSlug}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      onToast('error', 'Export failed.');
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
          {t.dash.settings.title}
        </h1>
        <p className="mt-1 text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.settings.subtitle}</p>
      </div>

      <form
        onSubmit={handleSave}
        className="p-6 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] space-y-4"
      >
        <div>
          <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.dash.settings.fullName}</label>
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.dash.settings.businessName}</label>
          <input
            required
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.dash.settings.language}</label>
            <select
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as Language)}
              className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm"
            >
              <option value="en">English (LTR)</option>
              <option value="fr">Français (LTR)</option>
              <option value="ar">العربية (RTL)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.dash.settings.theme}</label>
            <button
              type="button"
              onClick={onThemeToggle}
              className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] text-sm text-start cursor-pointer"
            >
              {theme === 'dark' ? t.nav.darkMode : t.nav.lightMode}
            </button>
          </div>
        </div>
        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-[#0E5B4B] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            {t.dash.settings.save}
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.dash.settings.exportJson}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
