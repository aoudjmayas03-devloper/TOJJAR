import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, MessageSquareText } from 'lucide-react';
import type { Translations } from '../../i18n/translations';
import { ApiError, apiRequest } from '../../lib/api';
import { formatDzd } from '../../lib/commerce';
import { ALGERIAN_WILAYAS, getWilayaDefaultFee } from '../../lib/wilayas';
import type { AiOrderDraft, AppRoute, Language, Product } from '../../types';

interface AiAssistantViewProps {
  t: Translations;
  language: Language;
  products: Product[];
  onOrderCreated: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const SAMPLE_MESSAGES = [
  {
    label: 'Darija / French (missing address)',
    text: 'Salam khoya, bghit Atlas Twill Overshirt couleur Forest Green taille L, 1 piece. Ana f Oran Bir El Djir, num 0661 88 22 14.',
  },
  {
    label: 'Arabic / Darija (incomplete)',
    text: 'السلام عليكم، شحال سعر الهودي الكحل مقاس M؟ راني في سطيف بصح ما نقدرش نأكد رقم التليفون دوكا.',
  },
  {
    label: 'Full DM (ready to review)',
    text: 'Bonjour, je commande 2 Casbah Heavyweight Hoodie Midnight Navy taille M pour Amine Bensaid, tel 0554129901, Hydra Alger, Cité 12 logements bt C.',
  },
];

export function AiAssistantView({
  t,
  language,
  products,
  onOrderCreated,
  onNavigate,
  onToast,
}: AiAssistantViewProps) {
  const [rawText, setRawText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<AiOrderDraft | null>(null);

  // Editable draft confirmation form
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [wilaya, setWilaya] = useState('');
  const [commune, setCommune] = useState('');
  const [address, setAddress] = useState('');
  const [productName, setProductName] = useState('');
  const [matchedProductId, setMatchedProductId] = useState('');
  const [matchedVariantId, setMatchedVariantId] = useState('');
  const [variantLabel, setVariantLabel] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('4500');
  const [notes, setNotes] = useState('');

  async function handleAnalyze() {
    if (rawText.trim().length < 5) {
      setError('Paste a customer message of at least 5 characters.');
      return;
    }
    setError('');
    setAnalyzing(true);
    try {
      const res = await apiRequest<{ draft: AiOrderDraft }>('/api/ai/order-draft', {
        method: 'POST',
        body: JSON.stringify({ message: rawText }),
      });
      const d = res.draft;
      setDraft(d);
      setCustomerName(d.customerName ?? '');
      setPhone(d.phone ?? '');
      setWilaya(d.wilaya ?? '');
      setCommune(d.commune ?? '');
      setAddress(d.address ?? '');
      setProductName(d.productName ?? '');
      setVariantLabel([d.size, d.color].filter(Boolean).join(' / '));
      setQuantity(d.quantity ? String(d.quantity) : '1');
      setNotes(d.notes ?? '');

      // Best-effort non-destructive suggestion match against catalog
      if (d.productName) {
        const match = products.find(
          (p) =>
            p.name.toLowerCase().includes(d.productName!.toLowerCase()) ||
            d.productName!.toLowerCase().includes(p.name.toLowerCase())
        );
        if (match) {
          setMatchedProductId(match.id);
          setUnitPrice(String(match.salePriceDzd));
          setMatchedVariantId(match.variants[0]?.id ?? '');
        } else {
          setMatchedProductId('');
          setMatchedVariantId('');
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  }

  function handleSelectCatalogProduct(prodId: string) {
    setMatchedProductId(prodId);
    const prod = products.find((p) => p.id === prodId);
    if (prod) {
      setProductName(prod.name);
      setUnitPrice(String(prod.salePriceDzd));
      const firstV = prod.variants[0];
      setMatchedVariantId(firstV?.id ?? '');
      setVariantLabel(firstV ? `${firstV.size} / ${firstV.color}` : '');
    } else {
      setMatchedVariantId('');
    }
  }

  async function handleConfirmOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError('');
    try {
      await apiRequest('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          customerPhone: phone,
          customerWilaya: wilaya || 'Alger',
          customerCommune: commune,
          customerAddress: address,
          source: 'ai_draft',
          deliveryFeeDzd: getWilayaDefaultFee(wilaya || 'Alger'),
          notes,
          aiDraftId: draft.draftId,
          items: [
            {
              productId: matchedProductId || null,
              productVariantId: matchedVariantId || null,
              productNameSnapshot: productName || 'Unspecified item',
              variantLabelSnapshot: variantLabel,
              quantity: Math.max(1, Number(quantity) || 1),
              unitSalePriceDzd: Math.max(0, Number(unitPrice) || 0),
            },
          ],
        }),
      });
      await onOrderCreated();
      onToast('success', t.dash.ai.successCreated);
      setDraft(null);
      setRawText('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save order.');
    } finally {
      setSaving(false);
    }
  }

  const selectedProduct = products.find((p) => p.id === matchedProductId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
          {t.dash.ai.title}
        </h1>
        <p className="mt-1 text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.ai.subtitle}</p>
      </div>

      {/* Mandatory safety disclaimer from PDF Section 7 */}
      <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5 leading-relaxed">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{t.dash.ai.disclaimer}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Message Input */}
        <div className="lg:col-span-5 p-6 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] space-y-4">
          <div className="flex items-center justify-between">
            <label htmlFor="ai-msg-input" className="text-sm font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">
              {t.dash.ai.inputLabel}
            </label>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'dashboard', section: 'orders' })}
              className="text-xs font-medium text-[#0E5B4B] dark:text-[#2DA387] hover:underline cursor-pointer"
            >
              {t.dash.ai.manualFallback}
            </button>
          </div>

          <textarea
            id="ai-msg-input"
            rows={6}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={t.dash.ai.inputPlaceholder}
            className="w-full px-3.5 py-3 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-[#F7F6F1]/50 dark:bg-[#0B1218] text-sm text-[#0F1A24] dark:text-[#EFF3F5] resize-none focus:outline-none focus:ring-2 focus:ring-[#0E5B4B]/40"
          />

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#51606B] dark:text-[#93A4B2]">{t.dash.ai.samplesLabel}</p>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_MESSAGES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setRawText(s.text);
                    setError('');
                  }}
                  className="px-2.5 py-1.5 rounded-md border border-[#E2DFD5] dark:border-[#22323F] text-xs font-medium text-[#51606B] dark:text-[#93A4B2] hover:border-[#0E5B4B] hover:text-[#0F1A24] dark:hover:text-white cursor-pointer"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={analyzing}
              onClick={handleAnalyze}
              className="flex-1 py-2.5 rounded-lg bg-[#0E5B4B] hover:bg-[#0A4639] dark:bg-[#2DA387] dark:hover:bg-[#38B899] text-white dark:text-[#0B1218] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {analyzing && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{analyzing ? t.dash.ai.extracting : t.dash.ai.extractBtn}</span>
            </button>
            {rawText && (
              <button
                type="button"
                onClick={() => {
                  setRawText('');
                  setDraft(null);
                  setError('');
                }}
                className="px-4 py-2.5 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] text-xs font-semibold text-[#51606B] cursor-pointer"
              >
                {t.dash.ai.clearBtn}
              </button>
            )}
          </div>
        </div>

        {/* Right: Editable Draft Review & Confirmation */}
        <div className="lg:col-span-7 p-6 rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24]">
          {!draft ? (
            <div className="py-16 text-center space-y-3 text-[#51606B] dark:text-[#93A4B2]">
              <MessageSquareText className="w-8 h-8 mx-auto opacity-40" />
              <p className="text-sm max-w-sm mx-auto">{t.dash.ai.emptyDraft}</p>
            </div>
          ) : (
            <form onSubmit={handleConfirmOrder} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2DFD5] dark:border-[#22323F]">
                <h2 className="font-display font-bold text-lg text-[#0F1A24] dark:text-[#EFF3F5]">
                  {t.dash.ai.draftTitle}
                </h2>
                <span className="text-xs font-medium text-[#51606B] dark:text-[#93A4B2]">
                  {t.dash.ai.detectedLang}: <strong className="text-[#0E5B4B] dark:text-[#2DA387]">{draft.detectedLanguage}</strong>
                </span>
              </div>

              {(draft.missingFields.length > 0 || draft.ambiguities.length > 0) && (
                <div className="rounded-lg border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs space-y-1.5 text-amber-900 dark:text-amber-200">
                  {draft.missingFields.length > 0 && (
                    <p>
                      <span className="font-semibold">{t.dash.ai.missingLabel}: </span>
                      {draft.missingFields.join(', ')}
                    </p>
                  )}
                  {draft.ambiguities.length > 0 && (
                    <p>
                      <span className="font-semibold">{t.dash.ai.ambiguitiesLabel}: </span>
                      {draft.ambiguities.join(' · ')}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.store.fullName} *
                  </label>
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="—"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.store.phone} *
                  </label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="—"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.store.wilaya} *
                  </label>
                  <input
                    required
                    list="wilaya-list"
                    value={wilaya}
                    onChange={(e) => setWilaya(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                  />
                  <datalist id="wilaya-list">
                    {ALGERIAN_WILAYAS.map((w) => (
                      <option key={w.code} value={w.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.store.commune}
                  </label>
                  <input
                    value={commune}
                    onChange={(e) => setCommune(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.store.address}
                  </label>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                  />
                </div>

                <div className="sm:col-span-2 pt-2 border-t border-[#E2DFD5] dark:border-[#22323F]">
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.dash.ai.matchProduct}
                  </label>
                  <select
                    value={matchedProductId}
                    onChange={(e) => handleSelectCatalogProduct(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm"
                  >
                    <option value="">— Manual item entry —</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatDzd(p.salePriceDzd, language)})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedProduct && selectedProduct.variants.length > 0 && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                      {t.dash.products.variants}
                    </label>
                    <select
                      value={matchedVariantId}
                      onChange={(e) => {
                        setMatchedVariantId(e.target.value);
                        const v = selectedProduct.variants.find((x) => x.id === e.target.value);
                        if (v) setVariantLabel(`${v.size} / ${v.color}`);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm"
                    >
                      {selectedProduct.variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.size} / {v.color} ({v.stockQuantity} {t.store.inStock})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.dash.products.name} *
                  </label>
                  <input
                    required
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.store.size} / {t.store.color}
                  </label>
                  <input
                    value={variantLabel}
                    onChange={(e) => setVariantLabel(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.store.quantity}
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.dash.products.salePrice}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.store.notes}
                  </label>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 rounded-lg bg-[#0E5B4B] hover:bg-[#0A4639] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{saving ? t.dash.ai.confirming : t.dash.ai.confirmBtn}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
