import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { GarmentArt } from '../components/GarmentArt';
import type { Translations } from '../i18n/translations';
import { apiRequest, ApiError } from '../lib/api';
import { formatDzd } from '../lib/commerce';
import { ALGERIAN_WILAYAS, getWilayaDefaultFee } from '../lib/wilayas';
import type { Language, Product, ProductVariant } from '../types';

interface StorefrontMerchant {
  id: string;
  businessName: string;
  storeSlug: string;
  storeTagline: string;
  defaultDeliveryFeeDzd: number;
  isDemo: boolean;
}

interface CartItem {
  productId: string;
  variantId: string;
  name: string;
  garmentStyle: Product['garmentStyle'];
  imageUrl: string;
  variantLabel: string;
  colorHex: string;
  unitPriceDzd: number;
  maxStock: number;
  quantity: number;
}

interface StorefrontProduct extends Omit<Product, 'purchaseCostDzd' | 'merchantId' | 'createdAt' | 'updatedAt' | 'active'> {}

interface StorefrontPageProps {
  t: Translations;
  language: Language;
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function StorefrontPage({ t, language, onToast }: StorefrontPageProps) {
  const [merchant, setMerchant] = useState<StorefrontMerchant | null>(null);
  const [products, setProducts] = useState<StorefrontProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<Record<string, string>>({});
  const [detailProduct, setDetailProduct] = useState<StorefrontProduct | null>(null);

  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [checkoutName, setCheckoutName] = useState('');
  const [checkoutPhone, setCheckoutPhone] = useState('');
  const [checkoutWilaya, setCheckoutWilaya] = useState('Alger');
  const [checkoutCommune, setCheckoutCommune] = useState('');
  const [checkoutAddress, setCheckoutAddress] = useState('');
  const [checkoutNotes, setCheckoutNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    orderNumber: string;
    totalDzd: number;
    deliveryFeeDzd: number;
    customerWilaya: string;
  } | null>(null);

  // Order tracking state
  const [trackOpen, setTrackOpen] = useState(false);
  const [trackNum, setTrackNum] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [trackResult, setTrackResult] = useState<{
    orderNumber: string;
    status: string;
    carrier: string;
    trackingCode: string;
    totalDzd: number;
    wilaya: string;
    events: Array<{ status: string; note: string; eventDate: string }>;
  } | null>(null);
  const [trackError, setTrackError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiRequest<{ merchant: StorefrontMerchant | null; products: StorefrontProduct[] }>(
      '/api/storefront/products'
    )
      .then((res) => {
        setMerchant(res.merchant);
        setProducts(res.products || []);
        const defaults: Record<string, string> = {};
        for (const p of res.products || []) {
          const available = p.variants.find((v) => v.stockQuantity > 0) ?? p.variants[0];
          if (available) defaults[p.id] = available.id;
        }
        setSelectedVariantByProduct(defaults);
      })
      .catch(() => {
        onToast('error', 'Could not load storefront catalog.');
      })
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category)))],
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const catOk = category === 'All' || p.category === category;
      const qOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [products, search, category]);

  const cartSubtotal = cart.reduce((sum, item) => sum + item.unitPriceDzd * item.quantity, 0);
  const deliveryFee = getWilayaDefaultFee(checkoutWilaya);
  const cartTotal = cartSubtotal + (cart.length > 0 ? deliveryFee : 0);
  const totalItems = cart.reduce((sum, i) => sum + i.quantity, 0);

  function addToCart(product: StorefrontProduct, variant: ProductVariant) {
    if (variant.stockQuantity <= 0) return;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.variantId === variant.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: Math.min(variant.stockQuantity, next[idx].quantity + 1),
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          variantId: variant.id,
          name: product.name,
          garmentStyle: product.garmentStyle,
          imageUrl: product.imageUrl,
          variantLabel: `${variant.size} / ${variant.color}`,
          colorHex: variant.colorHex,
          unitPriceDzd: product.salePriceDzd,
          maxStock: variant.stockQuantity,
          quantity: 1,
        },
      ];
    });
    setConfirmation(null);
    setCartOpen(true);
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!merchant || cart.length === 0) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        orderNumber: string;
        totalDzd: number;
        deliveryFeeDzd: number;
        customerWilaya: string;
      }>('/api/storefront/orders', {
        method: 'POST',
        body: JSON.stringify({
          merchantId: merchant.id,
          customerName: checkoutName,
          customerPhone: checkoutPhone,
          customerWilaya: checkoutWilaya,
          customerCommune: checkoutCommune,
          customerAddress: checkoutAddress,
          notes: checkoutNotes,
          items: cart.map((c) => ({
            productId: c.productId,
            productVariantId: c.variantId,
            quantity: c.quantity,
          })),
        }),
      });
      setConfirmation(res);
      setCart([]);
      setCheckoutNotes('');
      onToast('success', `${t.store.orderConfirmedTitle}: ${res.orderNumber}`);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    setTrackError('');
    setTrackResult(null);
    try {
      const res = await apiRequest<typeof trackResult>(
        `/api/storefront/track/${encodeURIComponent(trackNum.trim())}?phone=${encodeURIComponent(trackPhone.trim())}`
      );
      setTrackResult(res);
    } catch (err) {
      setTrackError(err instanceof ApiError ? err.message : 'Order not found.');
    }
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {merchant?.isDemo && (
        <div className="mb-6 rounded-xl border border-[#0E5B4B]/20 bg-[#E5F0EC] dark:bg-[#102A24] px-4 py-2.5 text-xs font-medium text-[#0E5B4B] dark:text-[#2DA387]">
          {t.store.demoBanner}
        </div>
      )}

      {/* Store Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#E2DFD5] dark:border-[#22323F]">
        <div>
          <p className="text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387] mb-1.5">
            {merchant?.businessName || t.store.eyebrow}
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
            {t.store.title}
          </h1>
          <p className="mt-2 text-sm text-[#51606B] dark:text-[#93A4B2] max-w-xl">
            {merchant?.storeTagline || t.store.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setTrackOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm font-semibold text-[#0F1A24] dark:text-[#EFF3F5] hover:border-[#0E5B4B] cursor-pointer"
          >
            <Truck className="w-4 h-4 text-[#0E5B4B] dark:text-[#2DA387]" />
            <span>{t.store.trackTitle}</span>
          </button>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={t.store.cart}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0E5B4B] hover:bg-[#0A4639] dark:bg-[#2DA387] dark:hover:bg-[#38B899] text-white dark:text-[#0B1218] text-sm font-semibold cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>{t.store.cart}</span>
            <span className="font-mono-num">({totalItems})</span>
          </button>
        </div>
      </div>

      {/* Search & Category Filter */}
      <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#51606B] absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.store.searchPlaceholder}
            aria-label={t.store.searchPlaceholder}
            className="w-full ps-9 pe-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm text-[#0F1A24] dark:text-[#EFF3F5] focus:outline-none focus:ring-2 focus:ring-[#0E5B4B]/40"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-[#0E5B4B] text-white dark:bg-[#2DA387] dark:text-[#0B1218]'
                  : 'bg-white dark:bg-[#121C24] border border-[#E2DFD5] dark:border-[#22323F] text-[#51606B] dark:text-[#93A4B2] hover:text-[#0F1A24]'
              }`}
            >
              {cat === 'All' ? t.store.allCategories : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 py-4">
          {[1, 2, 3].map((k) => (
            <div key={k} className="rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] h-96 bg-white/60 dark:bg-[#121C24]/60 animate-pulse" />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <p className="py-16 text-center text-sm text-[#51606B] dark:text-[#93A4B2]">
          {t.dash.products.empty}
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProducts.map((product) => {
            const selectedVariant =
              product.variants.find((v) => v.id === selectedVariantByProduct[product.id]) ??
              product.variants[0];
            if (!selectedVariant) return null;
            return (
              <article
                key={product.id}
                className="rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => setDetailProduct(product)}
                    className="w-full block cursor-pointer group"
                    aria-label={`${t.store.backToDetails}: ${product.name}`}
                  >
                    <GarmentArt
                      style={product.garmentStyle}
                      colorHex={selectedVariant.colorHex}
                      imageUrl={product.imageUrl}
                      alt={product.name}
                      className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </button>

                  <div className="p-5">
                    <div className="flex items-center justify-between text-xs text-[#51606B] dark:text-[#93A4B2] mb-1">
                      <span>{product.category}</span>
                      <span>
                        {selectedVariant.stockQuantity > 0
                          ? `${selectedVariant.stockQuantity} ${t.store.inStock}`
                          : t.store.outOfStock}
                      </span>
                    </div>
                    <h2 className="font-display font-bold text-lg text-[#0F1A24] dark:text-[#EFF3F5]">
                      {product.name}
                    </h2>
                    <p className="mt-1 font-display font-extrabold text-base text-[#0E5B4B] dark:text-[#2DA387] tabular-nums">
                      {formatDzd(product.salePriceDzd, language)}
                    </p>

                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {product.variants.map((v) => {
                        const active = v.id === selectedVariant.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() =>
                              setSelectedVariantByProduct((prev) => ({
                                ...prev,
                                [product.id]: v.id,
                              }))
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                              active
                                ? 'border-[#0E5B4B] bg-[#E5F0EC] dark:bg-[#102A24] text-[#0E5B4B] dark:text-[#2DA387]'
                                : 'border-[#E2DFD5] dark:border-[#22323F] text-[#51606B] dark:text-[#93A4B2]'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                              style={{ backgroundColor: v.colorHex }}
                              aria-hidden="true"
                            />
                            <span>{v.size}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="px-5 pb-5">
                  <button
                    type="button"
                    disabled={selectedVariant.stockQuantity <= 0}
                    onClick={() => addToCart(product, selectedVariant)}
                    className="w-full py-2.5 rounded-lg text-sm font-semibold bg-[#0E5B4B] hover:bg-[#0A4639] dark:bg-[#2DA387] dark:hover:bg-[#38B899] text-white dark:text-[#0B1218] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {selectedVariant.stockQuantity > 0 ? t.store.addToCart : t.store.outOfStock}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Product Detail Modal */}
      {detailProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setDetailProduct(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={detailProduct.name}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] overflow-hidden shadow-2xl"
          >
            <div className="grid grid-cols-1 md:grid-cols-2">
              <GarmentArt
                style={detailProduct.garmentStyle}
                colorHex={
                  detailProduct.variants.find((v) => v.id === selectedVariantByProduct[detailProduct.id])
                    ?.colorHex || '#0E5B4B'
                }
                imageUrl={detailProduct.imageUrl}
                alt={detailProduct.name}
                className="aspect-square w-full"
              />
              <div className="p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs text-[#51606B] dark:text-[#93A4B2]">{detailProduct.category}</span>
                    <button
                      type="button"
                      onClick={() => setDetailProduct(null)}
                      aria-label={t.nav.close}
                      className="text-[#51606B] hover:text-[#0F1A24] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <h2 className="mt-1 font-display font-bold text-2xl text-[#0F1A24] dark:text-[#EFF3F5]">
                    {detailProduct.name}
                  </h2>
                  <p className="mt-2 font-display font-extrabold text-xl text-[#0E5B4B] dark:text-[#2DA387] tabular-nums">
                    {formatDzd(detailProduct.salePriceDzd, language)}
                  </p>
                  <p className="mt-4 text-sm text-[#51606B] dark:text-[#93A4B2] leading-relaxed">
                    {detailProduct.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const v =
                      detailProduct.variants.find((x) => x.id === selectedVariantByProduct[detailProduct.id]) ??
                      detailProduct.variants[0];
                    if (v) addToCart(detailProduct, v);
                    setDetailProduct(null);
                  }}
                  className="mt-6 w-full py-2.5 rounded-lg text-sm font-semibold bg-[#0E5B4B] text-white cursor-pointer"
                >
                  {t.store.addToCart}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Cart & COD Checkout Drawer */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex justify-end animate-fade-in"
          onClick={() => setCartOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.store.cart}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full bg-white dark:bg-[#121C24] border-s border-[#E2DFD5] dark:border-[#22323F] flex flex-col"
          >
            <div className="px-6 py-4 border-b border-[#E2DFD5] dark:border-[#22323F] flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#0F1A24] dark:text-[#EFF3F5]">
                {t.store.cart} ({totalItems})
              </h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label={t.nav.close}
                className="p-1 text-[#51606B] hover:text-[#0F1A24] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {confirmation ? (
                <div className="rounded-xl border border-[#0E5B4B]/30 bg-[#E5F0EC] dark:bg-[#102A24] p-6 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-[#0E5B4B] dark:text-[#2DA387] mx-auto" />
                  <h3 className="font-display font-bold text-lg text-[#0F1A24] dark:text-[#EFF3F5]">
                    {t.store.orderConfirmedTitle}
                  </h3>
                  <p className="font-mono-num text-xl font-bold text-[#0E5B4B] dark:text-[#2DA387]">
                    {confirmation.orderNumber}
                  </p>
                  <p className="text-sm text-[#51606B] dark:text-[#93A4B2]">
                    {t.store.orderConfirmedDesc}
                  </p>
                  <p className="text-xs font-mono-num text-[#0F1A24] dark:text-[#EFF3F5]">
                    {t.store.total}: {formatDzd(confirmation.totalDzd, language)} · {confirmation.customerWilaya}
                  </p>
                </div>
              ) : cart.length === 0 ? (
                <p className="text-center py-12 text-sm text-[#51606B] dark:text-[#93A4B2]">
                  {t.store.cartEmpty}
                </p>
              ) : (
                <>
                  <ul className="space-y-4">
                    {cart.map((item) => (
                      <li
                        key={`${item.productId}-${item.variantId}`}
                        className="flex gap-3 pb-4 border-b border-[#E2DFD5] dark:border-[#22323F]"
                      >
                        <GarmentArt
                          style={item.garmentStyle}
                          colorHex={item.colorHex}
                          imageUrl={item.imageUrl}
                          alt={item.name}
                          className="w-16 h-16 rounded-lg shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-[#0F1A24] dark:text-[#EFF3F5] truncate">
                            {item.name}
                          </p>
                          <p className="text-xs text-[#51606B] dark:text-[#93A4B2]">{item.variantLabel}</p>
                          <div className="mt-2 flex items-center justify-between">
                            <div className="inline-flex items-center border border-[#E2DFD5] dark:border-[#22323F] rounded-md">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() =>
                                  setCart((prev) =>
                                    prev
                                      .map((c) =>
                                        c.variantId === item.variantId
                                          ? { ...c, quantity: c.quantity - 1 }
                                          : c
                                      )
                                      .filter((c) => c.quantity > 0)
                                  )
                                }
                                className="p-1 text-[#51606B] cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2 text-xs font-mono-num">{item.quantity}</span>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() =>
                                  setCart((prev) =>
                                    prev.map((c) =>
                                      c.variantId === item.variantId
                                        ? { ...c, quantity: Math.min(c.maxStock, c.quantity + 1) }
                                        : c
                                    )
                                  )
                                }
                                className="p-1 text-[#51606B] cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            <span className="text-xs font-mono-num font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">
                              {formatDzd(item.unitPriceDzd * item.quantity, language)}
                            </span>
                            <button
                              type="button"
                              aria-label={`Remove ${item.name}`}
                              onClick={() =>
                                setCart((prev) => prev.filter((c) => c.variantId !== item.variantId))
                              }
                              className="text-[#51606B] hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {/* COD Checkout Form */}
                  <form id="cod-checkout-form" onSubmit={handleCheckout} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                        {t.store.fullName}
                      </label>
                      <input
                        required
                        value={checkoutName}
                        onChange={(e) => setCheckoutName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm text-[#0F1A24] dark:text-[#EFF3F5]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                        {t.store.phone}
                      </label>
                      <input
                        required
                        type="tel"
                        value={checkoutPhone}
                        onChange={(e) => setCheckoutPhone(e.target.value)}
                        placeholder="0550 12 34 56"
                        className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num text-[#0F1A24] dark:text-[#EFF3F5]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                          {t.store.wilaya}
                        </label>
                        <select
                          value={checkoutWilaya}
                          onChange={(e) => setCheckoutWilaya(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm text-[#0F1A24] dark:text-[#EFF3F5]"
                        >
                          {ALGERIAN_WILAYAS.map((w) => (
                            <option key={w.code} value={w.name}>
                              {w.code} — {w.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                          {t.store.commune}
                        </label>
                        <input
                          value={checkoutCommune}
                          onChange={(e) => setCheckoutCommune(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm text-[#0F1A24] dark:text-[#EFF3F5]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                        {t.store.address}
                      </label>
                      <input
                        required
                        value={checkoutAddress}
                        onChange={(e) => setCheckoutAddress(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm text-[#0F1A24] dark:text-[#EFF3F5]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#51606B] dark:text-[#93A4B2] mb-1">
                        {t.store.notes}
                      </label>
                      <input
                        value={checkoutNotes}
                        onChange={(e) => setCheckoutNotes(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm text-[#0F1A24] dark:text-[#EFF3F5]"
                      />
                    </div>
                  </form>
                </>
              )}
            </div>

            {cart.length > 0 && !confirmation && (
              <div className="p-6 border-t border-[#E2DFD5] dark:border-[#22323F] space-y-3 bg-[#F7F6F1]/60 dark:bg-[#0E171E]">
                <div className="flex justify-between text-xs text-[#51606B] dark:text-[#93A4B2]">
                  <span>{t.store.subtotal}</span>
                  <span className="font-mono-num">{formatDzd(cartSubtotal, language)}</span>
                </div>
                <div className="flex justify-between text-xs text-[#51606B] dark:text-[#93A4B2]">
                  <span>{t.store.deliveryFee} ({checkoutWilaya})</span>
                  <span className="font-mono-num">{formatDzd(deliveryFee, language)}</span>
                </div>
                <div className="flex justify-between text-base font-bold text-[#0F1A24] dark:text-[#EFF3F5]">
                  <span>{t.store.total}</span>
                  <span className="font-mono-num">{formatDzd(cartTotal, language)}</span>
                </div>
                <button
                  type="submit"
                  form="cod-checkout-form"
                  disabled={submitting}
                  className="w-full py-3 rounded-lg bg-[#0E5B4B] hover:bg-[#0A4639] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? t.auth.loading : t.store.confirmOrder}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Customer Order Tracking Modal */}
      {trackOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setTrackOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.store.trackTitle}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#0F1A24] dark:text-[#EFF3F5]">
                {t.store.trackTitle}
              </h2>
              <button
                type="button"
                onClick={() => setTrackOpen(false)}
                aria-label={t.nav.close}
                className="text-[#51606B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleTrack} className="space-y-3">
              <input
                required
                value={trackNum}
                onChange={(e) => setTrackNum(e.target.value)}
                placeholder={t.store.trackOrderNum}
                className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
              />
              <input
                required
                value={trackPhone}
                onChange={(e) => setTrackPhone(e.target.value)}
                placeholder={t.store.trackPhone}
                className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#0E5B4B] text-white text-sm font-semibold cursor-pointer"
              >
                {t.store.trackButton}
              </button>
            </form>
            {trackError && <p className="text-xs text-red-600 dark:text-red-400">{trackError}</p>}
            {trackResult && (
              <div className="pt-3 border-t border-[#E2DFD5] dark:border-[#22323F] space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="font-mono-num font-bold">{trackResult.orderNumber}</span>
                  <span className="font-semibold text-[#0E5B4B] dark:text-[#2DA387]">
                    {t.status[trackResult.status as keyof typeof t.status] ?? trackResult.status}
                  </span>
                </div>
                <p className="text-xs text-[#51606B] dark:text-[#93A4B2]">
                  {trackResult.wilaya} · {formatDzd(trackResult.totalDzd, language)}
                  {trackResult.carrier ? ` · ${trackResult.carrier}` : ''}
                </p>
                <ul className="mt-2 space-y-1.5 text-xs">
                  {trackResult.events.map((ev, i) => (
                    <li key={i} className="text-[#51606B] dark:text-[#93A4B2]">
                      <span className="font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">{ev.note}</span>
                      {' · '}
                      <span className="font-mono-num">{ev.eventDate.slice(0, 10)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
