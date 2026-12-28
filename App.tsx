import { useCallback, useEffect, useState } from 'react';
import { PublicFooter } from './components/PublicFooter';
import { PublicHeader } from './components/PublicHeader';
import { Toast, type ToastMessage } from './components/Toast';
import { LANGUAGE_META, TRANSLATIONS } from './i18n/translations';
import { apiRequest, setAuthToken } from './lib/api';
import { AuthPage } from './pages/AuthPage';
import { DashboardShell } from './pages/DashboardShell';
import { LandingPage } from './pages/LandingPage';
import { StorefrontPage } from './pages/StorefrontPage';
import { LegalPage, SupportPage } from './pages/SupportAndLegalPages';
import type { AppRoute, Language, ThemeMode, UserSession } from './types';

function readStoredPref<T extends string>(key: string, allowed: T[], fallback: T): T {
  try {
    const val = localStorage.getItem(key) as T | null;
    if (val && allowed.includes(val)) return val;
  } catch {
    // Ignore storage restriction errors.
  }
  return fallback;
}

export default function App() {
  const [language, setLanguage] = useState<Language>(() =>
    readStoredPref<Language>('tojjar_lang', ['en', 'fr', 'ar'], 'en')
  );
  const [theme, setTheme] = useState<ThemeMode>(() =>
    readStoredPref<ThemeMode>('tojjar_theme', ['light', 'dark'], 'light')
  );
  const [route, setRoute] = useState<AppRoute>({ view: 'landing' });
  const [user, setUser] = useState<UserSession | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const t = TRANSLATIONS[language];

  // Sync HTML dir/lang for genuine RTL mirroring in Arabic.
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = LANGUAGE_META[language].dir;
    try {
      localStorage.setItem('tojjar_lang', language);
    } catch {
      // Ignore storage error.
    }
  }, [language]);

  // Sync Tailwind v4 `.dark` class on <html>.
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('tojjar_theme', theme);
    } catch {
      // Ignore storage error.
    }
  }, [theme]);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4000);
  }, []);

  const navigate = useCallback((next: AppRoute, hash?: string) => {
    setRoute(next);
    if (hash) {
      window.setTimeout(() => {
        const el = document.getElementById(hash);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const startDemo = useCallback(async () => {
    const res = await apiRequest<{ token: string; user: UserSession }>('/api/auth/demo', {
      method: 'POST',
    });
    setAuthToken(res.token);
    setUser(res.user);
    setRoute({ view: 'dashboard', section: 'overview' });
    window.scrollTo({ top: 0 });
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless.
    }
    setAuthToken(null);
    setUser(null);
    setRoute({ view: 'landing' });
  }, []);

  const handleAuthenticated = useCallback((authedUser: UserSession) => {
    setUser(authedUser);
    setRoute({ view: 'dashboard', section: 'overview' });
    window.scrollTo({ top: 0 });
  }, []);

  // Protect dashboard route in UI if user signed out.
  const effectiveRoute: AppRoute =
    route.view === 'dashboard' && !user ? { view: 'auth', mode: 'login' } : route;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F1] text-[#0F1A24] dark:bg-[#0B1218] dark:text-[#EFF3F5]">
      {effectiveRoute.view === 'auth' && (
        <AuthPage
          mode={effectiveRoute.mode}
          t={t}
          language={language}
          onLanguageChange={setLanguage}
          onNavigate={navigate}
          onAuthenticated={handleAuthenticated}
          onStartDemo={startDemo}
        />
      )}

      {effectiveRoute.view === 'dashboard' && user && (
        <DashboardShell
          section={effectiveRoute.section}
          t={t}
          language={language}
          theme={theme}
          user={user}
          onLanguageChange={setLanguage}
          onThemeToggle={() => setTheme((m) => (m === 'dark' ? 'light' : 'dark'))}
          onNavigate={navigate}
          onUserUpdate={setUser}
          onLogout={handleLogout}
          onToast={showToast}
        />
      )}

      {(effectiveRoute.view === 'landing' ||
        effectiveRoute.view === 'store' ||
        effectiveRoute.view === 'support' ||
        effectiveRoute.view === 'legal') && (
        <>
          <PublicHeader
            t={t}
            language={language}
            theme={theme}
            route={effectiveRoute}
            user={user}
            onLanguageChange={setLanguage}
            onThemeToggle={() => setTheme((m) => (m === 'dark' ? 'light' : 'dark'))}
            onNavigate={navigate}
          />
          <div className="flex-1">
            {effectiveRoute.view === 'landing' && (
              <LandingPage
                t={t}
                language={language}
                onNavigate={navigate}
                onStartDemo={() => {
                  startDemo().catch(() => showToast('error', 'Demo workspace unavailable.'));
                }}
              />
            )}
            {effectiveRoute.view === 'store' && (
              <StorefrontPage t={t} language={language} onToast={showToast} />
            )}
            {effectiveRoute.view === 'support' && (
              <SupportPage t={t} onToast={showToast} />
            )}
            {effectiveRoute.view === 'legal' && (
              <LegalPage
                doc={effectiveRoute.doc}
                language={language}
                t={t}
                onNavigate={navigate}
              />
            )}
          </div>
          <PublicFooter
            t={t}
            language={language}
            onLanguageChange={setLanguage}
            onNavigate={navigate}
          />
        </>
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
