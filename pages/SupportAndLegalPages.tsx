import { useState } from 'react';
import { ArrowLeft, CheckCircle2, ChevronDown } from 'lucide-react';
import { LEGAL_DOCS } from '../i18n/legal';
import type { Translations } from '../i18n/translations';
import { ApiError, apiRequest } from '../lib/api';
import type { AppRoute, Language } from '../types';

export function SupportPage({
  t,
  onToast,
}: {
  t: Translations;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, subject, message }),
      });
      setSent(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      onToast('success', t.support.sent);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : 'Unable to send message.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-14">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387] mb-2">{t.support.eyebrow}</p>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
          {t.support.title}
        </h1>
        <p className="mt-2.5 text-sm sm:text-base text-[#51606B] dark:text-[#93A4B2]">
          {t.support.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7 space-y-3">
          {t.support.faqs.map((faq, i) => {
            const isOpen = openIdx === i;
            return (
              <div
                key={faq.q}
                className="rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : i)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-start text-sm font-semibold text-[#0F1A24] dark:text-[#EFF3F5] cursor-pointer"
                >
                  <span>{faq.q}</span>
                  <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <p className="px-5 pb-4 text-sm text-[#51606B] dark:text-[#93A4B2] leading-relaxed">
                    {faq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-5">
          <div className="p-6 rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24]">
            <h2 className="font-display font-bold text-lg text-[#0F1A24] dark:text-[#EFF3F5] mb-4">
              {t.support.contactTitle}
            </h2>
            {sent ? (
              <div className="py-6 text-center space-y-2 text-sm text-[#0E5B4B] dark:text-[#2DA387]">
                <CheckCircle2 className="w-8 h-8 mx-auto" />
                <p>{t.support.sent}</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t.support.name}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.support.email}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                />
                <input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={t.support.subject}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                />
                <textarea
                  required
                  minLength={10}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t.support.message}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm resize-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-lg bg-[#0E5B4B] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {t.support.send}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

export function LegalPage({
  doc,
  language,
  t,
  onNavigate,
}: {
  doc: 'terms' | 'privacy' | 'cookies';
  language: Language;
  t: Translations;
  onNavigate: (route: AppRoute) => void;
}) {
  const content = LEGAL_DOCS[language][doc];
  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <button
        type="button"
        onClick={() => onNavigate({ view: 'landing' })}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#51606B] hover:text-[#0F1A24] dark:hover:text-white mb-8 cursor-pointer"
      >
        <ArrowLeft className={`w-4 h-4 ${language === 'ar' ? 'rotate-180' : ''}`} />
        <span>{t.legal.backHome}</span>
      </button>

      <div className="mb-8 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
        {t.legal.draftNotice}
      </div>

      <p className="text-xs font-mono-num text-[#51606B] dark:text-[#93A4B2] mb-2">{t.legal.lastUpdated}</p>
      <h1 className="font-display font-extrabold text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight mb-8">
        {content.title}
      </h1>

      <div className="space-y-8">
        {content.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="font-display font-bold text-lg text-[#0F1A24] dark:text-[#EFF3F5] mb-2">
              {section.heading}
            </h2>
            <p className="text-sm sm:text-base text-[#51606B] dark:text-[#93A4B2] leading-relaxed">
              {section.body}
            </p>
          </section>
        ))}
      </div>
    </main>
  );
}
