import { useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { AppRoute, Language, ThemeMode, UserSession } from '../types';
import { LanguageMenu } from './LanguageMenu';
import { TojjarLogo } from './TojjarLogo';

interface PublicHeaderProps {
  t: Translations;
  language: Language;
  theme: ThemeMode;
  route: AppRoute;
  user: UserSession | null;
  onLanguageChange: (lang: Language) => void;
  onThemeToggle: () => void;
  onNavigate: (route: AppRoute, hash?: string) => void;
}

export function PublicHeader({
  t,
  language,
  theme,
  route,
  user,
  onLanguageChange,
  onThemeToggle,
  onNavigate,
}: PublicHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ label: string; action: () => void; active?: boolean }> = [
    { label: t.nav.home, action: () => onNavigate({ view: 'landing' }), active: route.view === 'landing' },
    { label: t.nav.features, action: () => onNavigate({ view: 'landing' }, 'features') },
    { label: t.nav.howItWorks, action: () => onNavigate({ view: 'landing' }, 'how-it-works') },
    { label: t.nav.pricing, action: () => onNavigate({ view: 'landing' }, 'pricing') },
    { label: t.nav.storefront, action: () => onNavigate({ view: 'store' }), active: route.view === 'store' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#F7F6F1]/90 dark:bg-[#0B1218]/90 backdrop-blur-md border-b border-[#E2DFD5] dark:border-[#22323F]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => {
            onNavigate({ view: 'landing' });
            setMobileOpen(false);
          }}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E5B4B] rounded-lg"
          aria-label="TOJJAR Home"
        >
          <TojjarLogo compact />
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-7" aria-label="Primary">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.action}
              className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                item.active
                  ? 'text-[#0E5B4B] dark:text-[#2DA387]'
                  : 'text-[#51606B] dark:text-[#93A4B2] hover:text-[#0F1A24] dark:hover:text-[#EFF3F5]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Language + Theme + Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <LanguageMenu language={language} onChange={onLanguageChange} ariaLabel={t.nav.language} />

          <button
            type="button"
            onClick={onThemeToggle}
            aria-label={theme === 'dark' ? t.nav.lightMode : t.nav.darkMode}
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-[#51606B] dark:text-[#93A4B2] hover:text-[#0F1A24] dark:hover:text-[#EFF3F5] transition-colors cursor-pointer shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => onNavigate({ view: 'dashboard', section: 'overview' })}
              className="hidden sm:inline-flex items-center px-4 py-2 rounded-lg text-xs font-semibold bg-[#0E5B4B] hover:bg-[#0A4639] dark:bg-[#2DA387] dark:hover:bg-[#38B899] text-white dark:text-[#0B1218] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.dashboard}
            </button>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'auth', mode: 'login' })}
                className="px-3 py-2 text-xs font-semibold text-[#0F1A24] dark:text-[#EFF3F5] hover:text-[#0E5B4B] dark:hover:text-[#2DA387] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.nav.login}
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'auth', mode: 'register' })}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0E5B4B] hover:bg-[#0A4639] dark:bg-[#2DA387] dark:hover:bg-[#38B899] text-white dark:text-[#0B1218] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.nav.getStarted}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? t.nav.close : t.nav.menu}
            aria-expanded={mobileOpen}
            className="lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-[#0F1A24] dark:text-[#EFF3F5] cursor-pointer"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] px-4 py-4 animate-fade-in">
          <div className="flex flex-col gap-1">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  item.action();
                  setMobileOpen(false);
                }}
                className="w-full text-start px-3 py-2.5 rounded-lg text-sm font-medium text-[#0F1A24] dark:text-[#EFF3F5] hover:bg-[#F7F6F1] dark:hover:bg-[#182530] cursor-pointer"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onNavigate({ view: 'support' });
                setMobileOpen(false);
              }}
              className="w-full text-start px-3 py-2.5 rounded-lg text-sm font-medium text-[#0F1A24] dark:text-[#EFF3F5] hover:bg-[#F7F6F1] dark:hover:bg-[#182530] cursor-pointer"
            >
              {t.nav.support}
            </button>
          </div>
          <div className="mt-4 pt-4 border-t border-[#E2DFD5] dark:border-[#22323F] flex flex-col gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  onNavigate({ view: 'dashboard', section: 'overview' });
                  setMobileOpen(false);
                }}
                className="w-full py-2.5 rounded-lg text-sm font-semibold bg-[#0E5B4B] text-white cursor-pointer"
              >
                {t.nav.dashboard}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate({ view: 'auth', mode: 'login' });
                    setMobileOpen(false);
                  }}
                  className="w-full py-2.5 rounded-lg text-sm font-semibold border border-[#E2DFD5] dark:border-[#22323F] text-[#0F1A24] dark:text-[#EFF3F5] cursor-pointer"
                >
                  {t.nav.login}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate({ view: 'auth', mode: 'register' });
                    setMobileOpen(false);
                  }}
                  className="w-full py-2.5 rounded-lg text-sm font-semibold bg-[#0E5B4B] text-white cursor-pointer"
                >
                  {t.nav.getStarted}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
