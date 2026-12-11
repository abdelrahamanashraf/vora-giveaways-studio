import React, { useState } from 'react';
import {
  Check,
  Download,
  FileImage,
  Instagram,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  BrandConfig,
  FinishMode,
  ItemAdjustment,
  Lang,
  Product,
  ShortlistItem,
} from '../types';
import { FINISH_LABELS, UI_TEXT } from '../i18n';
import { api } from '../api';

interface ShortlistDrawerProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  brand: BrandConfig;
  products: Product[];
  shortlist: ShortlistItem[];
  globalFinish: FinishMode;
  adjustments: Record<string, ItemAdjustment>;
  isExporting: boolean;
  onUpdateQty: (productId: string, qty: number) => void;
  onRemoveItem: (productId: string) => void;
  onDownloadShortlistZip: () => void;
  onDownloadShortlistSheet: () => void;
}

export const ShortlistDrawer: React.FC<ShortlistDrawerProps> = ({
  open,
  onClose,
  lang,
  brand,
  products,
  shortlist,
  globalFinish,
  adjustments,
  isExporting,
  onUpdateQty,
  onRemoveItem,
  onDownloadShortlistZip,
  onDownloadShortlistSheet,
}) => {
  const t = UI_TEXT[lang];
  const [clientName, setClientName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [igCopied, setIgCopied] = useState(false);

  if (!open) return null;

  const selectedEntries = shortlist
    .map((s) => ({
      ...s,
      product: products.find((p) => p.id === s.productId),
    }))
    .filter((entry): entry is ShortlistItem & { product: Product } => Boolean(entry.product));

  // Per-item finish wins only when explicitly set; 'auto' falls back to the global finish
  const resolveFinish = (productId: string): FinishMode => {
    const itemFinish = adjustments[productId]?.finish;
    return itemFinish && itemFinish !== 'auto' ? itemFinish : globalFinish;
  };

  const buildMessage = () => {
    const lines: string[] = [];
    if (lang === 'ar') {
      lines.push(`مرحباً ${brand.name} ✨`);
      lines.push('أرغب في طلب عرض سعر للهدايا التالية باللوجو الخاص بنا:');
      lines.push('');
      selectedEntries.forEach((e, idx) => {
        const fin = resolveFinish(e.productId);
        lines.push(
          `${idx + 1}. ${e.product.nameAr} — الكمية: ${e.quantity} قطعة (${FINISH_LABELS[fin].ar})`
        );
      });
      if (clientName) lines.push(`\nالاسم: ${clientName}`);
      if (companyName) lines.push(`الشركة: ${companyName}`);
      if (phone) lines.push(`الهاتف: ${phone}`);
      if (notes) lines.push(`ملاحظات: ${notes}`);
    } else {
      lines.push(`Hello ${brand.name} ✨`);
      lines.push('I would like a custom quote for the following branded giveaways:');
      lines.push('');
      selectedEntries.forEach((e, idx) => {
        const fin = resolveFinish(e.productId);
        lines.push(
          `${idx + 1}. ${e.product.nameEn} — Qty: ${e.quantity} pcs (${FINISH_LABELS[fin].en})`
        );
      });
      if (clientName) lines.push(`\nName: ${clientName}`);
      if (companyName) lines.push(`Company: ${companyName}`);
      if (phone) lines.push(`Phone: ${phone}`);
      if (notes) lines.push(`Notes: ${notes}`);
    }
    return lines.join('\n');
  };

  // Fire-and-forget: never await before window.open, or iOS Safari's popup blocker blocks WhatsApp/IG
  const logQuote = (channel: 'whatsapp' | 'instagram') => {
    if (selectedEntries.length === 0) return;
    api
      .submitQuote({
        clientName,
        companyName,
        phone,
        channel,
        lang,
        notes,
        items: selectedEntries.map((e) => ({
          productId: e.productId,
          nameEn: e.product.nameEn,
          nameAr: e.product.nameAr,
          quantity: e.quantity,
          finish: resolveFinish(e.productId),
        })),
      })
      .catch(() => {
        // Never block conversion if logging fails
      });
  };

  const handleSendWhatsApp = () => {
    if (selectedEntries.length === 0 || sending) return;
    setSending(true);
    const msg = encodeURIComponent(buildMessage());
    const rawDigits = (brand.whatsappNumber || '201115385058').replace(/[^\d]/g, '');
    const cleanPhone = /^01[0125]\d{8}$/.test(rawDigits) ? `2${rawDigits}` : rawDigits;
    window.open(`https://wa.me/${cleanPhone}?text=${msg}`, '_blank', 'noopener,noreferrer');
    logQuote('whatsapp');
    setTimeout(() => setSending(false), 1200);
  };

  const handleSendInstagram = () => {
    if (selectedEntries.length === 0 || sending) return;
    setSending(true);
    const msg = buildMessage();
    navigator.clipboard
      ?.writeText(msg)
      .then(() => {
        setIgCopied(true);
        setTimeout(() => setIgCopied(false), 5000);
      })
      .catch(() => {});
    window.open(brand.instagramUrl, '_blank', 'noopener,noreferrer');
    logQuote('instagram');
    setTimeout(() => setSending(false), 1200);
  };

  return (
    <div
      onClick={onClose}
      className="vora-scrim fixed inset-0 z-50 flex justify-end backdrop-blur-sm"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-strong vora-border flex h-[100dvh] w-full flex-col border-s sm:max-w-md"
      >
        {/* Header */}
        <div className="vora-border flex items-start justify-between border-b p-5">
          <div>
            <h2 className="vora-text text-lg font-extrabold">{t.quoteBagTitle}</h2>
            <p className="vora-text-muted mt-0.5 text-xs">{t.quoteBagSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {selectedEntries.length === 0 ? (
            <div className="vora-subtle-surface vora-text-muted rounded-3xl border-dashed p-8 text-center text-sm">
              {t.emptyBag}
            </div>
          ) : (
            <>
              <div className="space-y-2.5">
                {selectedEntries.map(({ product, quantity }) => (
                  <div
                    key={product.id}
                    className="vora-subtle-surface flex items-center gap-3 rounded-2xl p-2.5"
                  >
                    <img
                      src={product.imageUrl}
                      alt={product.nameEn}
                      className="h-14 w-14 shrink-0 rounded-xl border border-black/5 bg-white object-contain p-1"
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className="vora-text truncate text-xs font-bold">
                        {lang === 'ar' ? product.nameAr : product.nameEn}
                      </h4>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="vora-text-muted text-[11px]">{t.quantity}:</span>
                        <div className="vora-border inline-flex items-center rounded-full border bg-[var(--vora-input-bg)]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(product.id, Math.max(10, quantity - 25))}
                            className="vora-text-soft px-2 py-0.5 hover:vora-text"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            value={quantity}
                            onChange={(e) =>
                              onUpdateQty(product.id, Math.max(1, Number(e.target.value) || 1))
                            }
                            className="vora-gold w-12 bg-transparent text-center text-xs font-bold outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => onUpdateQty(product.id, quantity + 25)}
                            className="vora-text-soft px-2 py-0.5 hover:vora-text"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(product.id)}
                      className="vora-text-muted rounded-full p-2 transition hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Shortlist Exports */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onDownloadShortlistZip}
                  className="liquid-pill flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-semibold disabled:opacity-50"
                >
                  <Download className="vora-gold h-3.5 w-3.5" />
                  <span>{t.downloadShortlistZip}</span>
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onDownloadShortlistSheet}
                  className="liquid-pill flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-semibold disabled:opacity-50"
                >
                  <FileImage className="vora-gold h-3.5 w-3.5" />
                  <span>{t.downloadSheet}</span>
                </button>
              </div>

              {/* Client Contact Details */}
              <div className="vora-border space-y-2.5 border-t pt-4">
                <input
                  type="text"
                  placeholder={t.clientName}
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="vora-input w-full rounded-2xl px-3.5 py-2.5 text-xs"
                />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder={t.companyName}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="vora-input w-full rounded-2xl px-3.5 py-2.5 text-xs"
                  />
                  <input
                    type="tel"
                    placeholder={t.phone}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="vora-input w-full rounded-2xl px-3.5 py-2.5 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  placeholder={t.notes}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="vora-input w-full resize-none rounded-2xl px-3.5 py-2.5 text-xs"
                />
              </div>

              {igCopied && (
                <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-200">
                  <Check className="h-4 w-4 shrink-0" />
                  <span>{t.copiedIgHint}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Conversion Buttons */}
        {selectedEntries.length > 0 && (
          <div className="vora-border pb-safe space-y-2 border-t p-4 sm:p-5">
            <button
              type="button"
              disabled={sending}
              onClick={handleSendWhatsApp}
              className="gold-shimmer-btn flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm disabled:opacity-60"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <MessageCircle className="h-4 w-4" />
              )}
              <span>{t.sendWhatsapp}</span>
            </button>

            <button
              type="button"
              disabled={sending}
              onClick={handleSendInstagram}
              className="liquid-pill flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-semibold"
            >
              <Instagram className="vora-gold h-4 w-4" />
              <span>{t.sendInstagram}</span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
