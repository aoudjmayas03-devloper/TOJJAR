import type { Translations } from '../i18n/translations';
import type { AppRoute, Language } from '../types';
import { LanguageMenu } from './LanguageMenu';
import { TojjarLogo } from './TojjarLogo';

interface PublicFooterProps {
  t: Translations;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onNavigate: (route: AppRoute, hash?: string) => void;
}

export function PublicFooter({ t, language, onLanguageChange, onNavigate }: PublicFooterProps) {
  return (
    <footer className="border-t border-[#E2DFD5] dark:border-[#22323F] bg-[#F0EEE7]/60 dark:bg-[#080E13]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <TojjarLogo showArabic />
            <p className="mt-4 text-sm text-[#51606B] dark:text-[#93A4B2] max-w-sm leading-relaxed">
              {t.footer.tagline}
            </p>
            <p className="mt-2 text-xs font-medium text-[#0E5B4B] dark:text-[#2DA387]">
              {t.brand.tagline}
            </p>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-sm font-semibold text-[#0F1A24] dark:text-[#EFF3F5] mb-3">
              {t.footer.platform}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#51606B] dark:text-[#93A4B2]">
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'landing' }, 'features')} className="hover:text-[#0E5B4B] dark:hover:text-[#2DA387] cursor-pointer">
                  {t.nav.features}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'landing' }, 'how-it-works')} className="hover:text-[#0E5B4B] dark:hover:text-[#2DA387] cursor-pointer">
                  {t.nav.howItWorks}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'landing' }, 'calculator')} className="hover:text-[#0E5B4B] dark:hover:text-[#2DA387] cursor-pointer">
                  {t.calculator.title}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'landing' }, 'pricing')} className="hover:text-[#0E5B4B] dark:hover:text-[#2DA387] cursor-pointer">
                  {t.nav.pricing}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'store' })} className="hover:text-[#0E5B4B] dark:hover:text-[#2DA387] cursor-pointer">
                  {t.nav.storefront}
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-sm font-semibold text-[#0F1A24] dark:text-[#EFF3F5] mb-3">
              {t.footer.resources}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#51606B] dark:text-[#93A4B2]">
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'support' })} className="hover:text-[#0E5B4B] dark:hover:text-[#2DA387] cursor-pointer">
                  {t.footer.faq}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'legal', doc: 'terms' })} className="hover:text-[#0E5B4B] dark:hover:text-[#2DA387] cursor-pointer">
                  {t.footer.terms}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'legal', doc: 'privacy' })} className="hover:text-[#0E5B4B] dark:hover:text-[#2DA387] cursor-pointer">
                  {t.footer.privacy}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate({ view: 'legal', doc: 'cookies' })} className="hover:text-[#0E5B4B] dark:hover:text-[#2DA387] cursor-pointer">
                  {t.footer.cookies}
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[#E2DFD5] dark:border-[#22323F] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <p className="text-xs text-[#51606B] dark:text-[#93A4B2]">
            © {new Date().getFullYear()} {t.footer.copyright}
          </p>
          <LanguageMenu language={language} onChange={onLanguageChange} ariaLabel={t.nav.language} />
        </div>
      </div>
    </footer>
  );
}
