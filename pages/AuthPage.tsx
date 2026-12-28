import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { LanguageMenu } from '../components/LanguageMenu';
import { TojjarLogo } from '../components/TojjarLogo';
import type { Translations } from '../i18n/translations';
import { ApiError, apiRequest, setAuthToken } from '../lib/api';
import type { AppRoute, Language, UserSession } from '../types';

interface AuthPageProps {
  mode: 'login' | 'register' | 'forgot' | 'reset' | 'verify';
  t: Translations;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onNavigate: (route: AppRoute) => void;
  onAuthenticated: (user: UserSession) => void;
  onStartDemo: () => Promise<void>;
}

export function AuthPage({
  mode,
  t,
  language,
  onLanguageChange,
  onNavigate,
  onAuthenticated,
  onStartDemo,
}: AuthPageProps) {
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (mode === 'register') {
      if (password.length < 8) return setError(t.auth.passwordMin);
      if (password !== confirmPassword) return setError(t.auth.passwordMismatch);
    }
    if (mode === 'reset' && password.length < 8) {
      return setError(t.auth.passwordMin);
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: UserSession }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: UserSession }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ fullName, businessName, email, password, preferredLanguage: language }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else if (mode === 'forgot') {
        const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setSuccess(res.message);
      } else if (mode === 'reset') {
        await apiRequest('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken, password }),
        });
        setSuccess('Password updated. You can now sign in.');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F7F6F1] dark:bg-[#0B1218]">
      {/* Brand Pitch Split Panel */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between p-12 bg-[#0E5B4B] text-white">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'landing' })}
          className="self-start cursor-pointer"
          aria-label="TOJJAR Home"
        >
          <TojjarLogo variant="inverted" showArabic />
        </button>

        <div className="space-y-6 max-w-md">
          <h2 className="font-display font-extrabold text-3xl leading-tight tracking-tight">
            {t.auth.brandPitchTitle}
          </h2>
          <p className="text-sm text-white/80 leading-relaxed">{t.auth.brandPitchBody}</p>
          <div className="rounded-xl border border-white/15 bg-white/10 p-5 space-y-2 text-xs text-white/90">
            <div className="flex items-center gap-2 font-semibold text-[#F2A832]">
              <ShieldCheck className="w-4 h-4" />
              <span>Multi-tenant isolation</span>
            </div>
            <p className="leading-relaxed text-white/75">
              Every workspace stores orders, products, customers, and expenses strictly scoped to its merchant owner.
            </p>
          </div>
        </div>

        <p className="text-xs text-white/60">{t.brand.tagline}</p>
      </aside>

      {/* Form Panel */}
      <div className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'landing' })}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#51606B] dark:text-[#93A4B2] hover:text-[#0F1A24] dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className={`w-4 h-4 ${language === 'ar' ? 'rotate-180' : ''}`} />
            <span>{t.auth.backHome}</span>
          </button>
          <LanguageMenu language={language} onChange={onLanguageChange} ariaLabel={t.nav.language} />
        </div>

        <div className="w-full max-w-md mx-auto py-10">
          <div className="lg:hidden mb-6">
            <TojjarLogo />
          </div>

          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
            {mode === 'login' && t.auth.loginTitle}
            {mode === 'register' && t.auth.registerTitle}
            {mode === 'forgot' && t.auth.forgotTitle}
            {mode === 'reset' && t.auth.resetTitle}
            {mode === 'verify' && t.auth.verifyTitle}
          </h1>
          <p className="mt-2 text-sm text-[#51606B] dark:text-[#93A4B2]">
            {mode === 'login' && t.auth.loginSubtitle}
            {mode === 'register' && t.auth.registerSubtitle}
            {mode === 'forgot' && t.auth.forgotSubtitle}
            {mode === 'reset' && t.auth.resetSubtitle}
            {mode === 'verify' && t.auth.verifySubtitle}
          </p>

          {error && (
            <div className="mt-5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {success && (
            <div className="mt-5 rounded-lg border border-[#0E5B4B]/30 bg-[#E5F0EC] dark:bg-[#102A24] px-4 py-3 text-sm text-[#0E5B4B] dark:text-[#2DA387] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          {mode === 'verify' ? (
            <div className="mt-6 space-y-4">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'dashboard', section: 'overview' })}
                className="w-full py-2.5 rounded-lg bg-[#0E5B4B] text-white text-sm font-semibold cursor-pointer"
              >
                {t.nav.dashboard}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1.5">
                      {t.auth.fullName}
                    </label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm text-[#0F1A24] dark:text-[#EFF3F5] focus:outline-none focus:ring-2 focus:ring-[#0E5B4B]/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1.5">
                      {t.auth.businessName}
                    </label>
                    <input
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm text-[#0F1A24] dark:text-[#EFF3F5] focus:outline-none focus:ring-2 focus:ring-[#0E5B4B]/40"
                    />
                  </div>
                </>
              )}

              {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1.5">
                    {t.auth.email}
                  </label>
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm text-[#0F1A24] dark:text-[#EFF3F5] focus:outline-none focus:ring-2 focus:ring-[#0E5B4B]/40"
                  />
                </div>
              )}

              {mode === 'reset' && (
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1.5">
                    {t.auth.resetToken}
                  </label>
                  <input
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm font-mono-num"
                  />
                </div>
              )}

              {(mode === 'login' || mode === 'register' || mode === 'reset') && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-[#51606B] dark:text-[#93A4B2]">
                      {mode === 'reset' ? t.auth.newPassword : t.auth.password}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: 'auth', mode: 'forgot' })}
                        className="text-xs font-medium text-[#0E5B4B] dark:text-[#2DA387] hover:underline cursor-pointer"
                      >
                        {t.auth.forgotLink}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      required
                      type={showPw ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 pe-10 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm text-[#0F1A24] dark:text-[#EFF3F5] focus:outline-none focus:ring-2 focus:ring-[#0E5B4B]/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? t.auth.hidePassword : t.auth.showPassword}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-[#51606B] hover:text-[#0F1A24] cursor-pointer"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1.5">
                    {t.auth.confirmPassword}
                  </label>
                  <input
                    required
                    type={showPw ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm text-[#0F1A24] dark:text-[#EFF3F5] focus:outline-none focus:ring-2 focus:ring-[#0E5B4B]/40"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-[#0E5B4B] hover:bg-[#0A4639] dark:bg-[#2DA387] dark:hover:bg-[#38B899] text-white dark:text-[#0B1218] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {mode === 'login' && t.auth.signInBtn}
                  {mode === 'register' && t.auth.registerBtn}
                  {mode === 'forgot' && t.auth.sendResetBtn}
                  {mode === 'reset' && t.auth.resetBtn}
                </span>
              </button>
            </form>
          )}

          {(mode === 'login' || mode === 'register') && (
            <div className="mt-6 pt-6 border-t border-[#E2DFD5] dark:border-[#22323F] space-y-3">
              <button
                type="button"
                onClick={async () => {
                  setLoading(true);
                  setError('');
                  try {
                    await onStartDemo();
                  } catch {
                    setError('Could not launch demo workspace.');
                  } finally {
                    setLoading(false);
                  }
                }}
                className="w-full py-2.5 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm font-semibold text-[#0F1A24] dark:text-[#EFF3F5] hover:border-[#0E5B4B] dark:hover:border-[#2DA387] transition-colors cursor-pointer"
              >
                {t.auth.demoBtn}
              </button>
              <p className="text-xs text-center text-[#51606B] dark:text-[#93A4B2]">
                {t.auth.demoHint}
              </p>
            </div>
          )}

          <div className="mt-6 text-center text-sm text-[#51606B] dark:text-[#93A4B2]">
            {mode === 'login' && (
              <>
                {t.auth.noAccount}{' '}
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'auth', mode: 'register' })}
                  className="font-semibold text-[#0E5B4B] dark:text-[#2DA387] hover:underline cursor-pointer"
                >
                  {t.auth.registerBtn}
                </button>
              </>
            )}
            {mode === 'register' && (
              <>
                {t.auth.hasAccount}{' '}
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'auth', mode: 'login' })}
                  className="font-semibold text-[#0E5B4B] dark:text-[#2DA387] hover:underline cursor-pointer"
                >
                  {t.auth.signInBtn}
                </button>
              </>
            )}
            {(mode === 'forgot' || mode === 'reset') && (
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'auth', mode: 'login' })}
                  className="font-semibold text-[#0E5B4B] dark:text-[#2DA387] hover:underline cursor-pointer"
                >
                  {t.auth.backToLogin}
                </button>
                {mode === 'forgot' && (
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'auth', mode: 'reset' })}
                    className="font-medium hover:underline cursor-pointer"
                  >
                    {t.auth.haveToken}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="text-center text-xs text-[#51606B] dark:text-[#93A4B2]">
          © {new Date().getFullYear()} TOJJAR
        </div>
      </div>
    </div>
  );
}
