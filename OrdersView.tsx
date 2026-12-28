import { useMemo, useState } from 'react';
import { Download, Plus, Search, X } from 'lucide-react';
import type { Translations } from '../../i18n/translations';
import { ApiError, apiRequest } from '../../lib/api';
import { canTransitionOrderStatus, escapeCsvCell, formatDzd } from '../../lib/commerce';
import { ALGERIAN_WILAYAS, CARRIERS, getWilayaDefaultFee } from '../../lib/wilayas';
import type { Language, Order, OrderSource, OrderStatus, Product } from '../../types';

interface OrdersViewProps {
  t: Translations;
  language: Language;
  orders: Order[];
  products: Product[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const STATUS_TABS: Array<'all' | OrderStatus> = [
  'all',
  'to_confirm',
  'confirmed',
  'preparing',
  'shipped',
  'delivered',
  'returned',
  'cancelled',
];

export function OrdersView({
  t,
  language,
  orders,
  products,
  onRefresh,
  onToast,
}: OrdersViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [newOrderOpen, setNewOrderOpen] = useState(false);

  // Order detail edit fields
  const [editStatus, setEditStatus] = useState<OrderStatus>('to_confirm');
  const [editCarrier, setEditCarrier] = useState('');
  const [editTracking, setEditTracking] = useState('');
  const [editSellerShipping, setEditSellerShipping] = useState('');
  const [editReturnReason, setEditReturnReason] = useState('');
  const [editNote, setEditNote] = useState('');
  const [updating, setUpdating] = useState(false);

  // Manual New Order form
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cWilaya, setCWilaya] = useState('Alger');
  const [cCommune, setCCommune] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cSource, setCSource] = useState<OrderSource>('instagram');
  const [cProductId, setCProductId] = useState('');
  const [cItemName, setCItemName] = useState('');
  const [cVariant, setCVariant] = useState('');
  const [cQty, setCQty] = useState('1');
  const [cPrice, setCPrice] = useState('4900');
  const [cDiscount, setCDiscount] = useState('0');
  const [cNotes, setCNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const sOk = statusFilter === 'all' || o.status === statusFilter;
      const qOk =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.customerWilaya.toLowerCase().includes(q);
      return sOk && qOk;
    });
  }, [orders, statusFilter, search]);

  function openDetail(o: Order) {
    setSelectedOrder(o);
    setEditStatus(o.status);
    setEditCarrier(o.carrier);
    setEditTracking(o.trackingCode);
    setEditSellerShipping(o.sellerShippingCostDzd === null ? '' : String(o.sellerShippingCostDzd));
    setEditReturnReason(o.returnReason);
    setEditNote('');
  }

  async function handleUpdateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrder) return;
    setUpdating(true);
    try {
      const res = await apiRequest<{ order: Order }>(`/api/orders/${selectedOrder.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: editStatus,
          carrier: editCarrier,
          trackingCode: editTracking,
          sellerShippingCostDzd:
            editSellerShipping.trim() === '' ? null : Math.max(0, Number(editSellerShipping) || 0),
          returnReason: editReturnReason,
          eventNote: editNote.trim() || undefined,
        }),
      });
      await onRefresh();
      setSelectedOrder(res.order);
      setEditNote('');
      onToast('success', `${res.order.orderNumber} updated.`);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : 'Update failed.');
    } finally {
      setUpdating(false);
    }
  }

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    setUpdating(true);
    try {
      const prod = products.find((p) => p.id === cProductId);
      await apiRequest('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName: cName,
          customerPhone: cPhone,
          customerWilaya: cWilaya,
          customerCommune: cCommune,
          customerAddress: cAddress,
          source: cSource,
          discountDzd: Math.max(0, Number(cDiscount) || 0),
          deliveryFeeDzd: getWilayaDefaultFee(cWilaya),
          notes: cNotes,
          items: [
            {
              productId: prod?.id ?? null,
              productVariantId: prod?.variants[0]?.id ?? null,
              productNameSnapshot: prod?.name || cItemName || 'Custom item',
              variantLabelSnapshot: cVariant,
              quantity: Math.max(1, Number(cQty) || 1),
              unitSalePriceDzd: Math.max(0, Number(cPrice) || 0),
            },
          ],
        }),
      });
      await onRefresh();
      setNewOrderOpen(false);
      setCName('');
      setCPhone('');
      setCAddress('');
      setCCommune('');
      setCNotes('');
      onToast('success', 'Order created.');
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : 'Could not create order.');
    } finally {
      setUpdating(false);
    }
  }

  function exportCsv() {
    const header = [
      'Order',
      'Date',
      'Customer',
      'Phone',
      'Wilaya',
      'Source',
      'Order Status',
      'Payment Status',
      'Delivery Status',
      'Total DZD',
    ];
    const rows = filtered.map((o) => [
      o.orderNumber,
      o.createdAt.slice(0, 10),
      o.customerName,
      o.customerPhone,
      o.customerWilaya,
      o.source,
      o.status,
      o.paymentStatus,
      o.deliveryStatus,
      o.totalDzd,
    ]);
    const csv = [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tojjar-orders.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0F1A24] dark:text-[#EFF3F5] tracking-tight">
            {t.dash.orders.title}
          </h1>
          <p className="mt-1 text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.orders.subtitle}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.dash.orders.exportCsv}</span>
          </button>
          <button
            type="button"
            onClick={() => setNewOrderOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0E5B4B] hover:bg-[#0A4639] dark:bg-[#2DA387] dark:hover:bg-[#38B899] text-white dark:text-[#0B1218] text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.dash.orders.newBtn}</span>
          </button>
        </div>
      </div>

      {/* Search + Status Segmented Filter */}
      <div className="space-y-3">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-[#51606B] absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.dash.orders.search}
            aria-label={t.dash.orders.search}
            className="w-full ps-9 pe-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {STATUS_TABS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                statusFilter === st
                  ? 'bg-[#0E5B4B] text-white dark:bg-[#2DA387] dark:text-[#0B1218]'
                  : 'bg-white dark:bg-[#121C24] border border-[#E2DFD5] dark:border-[#22323F] text-[#51606B] dark:text-[#93A4B2]'
              }`}
            >
              {st === 'all' ? t.dash.orders.allStatuses : t.status[st]}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Table (Desktop) & Cards (Mobile) */}
      <div className="rounded-xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] overflow-hidden">
        {filtered.length === 0 ? (
          <p className="py-14 text-center text-sm text-[#51606B] dark:text-[#93A4B2]">{t.dash.orders.empty}</p>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F7F6F1]/70 dark:bg-[#0E171E] text-xs text-[#51606B] dark:text-[#93A4B2]">
                  <tr>
                    <th className="text-start font-semibold px-5 py-3">{t.dash.orders.orderId}</th>
                    <th className="text-start font-semibold px-4 py-3">{t.dash.orders.customer}</th>
                    <th className="text-start font-semibold px-4 py-3">{t.dash.orders.source}</th>
                    <th className="text-start font-semibold px-4 py-3">{t.dash.orders.orderStatus}</th>
                    <th className="text-start font-semibold px-4 py-3">{t.dash.orders.paymentStatus}</th>
                    <th className="text-start font-semibold px-4 py-3">{t.dash.orders.deliveryStatus}</th>
                    <th className="text-end font-semibold px-5 py-3">{t.dash.orders.total}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DFD5] dark:divide-[#22323F]">
                  {filtered.map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => openDetail(o)}
                      className="hover:bg-[#F7F6F1]/60 dark:hover:bg-[#182530]/60 cursor-pointer"
                    >
                      <td className="px-5 py-3.5">
                        <span className="font-mono-num font-bold text-[#0F1A24] dark:text-[#EFF3F5] block">
                          {o.orderNumber}
                        </span>
                        <span className="text-[11px] font-mono-num text-[#51606B] dark:text-[#93A4B2]">
                          {o.createdAt.slice(0, 10)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-medium text-[#0F1A24] dark:text-[#EFF3F5] block">
                          {o.customerName}
                        </span>
                        <span className="text-xs text-[#51606B] dark:text-[#93A4B2]">
                          {o.customerWilaya} · {o.customerPhone}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#51606B] dark:text-[#93A4B2]">
                        {t.sources[o.source]}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-[#0E5B4B] dark:text-[#2DA387]">
                        {t.status[o.status]}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#51606B] dark:text-[#93A4B2]">
                        {t.payment[o.paymentStatus]}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#51606B] dark:text-[#93A4B2]">
                        {t.delivery[o.deliveryStatus]}
                      </td>
                      <td className="px-5 py-3.5 text-end font-mono-num font-bold text-[#0F1A24] dark:text-[#EFF3F5]">
                        {formatDzd(o.totalDzd, language)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Layout */}
            <div className="md:hidden divide-y divide-[#E2DFD5] dark:divide-[#22323F]">
              {filtered.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => openDetail(o)}
                  className="w-full p-4 text-start space-y-2 hover:bg-[#F7F6F1]/50 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num font-bold text-sm">{o.orderNumber}</span>
                    <span className="font-mono-num font-bold text-sm text-[#0E5B4B] dark:text-[#2DA387]">
                      {formatDzd(o.totalDzd, language)}
                    </span>
                  </div>
                  <p className="text-sm font-medium">{o.customerName} · {o.customerWilaya}</p>
                  <p className="text-xs text-[#51606B] dark:text-[#93A4B2]">
                    {t.status[o.status]} · {t.payment[o.paymentStatus]} · {t.sources[o.source]}
                  </p>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Order Detail Slide-over Drawer */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex justify-end animate-fade-in"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.dash.orders.details}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg h-full bg-white dark:bg-[#121C24] border-s border-[#E2DFD5] dark:border-[#22323F] flex flex-col"
          >
            <div className="px-6 py-4 border-b border-[#E2DFD5] dark:border-[#22323F] flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-lg text-[#0F1A24] dark:text-[#EFF3F5] font-mono-num">
                  {selectedOrder.orderNumber}
                </h2>
                <p className="text-xs text-[#51606B] dark:text-[#93A4B2]">
                  {selectedOrder.customerName} · {selectedOrder.customerPhone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label={t.nav.close}
                className="text-[#51606B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="text-sm space-y-1">
                <p className="font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">
                  {selectedOrder.customerWilaya}
                  {selectedOrder.customerCommune ? `, ${selectedOrder.customerCommune}` : ''}
                </p>
                {selectedOrder.customerAddress && (
                  <p className="text-xs text-[#51606B] dark:text-[#93A4B2]">{selectedOrder.customerAddress}</p>
                )}
                <p className="text-xs text-[#51606B] dark:text-[#93A4B2]">
                  {t.dash.orders.source}: {t.sources[selectedOrder.source]} · {t.dash.orders.paymentStatus}: {t.payment[selectedOrder.paymentStatus]} · {t.dash.orders.deliveryStatus}: {t.delivery[selectedOrder.deliveryStatus]}
                </p>
              </div>

              <div className="border-t border-[#E2DFD5] dark:border-[#22323F] pt-4 space-y-2">
                <h3 className="text-xs font-bold text-[#51606B] dark:text-[#93A4B2]">{t.dash.orders.items}</h3>
                {selectedOrder.items.map((item) => (
                  <div key={item.id} className="flex justify-between text-sm">
                    <span>
                      {item.quantity}× {item.productNameSnapshot}
                      {item.variantLabelSnapshot ? ` (${item.variantLabelSnapshot})` : ''}
                    </span>
                    <span className="font-mono-num font-semibold">
                      {formatDzd(item.quantity * item.unitSalePriceDzd, language)}
                    </span>
                  </div>
                ))}
                <div className="pt-2 border-t border-[#E2DFD5] dark:border-[#22323F] flex justify-between font-bold text-sm">
                  <span>{t.dash.orders.total}</span>
                  <span className="font-mono-num text-[#0E5B4B] dark:text-[#2DA387]">
                    {formatDzd(selectedOrder.totalDzd, language)}
                  </span>
                </div>
              </div>

              {/* Status & Delivery Update Form */}
              <form onSubmit={handleUpdateOrder} className="border-t border-[#E2DFD5] dark:border-[#22323F] pt-4 space-y-3">
                <h3 className="text-xs font-bold text-[#51606B] dark:text-[#93A4B2]">{t.dash.orders.updateStatus}</h3>
                <div>
                  <label className="block text-xs text-[#51606B] mb-1">{t.dash.orders.orderStatus}</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm"
                  >
                    {(['draft', 'to_confirm', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled', 'returned'] as OrderStatus[])
                      .filter((st) => st === selectedOrder.status || canTransitionOrderStatus(selectedOrder.status, st))
                      .map((st) => (
                        <option key={st} value={st}>
                          {t.status[st]}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#51606B] mb-1">{t.dash.orders.carrier}</label>
                    <input
                      list="carriers-list"
                      value={editCarrier}
                      onChange={(e) => setEditCarrier(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                    />
                    <datalist id="carriers-list">
                      {CARRIERS.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs text-[#51606B] mb-1">{t.dash.orders.tracking}</label>
                    <input
                      value={editTracking}
                      onChange={(e) => setEditTracking(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[#51606B] mb-1">{t.dash.orders.sellerShipping}</label>
                  <input
                    type="number"
                    min="0"
                    value={editSellerShipping}
                    onChange={(e) => setEditSellerShipping(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num"
                  />
                </div>
                {(editStatus === 'returned' || editStatus === 'cancelled') && (
                  <div>
                    <label className="block text-xs text-[#51606B] mb-1">{t.dash.orders.returnReason}</label>
                    <input
                      value={editReturnReason}
                      onChange={(e) => setEditReturnReason(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm"
                    />
                  </div>
                )}
                <input
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Optional timeline note..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-xs"
                />
                <button
                  type="submit"
                  disabled={updating}
                  className="w-full py-2.5 rounded-lg bg-[#0E5B4B] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {t.dash.orders.updateStatus}
                </button>
              </form>

              {/* Timeline */}
              <div className="border-t border-[#E2DFD5] dark:border-[#22323F] pt-4 space-y-3">
                <h3 className="text-xs font-bold text-[#51606B] dark:text-[#93A4B2]">{t.dash.orders.timeline}</h3>
                <ul className="space-y-2.5 text-xs">
                  {selectedOrder.deliveryEvents.map((ev) => (
                    <li key={ev.id} className="pb-2 border-b border-[#E2DFD5]/60 dark:border-[#22323F]/60">
                      <p className="font-semibold text-[#0F1A24] dark:text-[#EFF3F5]">{ev.note}</p>
                      <p className="font-mono-num text-[#51606B] dark:text-[#93A4B2]">
                        {ev.eventDate.slice(0, 16).replace('T', ' ')}
                        {ev.carrier ? ` · ${ev.carrier}` : ''}
                        {ev.trackingCode ? ` · ${ev.trackingCode}` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual New Order Modal */}
      {newOrderOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setNewOrderOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.dash.orders.newBtn}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#E2DFD5] dark:border-[#22323F]">
              <h2 className="font-display font-bold text-lg text-[#0F1A24] dark:text-[#EFF3F5]">
                {t.dash.orders.newBtn}
              </h2>
              <button
                type="button"
                onClick={() => setNewOrderOpen(false)}
                aria-label={t.nav.close}
                className="text-[#51606B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateOrder} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.store.fullName} *</label>
                  <input required value={cName} onChange={(e) => setCName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.store.phone} *</label>
                  <input required value={cPhone} onChange={(e) => setCPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.store.wilaya}</label>
                  <select value={cWilaya} onChange={(e) => setCWilaya(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm">
                    {ALGERIAN_WILAYAS.map((w) => (
                      <option key={w.code} value={w.name}>{w.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51606B] mb-1">{t.dash.orders.source}</label>
                  <select value={cSource} onChange={(e) => setCSource(e.target.value as OrderSource)} className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm">
                    <option value="instagram">Instagram</option>
                    <option value="facebook">Facebook</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="manual">Manual</option>
                  </select>
                </div>
              </div>
              <input value={cCommune} onChange={(e) => setCCommune(e.target.value)} placeholder={t.store.commune} className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm" />
              <input value={cAddress} onChange={(e) => setCAddress(e.target.value)} placeholder={t.store.address} className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm" />
              <select
                value={cProductId}
                onChange={(e) => {
                  setCProductId(e.target.value);
                  const prod = products.find((p) => p.id === e.target.value);
                  if (prod) {
                    setCItemName(prod.name);
                    setCPrice(String(prod.salePriceDzd));
                    if (prod.variants[0]) setCVariant(`${prod.variants[0].size} / ${prod.variants[0].color}`);
                  }
                }}
                className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-white dark:bg-[#121C24] text-sm"
              >
                <option value="">— Custom item —</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({formatDzd(p.salePriceDzd, language)})</option>
                ))}
              </select>
              {!cProductId && (
                <input required value={cItemName} onChange={(e) => setCItemName(e.target.value)} placeholder={t.dash.products.name} className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm" />
              )}
              <div className="grid grid-cols-3 gap-3">
                <input type="number" min="1" value={cQty} onChange={(e) => setCQty(e.target.value)} placeholder={t.store.quantity} className="px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num" />
                <input type="number" min="0" value={cPrice} onChange={(e) => setCPrice(e.target.value)} placeholder={t.dash.products.salePrice} className="px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num" />
                <input type="number" min="0" value={cDiscount} onChange={(e) => setCDiscount(e.target.value)} placeholder={t.dash.orders.discount} className="px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm font-mono-num" />
              </div>
              <input value={cNotes} onChange={(e) => setCNotes(e.target.value)} placeholder={t.store.notes} className="w-full px-3 py-2 rounded-lg border border-[#E2DFD5] dark:border-[#22323F] bg-transparent text-sm" />
              <button
                type="submit"
                disabled={updating}
                className="w-full py-2.5 rounded-lg bg-[#0E5B4B] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {t.dash.orders.saveOrder}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
