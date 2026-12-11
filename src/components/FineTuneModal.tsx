import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Columns2,
  Download,
  Move,
  RotateCcw,
  RotateCw,
  X,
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
import { FINISH_LABELS, UI_TEXT } from '../i18n';
import { renderProductMockup } from '../engine/mockupEngine';
import { FinishSwatch } from './UploadDock';

interface FineTuneModalProps {
  product: Product | null;
  lang: Lang;
  logo: ProcessedLogo | null;
  iconLogo: ProcessedLogo | null;
  globalFinish: FinishMode;
  fitPreset: FitPreset;
  autoRotate: boolean;
  adjustment: ItemAdjustment;
  isShortlisted: boolean;
  onChangeAdjustment: (productId: string, next: ItemAdjustment) => void;
  onResetAdjustment: (productId: string) => void;
  onToggleShortlist: (productId: string) => void;
  onDownloadPng: (product: Product) => void;
  onClose: () => void;
}

const FINISH_OPTIONS: FinishMode[] = [
  'auto',
  'original',
  'white',
  'silver',
  'gold',
  'embroidery',
  'deboss',
  'dark',
];

export const FineTuneModal: React.FC<FineTuneModalProps> = ({
  product,
  lang,
  logo,
  iconLogo,
  globalFinish,
  fitPreset,
  autoRotate,
  adjustment,
  isShortlisted,
  onChangeAdjustment,
  onResetAdjustment,
  onToggleShortlist,
  onDownloadPng,
  onClose,
}) => {
  const t = UI_TEXT[lang];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragState = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  }>({ active: false, startX: 0, startY: 0, origOffsetX: 0, origOffsetY: 0 });
  const [dragging, setDragging] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [splitRatio, setSplitRatio] = useState(0.5);

  useEffect(() => {
    if (!product || !canvasRef.current) return;
    renderProductMockup(canvasRef.current, product, logo, {
      iconLogo,
      globalFinish,
      fitPreset,
      autoRotate,
      adjustment,
      maxWidth: 1100,
      splitRatio: compareMode && logo ? splitRatio : null,
    }).catch(() => {});
  }, [product, logo, iconLogo, globalFinish, fitPreset, autoRotate, adjustment, compareMode, splitRatio]);

  // Keep latest onClose in a ref: the parent passes a new inline function on every render,
  // which previously re-ran this effect and kicked users out of Compare mode on every slider move.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const productId = product?.id ?? null;

  useEffect(() => {
    if (!productId) return;
    setCompareMode(false);
    setSplitRatio(0.5);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [productId]);

  if (!product) return null;

  const title = lang === 'ar' ? product.nameAr : product.nameEn;
  const subtitle = lang === 'ar' ? product.subtitleAr : product.subtitleEn;

  const update = (patch: Partial<ItemAdjustment>) => {
    onChangeAdjustment(product.id, { ...adjustment, ...patch });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!logo || compareMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragState.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: adjustment.offsetX,
      origOffsetY: adjustment.offsetY,
    };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragState.current.active || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = (e.clientX - dragState.current.startX) / Math.max(120, rect.width * 0.45);
    const dy = (e.clientY - dragState.current.startY) / Math.max(120, rect.height * 0.45);
    const nextX = Math.max(-0.42, Math.min(0.42, dragState.current.origOffsetX + dx));
    const nextY = Math.max(-0.42, Math.min(0.42, dragState.current.origOffsetY + dy));
    update({ offsetX: Number(nextX.toFixed(3)), offsetY: Number(nextY.toFixed(3)) });
  };

  const handlePointerUp = () => {
    dragState.current.active = false;
    setDragging(false);
  };

  return (
    <div
      onClick={onClose}
      className="vora-scrim fixed inset-0 z-50 flex items-end justify-center p-0 backdrop-blur-md sm:items-center sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-strong relative flex max-h-[95dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-[30px] sm:max-h-[92vh] sm:rounded-[34px] lg:flex-row"
      >
        {/* Mobile iOS sheet grabber */}
        <div className="flex justify-center bg-white pb-1 pt-2 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-slate-300" />
        </div>

        <button
          type="button"
          onClick={onClose}
          className="liquid-pill absolute end-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full sm:end-4 sm:top-4"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left: Live High-Res Interactive Canvas */}
        <div className="relative flex shrink-0 flex-col items-center justify-center bg-white px-4 pb-3 pt-2 sm:flex-1 sm:p-6">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`max-h-[36dvh] max-w-full touch-none rounded-2xl object-contain sm:max-h-[50vh] lg:max-h-[72vh] ${
              logo && !compareMode ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : ''
            }`}
          />

          {logo && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {compareMode ? (
                <div className="flex items-center gap-2.5 rounded-full bg-[#141C2C]/90 px-4 py-1.5 text-xs text-white">
                  <span className="text-[11px] font-semibold text-white/75">Blank</span>
                  <input
                    type="range"
                    min={0.05}
                    max={0.95}
                    step={0.01}
                    value={splitRatio}
                    onChange={(e) => setSplitRatio(Number(e.target.value))}
                    className="glass-slider w-32"
                  />
                  <span className="text-[11px] font-semibold text-[#F3D494]">Branded</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#141C2C]/85 px-3.5 py-1 text-xs font-medium text-white backdrop-blur-md">
                  <Move className="h-3.5 w-3.5 text-[#F3D494]" />
                  <span>{t.dragHint}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setCompareMode((c) => !c)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  compareMode
                    ? 'bg-[#C8923E] text-[#141C2C]'
                    : 'bg-[#141C2C]/10 text-[#141C2C] hover:bg-[#141C2C]/20'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span>{t.compareBeforeAfter}</span>
              </button>
            </div>
          )}
        </div>

        {/* Right: Liquid Glass Controls Panel */}
        <div className="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto p-4 sm:p-6 lg:w-[385px] lg:flex-none">
          <div className="space-y-4">
            <div className="pe-8">
              <p className="vora-gold text-[11px] font-bold uppercase tracking-widest">
                {t.adjustTitle}
              </p>
              <h2 className="vora-text mt-1 text-lg font-extrabold">{title}</h2>
              {subtitle && <p className="vora-text-muted mt-0.5 text-xs">{subtitle}</p>}
            </div>

            {!logo ? (
              <div className="vora-subtle-surface vora-text-soft rounded-2xl p-4 text-xs">
                {t.emptyLogoHint}
              </div>
            ) : (
              <>
                {/* Dual-Logo Switcher if Icon Mark is uploaded */}
                {iconLogo && (
                  <div className="space-y-1.5">
                    <label className="vora-text-soft text-xs font-semibold">
                      {t.logoSourceLabel}
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['auto', t.logoSourceAuto],
                          ['primary', t.logoSourcePrimary],
                          ['icon', t.logoSourceIcon],
                        ] as const
                      ).map(([choice, label]) => (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => update({ logoChoice: choice })}
                          className={`rounded-xl py-1.5 text-xs font-semibold ${
                            (adjustment.logoChoice || 'auto') === choice
                              ? 'liquid-pill-active'
                              : 'liquid-pill vora-text-soft'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Finish Pills */}
                <div className="space-y-1.5">
                  <label className="vora-text-soft text-xs font-semibold">
                    {t.finishLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FINISH_OPTIONS.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => update({ finish: f })}
                        className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                          adjustment.finish === f
                            ? 'liquid-pill-active'
                            : 'liquid-pill vora-text-soft'
                        }`}
                      >
                        <FinishSwatch finish={f} />
                        <span className="truncate">{FINISH_LABELS[f][lang]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Scale */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="vora-text-soft font-semibold">{t.scaleLabel}</span>
                    <span className="vora-gold font-mono font-bold">
                      {Math.round(adjustment.scale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={1.65}
                    step={0.02}
                    value={adjustment.scale}
                    onChange={(e) => update({ scale: Number(e.target.value) })}
                    className="glass-slider w-full"
                  />
                </div>

                {/* Rotation + Quick Rotate 90° */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="vora-text-soft font-semibold">{t.rotationLabel}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const next = ((adjustment.rotation + 90 + 180) % 360) - 180;
                          update({ rotation: next });
                        }}
                        className="liquid-pill flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                      >
                        <RotateCw className="vora-gold h-3 w-3" />
                        <span>{t.rotate90}</span>
                      </button>
                      <span className="vora-gold font-mono font-bold">
                        {adjustment.rotation}°
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={adjustment.rotation}
                    onChange={(e) => update({ rotation: Number(e.target.value) })}
                    className="glass-slider w-full"
                  />
                </div>

                {/* Opacity */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="vora-text-soft font-semibold">{t.opacityLabel}</span>
                    <span className="vora-gold font-mono font-bold">
                      {Math.round(adjustment.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.35}
                    max={1}
                    step={0.02}
                    value={adjustment.opacity}
                    onChange={(e) => update({ opacity: Number(e.target.value) })}
                    className="glass-slider w-full"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onResetAdjustment(product.id)}
                  disabled={
                    adjustment.offsetX === DEFAULT_ADJUSTMENT.offsetX &&
                    adjustment.offsetY === DEFAULT_ADJUSTMENT.offsetY &&
                    adjustment.scale === DEFAULT_ADJUSTMENT.scale &&
                    adjustment.rotation === DEFAULT_ADJUSTMENT.rotation &&
                    adjustment.opacity === DEFAULT_ADJUSTMENT.opacity &&
                    adjustment.finish === DEFAULT_ADJUSTMENT.finish &&
                    (adjustment.logoChoice || 'auto') === 'auto'
                  }
                  className="liquid-pill flex w-full items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.resetDefaults}</span>
                </button>
              </>
            )}
          </div>

          <div className="vora-border pb-safe mt-4 space-y-2 border-t pt-3.5 sm:mt-5 sm:space-y-2.5 sm:pb-0 sm:pt-4">
            <button
              type="button"
              onClick={() => onDownloadPng(product)}
              className="gold-shimmer-btn flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-sm"
            >
              <Download className="h-4 w-4" />
              <span>{t.downloadHighRes}</span>
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onToggleShortlist(product.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition ${
                  isShortlisted ? 'liquid-pill-active' : 'liquid-pill'
                }`}
              >
                <Bookmark className={`h-3.5 w-3.5 ${isShortlisted ? 'fill-current' : ''}`} />
                <span>{isShortlisted ? t.shortlisted : t.addToShortlist}</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="liquid-pill rounded-full px-5 py-2 text-xs font-semibold"
              >
                {t.done}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
