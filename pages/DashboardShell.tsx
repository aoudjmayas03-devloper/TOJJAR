import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Package,
  Receipt,
  Settings,
  ShoppingBag,
  Store,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { LanguageMenu } from '../components/LanguageMenu';
import { TojjarLogo } from '../components/TojjarLogo';
import type { Translations } from '../i18n/translations';
import { apiRequest } from '../lib/api';
import type {
  AppRoute,
  AuditLog,
  DashboardSummary,
  Expense,
  Language,
  Order,
  Product,
  ThemeMode,
  UserSession,
} from '../types';
import { AiAssistantView } from './dashboard/AiAssistantView';
import { DashboardOverview } from './dashboard/DashboardOverview';
import {
  ActivityView,
  AnalyticsView,
  CustomersView,
  ExpensesView,
  SettingsView,
  StorefrontManageView,
  type CustomerRow,
} from './dashboard/FinanceAndMetaViews';
import { OrdersView } from './dashboard/OrdersView';
import { ProductsView } from './dashboard/ProductsView';

type DashSection = Extract<AppRoute, { view: 'dashboard' }>['section'];

interface DashboardShellProps {
  section: DashSection;
  t: Translations;
  language: Language;
  theme: ThemeMode;
  user: UserSession;
  onLanguageChange: (lang: Language) => void;
  onThemeToggle: () => void;
  onNavigate: (route: AppRoute) => void;
  onUserUpdate: (u: UserSession) => void;
  onLogout: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function DashboardShell({
  section,
  t,
  language,
  theme,
  user,
  onLanguageChange,
  onThemeToggle,
  onNavigate,
  onUserUpdate,
  onLogout,
  onToast,
}: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [periodDays, setPeriodDays] = useState(30);
  const [loading, setLoading] = useState(true);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);

  const loadAll = useCallback(async (days = periodDays) => {
    setLoading(true);
    try {
      const [sumRes, prodRes, ordRes, expRes, custRes, actRes] = await Promise.all([
        apiRequest<DashboardSummary>(`/api/dashboard/summary?days=${days}`),
        apiRequest<{ products: Product[] }>('/api/products'),
        apiRequest<{ orders: Order[] }>('/api/orders'),
        apiRequest<{ expenses: Expense[] }>('/api/expenses'),
        apiRequest<{ customers: CustomerRow[] }>('/api/customers'),
        apiRequest<{ logs: AuditLog[] }>('/api/activity'),
      ]);
      setSummary(sumRes);
      setProducts(prodRes.products || []);
      setOrders(ordRes.orders || []);
      setExpenses(expRes.expenses || []);
      setCustomers(custRes.customers || []);
      setLogs(actRes.logs || []);
    } catch {
      onToast('error', 'Could not refresh workspace data.');
    } finally {
      setLoading(false);
    }
  }, [periodDays]);

  useEffect(() => {
    loadAll(periodDays);
  }, [periodDays, loadAll]);

  const navGroups: Array<{ id: DashSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: t.dash.nav.overview, icon: LayoutDashboard },
    { id: 'ai', label: t.dash.nav.ai, icon: MessageSquareText },
    { id: 'orders', label: t.dash.nav.orders, icon: ShoppingBag },
    { id: 'products', label: t.dash.nav.products, icon: Package },
    { id: 'customers', label: t.dash.nav.customers, icon: Users },
    { id: 'expenses', label: t.dash.nav.expenses, icon: Receipt },
    { id: 'storefront', label: t.dash.nav.storefront, icon: Store },
    { id: 'analytics', label: t.dash.nav.analytics, icon: BarChart3 },
    { id: 'activity', label: t.dash.nav.activity, icon: Activity },
    { id: 'settings', label: t.dash.nav.settings, icon: Settings },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 border-b border-[#E2DFD5] dark:border-[#22323F] flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'landing' })}
          className="cursor-pointer"
          aria-label="TOJJAR Home"
        >
          <TojjarLogo compact />
        </button>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label={t.nav.close}
          className="lg:hidden text-[#51606B] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Dashboard">
        {navGroups.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate({ view: 'dashboard', section: item.id });
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#E5F0EC] dark:bg-[#102A24] text-[#0E5B4B] dark:text-[#2DA387] font-semibold'
                  : 'text-[#51606B] dark:text-[#93A4B2] hover:bg-[#F7F6F1] dark:hover:bg-[#182530] hover:text-[#0F1A24] dark:hover:text-[#EFF3F5]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#E2DFD5] dark:border-[#22323F] space-y-1.5">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'store' })}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] hover:bg-[#F7F6F1] dark:hover:bg-[#182530] cursor-pointer"
        >
          <ExternalLink className="w-4 h-4 shrink-0" />
          <span>{t.dash.nav.viewStore}</span>
        </button>
        <div className="px-3 py-2">
          <p className="text-xs font-bold text-[#0F1A24] dark:text-[#EFF3F5] truncate">{user.fullName}</p>
          <p className="text-[11px] text-[#51606B] dark:text-[#93A4B2] truncate">{user.merchant.businessName}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>{t.dash.nav.signOut}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F6F1] dark:bg-[#0B1218]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-e border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 lg:hidden flex animate-fade-in"
          onClick={() => setSidebarOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] h-full bg-white dark:bg-[#121C24] border-e border-[#E2DFD5] dark:border-[#22323F]"
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 border-b border-[#E2DFD5] dark:border-[#22323F] bg-[#F7F6F1]/90 dark:bg-[#0B1218]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label={t.nav.menu}
              className="lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="truncate text-sm">
              <span className="text-[#51606B] dark:text-[#93A4B2] hidden sm:inline">{user.merchant.businessName} / </span>
              <span className="font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">
                {t.dash.nav[section]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <LanguageMenu language={language} onChange={onLanguageChange} ariaLabel={t.nav.language} />
            <button
              type="button"
              onClick={onThemeToggle}
              aria-label={theme === 'dark' ? t.nav.lightMode : t.nav.darkMode}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-[#51606B] dark:text-[#93A4B2] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {user.merchant.isDemo && (
          <div className="px-4 sm:px-6 lg:px-8 py-2.5 border-b border-amber-300/60 dark:border-amber-700/40 bg-amber-50/80 dark:bg-amber-950/30 text-xs font-medium text-amber-900 dark:text-amber-200">
            {t.dash.demoBanner}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {section === 'overview' && (
            <DashboardOverview
              t={t}
              language={language}
              summary={summary}
              orders={orders}
              periodDays={periodDays}
              loading={loading}
              onPeriodChange={setPeriodDays}
              onNavigate={onNavigate}
            />
          )}
          {section === 'ai' && (
            <AiAssistantView
              t={t}
              language={language}
              products={products}
              onOrderCreated={() => loadAll(periodDays)}
              onNavigate={onNavigate}
              onToast={onToast}
            />
          )}
          {section === 'orders' && (
            <OrdersView
              t={t}
              language={language}
              orders={orders}
              products={products}
              onRefresh={() => loadAll(periodDays)}
              onToast={onToast}
            />
          )}
          {section === 'products' && (
            <ProductsView
              t={t}
              language={language}
              products={products}
              onRefresh={() => loadAll(periodDays)}
              onToast={onToast}
            />
          )}
          {section === 'customers' && (
            <CustomersView t={t} language={language} customers={customers} />
          )}
          {section === 'expenses' && (
            <ExpensesView
              t={t}
              language={language}
              expenses={expenses}
              summary={summary}
              onRefresh={() => loadAll(periodDays)}
              onToast={onToast}
            />
          )}
          {section === 'storefront' && (
            <StorefrontManageView
              t={t}
              user={user}
              onUserUpdate={onUserUpdate}
              onNavigate={onNavigate}
              onToast={onToast}
            />
          )}
          {section === 'analytics' && (
            <AnalyticsView t={t} language={language} summary={summary} />
          )}
          {section === 'activity' && <ActivityView t={t} logs={logs} />}
          {section === 'settings' && (
            <SettingsView
              t={t}
              language={language}
              theme={theme}
              user={user}
              onLanguageChange={onLanguageChange}
              onThemeToggle={onThemeToggle}
              onUserUpdate={onUserUpdate}
              onToast={onToast}
            />
          )}
        </main>
      </div>
    </div>
  );
}
