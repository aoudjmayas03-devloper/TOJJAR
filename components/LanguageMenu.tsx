import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { LANGUAGE_META } from '../i18n/translations';
import type { Language } from '../types';

function FlagIcon({ code }: { code: Language }) {
  if (code === 'ar') {
    // Algeria flag
    return (
      <svg width="18" height="12" viewBox="0 0 18 12" className="rounded-[2px] shrink-0 ring-1 ring-black/10" aria-hidden="true">
        <rect width="9" height="12" fill="#006233" />
        <rect x="9" width="9" height="12" fill="#FFFFFF" />
        <circle cx="9.2" cy="6" r="3" fill="#D21034" />
        <circle cx="9.9" cy="6" r="2.3" fill="#FFFFFF" />
        <path d="M9.6 4.7l.35 1 .95.02-.75.6.28.96-.83-.55-.82.55.28-.96-.76-.6.96-.02z" fill="#D21034" />
      </svg>
    );
  }
  if (code === 'fr') {
    // France flag
    return (
      <svg width="18" height="12" viewBox="0 0 18 12" className="rounded-[2px] shrink-0 ring-1 ring-black/10" aria-hidden="true">
        <rect width="6" height="12" fill="#0055A4" />
        <rect x="6" width="6" height="12" fill="#FFFFFF" />
        <rect x="12" width="6" height="12" fill="#EF4135" />
      </svg>
    );
  }
  // UK flag
  return (
    <svg width="18" height="12" viewBox="0 0 18 12" className="rounded-[2px] shrink-0 ring-1 ring-black/10" aria-hidden="true">
      <rect width="18" height="12" fill="#012169" />
      <path d="M0 0L18 12M18 0L0 12" stroke="#FFFFFF" strokeWidth="2.2" />
      <path d="M0 0L18 12M18 0L0 12" stroke="#C8102E" strokeWidth="1.1" />
      <path d="M9 0V12M0 6H18" stroke="#FFFFFF" strokeWidth="3.4" />
      <path d="M9 0V12M0 6H18" stroke="#C8102E" strokeWidth="1.8" />
    </svg>
  );
}

interface LanguageMenuProps {
  language: Language;
  onChange: (lang: Language) => void;
  ariaLabel: string;
}

export function LanguageMenu({ language, onChange, ariaLabel }: LanguageMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const options: Language[] = ['ar', 'fr', 'en'];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#111A22] dark:text-[#EFF3F5] border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] hover:border-[#0E5B4B] dark:hover:border-[#2DA387] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <FlagIcon code={language} />
        <span className="hidden sm:inline">{LANGUAGE_META[language].native}</span>
        <span className="sm:hidden uppercase">{language}</span>
        <ChevronDown className="w-3.5 h-3.5 opacity-60" />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute end-0 mt-2 w-40 rounded-xl bg-white dark:bg-[#121C24] border border-[#E2DFD5] dark:border-[#22323F] shadow-lg py-1 z-50 animate-fade-in"
        >
          {options.map((code) => (
            <button
              key={code}
              type="button"
              role="option"
              aria-selected={language === code}
              onClick={() => {
                onChange(code);
                setOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm text-start transition-colors cursor-pointer ${
                language === code
                  ? 'bg-[#E5F0EC] dark:bg-[#102A24] text-[#0E5B4B] dark:text-[#2DA387] font-semibold'
                  : 'text-[#111A22] dark:text-[#EFF3F5] hover:bg-[#F7F6F1] dark:hover:bg-[#182530]'
              }`}
            >
              <FlagIcon code={code} />
              <span>{LANGUAGE_META[code].native}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
