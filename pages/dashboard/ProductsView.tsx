import { useMemo, useState } from 'react';
import { AlertTriangle, Archive, Edit2, Plus, Search, Trash2, X } from 'lucide-react';
import { GarmentArt } from '../../components/GarmentArt';
import type { Translations } from '../../i18n/translations';
import { ApiError, apiRequest } from '../../lib/api';
import { formatDzd, getProductTotalStock, isProductLowStock } from '../../lib/commerce';
import type { Language, Product, ProductVariant } from '../../types';

interface ProductsViewProps {
  t: Translations;
  language: Language;
  products: Product[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const GARMENT_STYLES: Product['garmentStyle'][] = [
  'overshirt',
  'hoodie',
  'jacket',
  'trousers',
  'dress',
  'bag',
  'accessory',
];

function emptyVariant(): ProductVariant {
  return {
    id: '',
    size: 'M',
    color: 'Forest Green',
    colorHex: '#0E5B4B',
    stockQuantity: 10,
    lowStockThreshold: 4,
  };
}

export function ProductsView({ t, language, products, onRefresh, onToast }: ProductsViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stockFilter, setStockFilter] = useState<'all' | 'low'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'priceAsc' | 'priceDesc'>('name');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('Outerwear');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [garmentStyle, setGarmentStyle] = useState<Product['garmentStyle']>('overshirt');
  const [salePrice, setSalePrice] = useState('4900');
  const [purchaseCost, setPurchaseCost] = useState('');
  const [variants, setVariants] = useState<ProductVariant[]>([emptyVariant()]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category)))],
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      const catOk = categoryFilter === 'All' || p.category === categoryFilter;
      const stockOk = stockFilter === 'all' || isProductLowStock(p);
      const qOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return catOk && stockOk && qOk;
    });
    if (sortBy === 'priceAsc') return [...list].sort((a, b) => a.salePriceDzd - b.salePriceDzd);
    if (sortBy === 'priceDesc') return [...list].sort((a, b) => b.salePriceDzd - a.salePriceDzd);
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [products, search, categoryFilter, stockFilter, sortBy]);

  function openAdd() {
    setEditingId(null);
    setName('');
    setSku('');
    setCategory('Outerwear');
    setDescription('');
    setImageUrl('');
    setGarmentStyle('overshirt');
    setSalePrice('');
    setPurchaseCost('');
    setVariants([emptyVariant()]);
    setModalOpen(true);
  }

  function openEdit(p: Product) {
    setEditingId(p.id);
    setName(p.name);
    setSku(p.sku);
    setCategory(p.category);
    setDescription(p.description);
    setImageUrl(p.imageUrl);
    setGarmentStyle(p.garmentStyle);
    setSalePrice(String(p.salePriceDzd));
    setPurchaseCost(p.purchaseCostDzd === null ? '' : String(p.purchaseCostDzd));
    setVariants(p.variants.map((v) => ({ ...v })));
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        sku,
        category,
        description,
        imageUrl,
        garmentStyle,
        salePriceDzd: Math.max(0, Math.round(Number(salePrice) || 0)),
        purchaseCostDzd: purchaseCost.trim() === '' ? null : Math.max(0, Math.round(Number(purchaseCost) || 0)),
        variants: variants.map((v) => ({
          id: v.id || undefined,
          size: v.size.trim() || 'Standard',
          color: v.color.trim() || 'Black',
          colorHex: /^#[0-9a-fA-F]{6}$/.test(v.colorHex) ? v.colorHex : '#0E5B4B',
          stockQuantity: Math.max(0, Math.round(v.stockQuantity)),
          lowStockThreshold: Math.max(0, Math.round(v.lowStockThreshold)),
        })),
      };
      if (editingId) {
        await apiRequest(`/api/products/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      await onRefresh();
      setModalOpen(false);
      onToast('success', `${t.dash.products.save}: ${name}`);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : 'Could not save product.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmArchive() {
    if (!archiveTarget) return;
    try {
      await apiRequest(`/api/products/${archiveTarget.id}`, { method: 'DELETE' });
      await onRefresh();
      onToast('success', `${archiveTarget.name} archived.`);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : 'Could not archive product.');
    } finally {
      setArchiveTarget(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
            {t.dash.products.title}
          </h1>
          <p className="mt-1 text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.products.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0E5B4B] hover:bg-[#0A4639] dark:bg-[#2DA387] dark:hover:bg-[#38B899] text-white dark:text-[#0B1218] text-sm font-semibold self-start cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.dash.products.addBtn}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-[#51606B] absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.dash.products.search}
            aria-label={t.dash.products.search}
            className="w-full ps-9 pe-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-xs font-medium"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === 'All' ? t.dash.products.allCategories : c}
            </option>
          ))}
        </select>
        <select
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value as 'all' | 'low')}
          className="px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-xs font-medium"
        >
          <option value="all">{t.dash.products.allStock}</option>
          <option value="low">{t.dash.products.lowStockOnly}</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'name' | 'priceAsc' | 'priceDesc')}
          className="px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-xs font-medium"
        >
          <option value="name">{t.dash.products.sortName}</option>
          <option value="priceAsc">{t.dash.products.sortPriceAsc}</option>
          <option value="priceDesc">{t.dash.products.sortPriceDesc}</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="py-14 text-center rounded-xl border border-dashed border-[#E2DFD5] dark:border-[#22323F] text-sm text-[#51606B] dark:text-[#93A4B2]">
          {t.dash.products.empty}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((p) => {
            const totalStock = getProductTotalStock(p);
            const low = isProductLowStock(p);
            return (
              <div
                key={p.id}
                className="rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <GarmentArt
                    style={p.garmentStyle}
                    colorHex={p.variants[0]?.colorHex || '#0E5B4B'}
                    imageUrl={p.imageUrl}
                    alt={p.name}
                    className="h-44 w-full"
                  />
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-[#51606B] dark:text-[#93A4B2]">
                      <span>{p.category}{p.sku ? ` · ${p.sku}` : ''}</span>
                      <span className={`font-semibold tabular-nums ${low ? 'text-amber-600 dark:text-amber-400' : ''}`}>
                        {totalStock} {t.store.inStock}
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-base text-[#0F1A24] dark:text-[#EFF3F5]">
                      {p.name}
                    </h3>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-mono-num font-bold text-[#0E5B4B] dark:text-[#2DA387]">
                        {formatDzd(p.salePriceDzd, language)}
                      </span>
                      {p.purchaseCostDzd === null ? (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 font-medium">
                          <AlertTriangle className="w-3 h-3" />
                          {t.dash.products.missingCost}
                        </span>
                      ) : (
                        <span className="text-xs font-mono-num text-[#51606B] dark:text-[#93A4B2]">
                          Cost: {formatDzd(p.purchaseCostDzd, language)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#51606B] dark:text-[#93A4B2]">
                      {p.variants.map((v) => `${v.size} ${v.color} (${v.stockQuantity})`).join(' · ')}
                    </p>
                  </div>
                </div>
                <div className="px-4 py-3 border-t border-[#E2DFD5] dark:border-[#22323F] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] text-xs font-semibold text-[#0F1A24] dark:text-[#EFF3F5] hover:border-[#0E5B4B] cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>{t.dash.products.editBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setArchiveTarget(p)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>{t.dash.products.deleteBtn}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? t.dash.products.editBtn : t.dash.products.addBtn}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#E2DFD5] dark:border-[#22323F]">
              <h2 className="font-display font-bold text-xl text-[#0F1A24] dark:text-[#EFF3F5]">
                {editingId ? t.dash.products.editBtn : t.dash.products.addBtn}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={t.nav.close}
                className="text-[#51606B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.dash.products.name} *
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.dash.products.category}
                  </label>
                  <input
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.dash.products.sku}
                  </label>
                  <input
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.dash.products.salePrice} *
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.dash.products.purchaseCost}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={purchaseCost}
                    onChange={(e) => setPurchaseCost(e.target.value)}
                    placeholder="—"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.dash.products.style}
                  </label>
                  <select
                    value={garmentStyle}
                    onChange={(e) => setGarmentStyle(e.target.value as Product['garmentStyle'])}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm"
                  >
                    {GARMENT_STYLES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.dash.products.imageUrl}
                  </label>
                  <input
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                    {t.dash.products.description}
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm resize-none"
                  />
                </div>
              </div>

              {/* Variants Builder */}
              <div className="pt-3 border-t border-[#E2DFD5] dark:border-[#22323F] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0F1A24] dark:text-[#EFF3F5]">
                    {t.dash.products.variants}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVariants((prev) => [...prev, emptyVariant()])}
                    className="text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387] hover:underline cursor-pointer"
                  >
                    + {t.dash.products.addVariant}
                  </button>
                </div>
                {variants.map((v, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      value={v.size}
                      placeholder={t.dash.products.size}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, size: e.target.value } : x))
                        )
                      }
                      className="col-span-2 px-2 py-1.5 rounded border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-xs"
                    />
                    <input
                      value={v.color}
                      placeholder={t.dash.products.color}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x))
                        )
                      }
                      className="col-span-3 px-2 py-1.5 rounded border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-xs"
                    />
                    <input
                      type="color"
                      value={v.colorHex}
                      aria-label="Variant color hex"
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, colorHex: e.target.value } : x))
                        )
                      }
                      className="col-span-1 h-8 w-full rounded border border-[#E2DFD5] dark:border-[#22323F] bg-transparent cursor-pointer"
                    />
                    <input
                      type="number"
                      min="0"
                      value={v.stockQuantity}
                      aria-label={t.dash.products.stock}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, stockQuantity: Math.max(0, Number(e.target.value) || 0) } : x
                          )
                        )
                      }
                      className="col-span-2 px-2 py-1.5 rounded border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-xs font-mono-num"
                    />
                    <input
                      type="number"
                      min="0"
                      value={v.lowStockThreshold}
                      aria-label={t.dash.products.threshold}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, lowStockThreshold: Math.max(0, Number(e.target.value) || 0) }
                              : x
                          )
                        )
                      }
                      className="col-span-3 px-2 py-1.5 rounded border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-xs font-mono-num"
                    />
                    <button
                      type="button"
                      disabled={variants.length <= 1}
                      aria-label="Remove variant"
                      onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 inline-flex justify-center text-[#51606B] hover:text-red-600 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-[#E2DFD5] dark:border-[#22323F]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] text-sm font-medium cursor-pointer"
                >
                  {t.dash.products.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#0E5B4B] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {t.dash.products.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Archive Confirmation Modal */}
      {archiveTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setArchiveTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-display font-bold text-lg text-[#0F1A24] dark:text-[#EFF3F5]">
              {t.dash.products.confirmDeleteTitle}
            </h3>
            <p className="text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.products.confirmDeleteBody}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchiveTarget(null)}
                className="px-4 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] text-xs font-semibold cursor-pointer"
              >
                {t.dash.products.cancel}
              </button>
              <button
                type="button"
                onClick={confirmArchive}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t.dash.products.deleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
