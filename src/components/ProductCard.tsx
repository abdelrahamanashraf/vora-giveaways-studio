import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  Download,
  Layers,
  SlidersHorizontal,
} from 'lucide-react';
import {
  DEFAULT_ADJUSTMENT,
  FinishMode,
  FitPreset,
  ItemAdjustment,
  Lang,
  ProcessedLogo,
  Product,
} from '../types';
import { CATEGORY_LABELS, UI_TEXT } from '../i18n';
import { evaluateProductLogoFit, renderProductMockup } from '../engine/mockupEngine';

interface ProductCardProps {
  product: Product;
  lang: Lang;
  logo: ProcessedLogo | null;
  iconLogo: ProcessedLogo | null;
  globalFinish: FinishMode;
  fitPreset: FitPreset;
  autoRotate: boolean;
  adjustment?: ItemAdjustment;
  isShortlisted: boolean;
  onToggleShortlist: (productId: string) => void;
  onOpenFineTune: (product: Product) => void;
  onDownloadPng: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  lang,
  logo,
  iconLogo,
  globalFinish,
  fitPreset,
  autoRotate,
  adjustment,
  isShortlisted,
  onToggleShortlist,
  onOpenFineTune,
  onDownloadPng,
}) => {
  const t = UI_TEXT[lang];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(false);

  const hasCustomAdjust =
    adjustment &&
    (adjustment.offsetX !== 0 ||
      adjustment.offsetY !== 0 ||
      adjustment.scale !== 1 ||
      adjustment.rotation !== 0 ||
      adjustment.opacity !== 1 ||
      adjustment.finish !== 'auto' ||
      (adjustment.logoChoice && adjustment.logoChoice !== 'auto'));

  const fitQuality = useMemo(
    () => evaluateProductLogoFit(product, logo, iconLogo, autoRotate),
    [product, logo, iconLogo, autoRotate]
  );

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setRendering(true);
    renderProductMockup(canvas, product, logo, {
      iconLogo,
      globalFinish,
      fitPreset,
      autoRotate,
      adjustment: adjustment || DEFAULT_ADJUSTMENT,
      maxWidth: 680,
    })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRendering(false);
      });
    return () => {
      cancelled = true;
    };
  }, [product, logo, iconLogo, globalFinish, fitPreset, autoRotate, adjustment]);

  const title = lang === 'ar' ? product.nameAr : product.nameEn;
  const subtitle = lang === 'ar' ? product.subtitleAr : product.subtitleEn;

  return (
    <article className="liquid-glass group relative flex flex-col overflow-hidden rounded-[22px] p-2 transition-all duration-300 hover:-translate-y-1 sm:rounded-[28px] sm:p-2.5">
      {/* Studio Image Canvas Area */}
      <div
        onClick={() => onOpenFineTune(product)}
        className="relative flex aspect-square cursor-pointer items-center justify-center overflow-hidden rounded-[17px] border border-black/[0.04] bg-white p-2 shadow-[inset_0_1px_4px_rgba(0,0,0,0.03)] sm:aspect-[4/3.6] sm:rounded-[22px] sm:p-2.5"
      >
        <canvas
          ref={canvasRef}
          className={`max-h-full max-w-full object-contain transition duration-300 group-hover:scale-[1.035] ${
            rendering && !logo ? 'opacity-85' : 'opacity-100'
          }`}
        />

        {/* Top-left badges */}
        <div className="pointer-events-none absolute start-1.5 top-1.5 flex flex-wrap gap-1 sm:start-2.5 sm:top-2.5 sm:gap-1.5">
          {product.zones.length > 1 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#141C2C]/85 px-2 py-0.5 text-[9px] font-semibold text-[#F5D89B] backdrop-blur-md sm:px-2.5 sm:py-1 sm:text-[10px]">
              <Layers className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
              <span>
                {product.zones.length}× <span className="hidden sm:inline">{t.multiZoneBadge}</span>
              </span>
            </span>
          )}
          {hasCustomAdjust && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur-md sm:px-2 sm:py-1 sm:text-[10px]">
              <Check className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
            </span>
          )}
          {logo && !hasCustomAdjust && fitQuality === 'tight' && (
            <span className="hidden items-center gap-1 rounded-full bg-amber-500/90 px-2 py-0.5 text-[10px] font-bold text-[#141C2C] backdrop-blur-md sm:inline-flex">
              <AlertCircle className="h-3 w-3" />
              <span>{t.tightFitHint}</span>
            </span>
          )}
        </div>

        {/* Top-right Shortlist quick bookmark */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleShortlist(product.id);
          }}
          className={`absolute end-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full shadow-md transition sm:end-2.5 sm:top-2.5 sm:h-9 sm:w-9 ${
            isShortlisted
              ? 'bg-gradient-to-br from-[#F3D494] to-[#C8923E] text-[#141C2C]'
              : 'bg-[#141C2C]/70 text-white backdrop-blur-md hover:bg-[#141C2C]'
          }`}
          title={isShortlisted ? t.shortlisted : t.addToShortlist}
        >
          <Bookmark className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${isShortlisted ? 'fill-current' : ''}`} />
        </button>

        {/* Subtle bottom-center hover prompt */}
        <div className="pointer-events-none absolute inset-x-0 bottom-2 hidden justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100 sm:flex">
          <span className="rounded-full bg-[#141C2C]/85 px-3.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
            {t.fineTune}
          </span>
        </div>
      </div>

      {/* Product Info + Liquid Glass Action Bar */}
      <div className="flex flex-1 flex-col justify-between px-1 pb-0.5 pt-2 sm:px-1.5 sm:pb-1 sm:pt-3">
        <div>
          <span className="vora-gold text-[9px] font-bold uppercase tracking-wider sm:text-[10px]">
            {CATEGORY_LABELS[product.category]?.[lang] || product.category}
          </span>
          <h3 className="vora-text mt-0.5 line-clamp-2 text-xs font-bold leading-snug sm:line-clamp-1 sm:text-[15px]">
            {title}
          </h3>
          {subtitle && (
            <p className="vora-text-muted mt-0.5 hidden line-clamp-1 text-xs sm:block">
              {subtitle}
            </p>
          )}
        </div>

        <div className="mt-2.5 flex items-center gap-1.5 sm:mt-3">
          <button
            type="button"
            onClick={() => onOpenFineTune(product)}
            className="liquid-pill flex flex-1 items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-semibold sm:gap-1.5 sm:py-2 sm:text-xs"
          >
            <SlidersHorizontal className="vora-gold h-3 w-3 sm:h-3.5 sm:w-3.5" />
            <span>{t.fineTune}</span>
          </button>

          <button
            type="button"
            onClick={() => onDownloadPng(product)}
            className="liquid-pill flex h-7 w-7 shrink-0 items-center justify-center gap-1 rounded-full text-xs font-semibold sm:h-auto sm:w-auto sm:px-3 sm:py-2"
            title={t.downloadHighRes}
          >
            <Download className="vora-gold h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.downloadPng}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleShortlist(product.id)}
            className={`hidden items-center justify-center gap-1 rounded-full px-3 py-2 text-xs font-semibold transition sm:flex ${
              isShortlisted ? 'gold-shimmer-btn' : 'liquid-pill'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isShortlisted ? 'fill-current' : ''}`} />
            <span className="hidden xl:inline">
              {isShortlisted ? t.shortlisted : t.addToShortlist}
            </span>
          </button>
        </div>
      </div>
    </article>
  );
};
