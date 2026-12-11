import React, { useEffect, useRef, useState } from 'react';
import {
  Crop,
  Droplet,
  Palette,
  RotateCcw,
  Sparkles,
  Tag,
  Undo2,
  X,
} from 'lucide-react';
import {
  BadgeBacking,
  CropRect,
  Lang,
  LogoMaskShape,
  LogoPrepSettings,
  ProcessedLogo,
} from '../types';
import { UI_TEXT } from '../i18n';
import { loadImageElement } from '../engine/logoProcessor';

interface LogoStudioModalProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  rawLogoSrc: string | null;
  processedLogo: ProcessedLogo | null;
  prep: LogoPrepSettings;
  onChangePrep: (next: LogoPrepSettings) => void;
}

type StudioTab = 'bg' | 'crop' | 'colors' | 'badge';

const QUICK_SWAP_COLORS = [
  { label: 'White', hex: '#ffffff' },
  { label: 'VORA Gold', hex: '#e4b86b' },
  { label: 'Silver', hex: '#cbd5e1' },
  { label: 'Navy', hex: '#091933' },
  { label: 'Charcoal', hex: '#141c2c' },
];

export const LogoStudioModal: React.FC<LogoStudioModalProps> = ({
  open,
  onClose,
  lang,
  rawLogoSrc,
  processedLogo,
  prep,
  onChangePrep,
}) => {
  const t = UI_TEXT[lang];
  const [tab, setTab] = useState<StudioTab>('bg');
  const [selectedColorHex, setSelectedColorHex] = useState<string | null>(null);
  const eyeCanvasRef = useRef<HTMLCanvasElement>(null);
  const cropStageRef = useRef<HTMLDivElement>(null);
  const cropDrag = useRef<{
    mode: 'move' | 'tl' | 'tr' | 'br' | 'bl' | null;
    startX: number;
    startY: number;
    orig: CropRect;
  }>({ mode: null, startX: 0, startY: 0, orig: prep.crop });

  // Draw raw image onto Eyedropper canvas whenever tab === 'bg'
  useEffect(() => {
    if (!open || tab !== 'bg' || !rawLogoSrc || !eyeCanvasRef.current) return;
    let cancelled = false;
    loadImageElement(rawLogoSrc)
      .then((img) => {
        if (cancelled || !eyeCanvasRef.current) return;
        const canvas = eyeCanvasRef.current;
        const maxD = 520;
        const scale = Math.min(1, maxD / Math.max(img.naturalWidth || 400, img.naturalHeight || 400));
        canvas.width = Math.max(1, Math.round((img.naturalWidth || 400) * scale));
        canvas.height = Math.max(1, Math.round((img.naturalHeight || 400) * scale));
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, tab, rawLogoSrc]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open || !rawLogoSrc) return null;

  const update = (patch: Partial<LogoPrepSettings>) => onChangePrep({ ...prep, ...patch });

  // Eyedropper pixel pick
  const handleEyedropperClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = eyeCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width);
    const y = Math.floor(((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const px = ctx.getImageData(
      Math.max(0, Math.min(canvas.width - 1, x)),
      Math.max(0, Math.min(canvas.height - 1, y)),
      1,
      1
    ).data;
    if (px[3] < 20) return;
    update({
      eyedropperColors: [...prep.eyedropperColors, { r: px[0], g: px[1], b: px[2] }],
    });
  };

  // Crop drag logic
  const startCropDrag = (
    e: React.PointerEvent,
    mode: 'move' | 'tl' | 'tr' | 'br' | 'bl'
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    cropDrag.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      orig: { ...prep.crop },
    };
  };

  const handleCropMove = (e: React.PointerEvent) => {
    if (!cropDrag.current.mode || !cropStageRef.current) return;
    const rect = cropStageRef.current.getBoundingClientRect();
    const dx = (e.clientX - cropDrag.current.startX) / Math.max(1, rect.width);
    const dy = (e.clientY - cropDrag.current.startY) / Math.max(1, rect.height);
    const o = cropDrag.current.orig;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const MIN = 0.15;

    let next: CropRect = { ...o };
    if (cropDrag.current.mode === 'move') {
      next.x = clamp(o.x + dx, 0, 1 - o.w);
      next.y = clamp(o.y + dy, 0, 1 - o.h);
    } else if (cropDrag.current.mode === 'tl') {
      const nx = clamp(o.x + dx, 0, o.x + o.w - MIN);
      const ny = clamp(o.y + dy, 0, o.y + o.h - MIN);
      next = { x: nx, y: ny, w: o.x + o.w - nx, h: o.y + o.h - ny };
    } else if (cropDrag.current.mode === 'tr') {
      const ny = clamp(o.y + dy, 0, o.y + o.h - MIN);
      const nw = clamp(o.w + dx, MIN, 1 - o.x);
      next = { x: o.x, y: ny, w: nw, h: o.y + o.h - ny };
    } else if (cropDrag.current.mode === 'br') {
      next = {
        x: o.x,
        y: o.y,
        w: clamp(o.w + dx, MIN, 1 - o.x),
        h: clamp(o.h + dy, MIN, 1 - o.y),
      };
    } else if (cropDrag.current.mode === 'bl') {
      const nx = clamp(o.x + dx, 0, o.x + o.w - MIN);
      const nh = clamp(o.h + dy, MIN, 1 - o.y);
      next = { x: nx, y: o.y, w: o.x + o.w - nx, h: nh };
    }

    update({
      crop: {
        x: Number(next.x.toFixed(4)),
        y: Number(next.y.toFixed(4)),
        w: Number(next.w.toFixed(4)),
        h: Number(next.h.toFixed(4)),
      },
    });
  };

  const handleCropUp = () => {
    cropDrag.current.mode = null;
  };

  const darkPreviewUrl = processedLogo?.variants.smartOnDark.toDataURL('image/png');
  const lightPreviewUrl = processedLogo?.variants.smartOnLight.toDataURL('image/png');
  const dominantColors = processedLogo?.dominantColors || [];
  const activeSwatch =
    selectedColorHex && dominantColors.some((c) => c.hex === selectedColorHex)
      ? selectedColorHex
      : dominantColors[0]?.hex || null;

  return (
    <div
      onClick={onClose}
      className="vora-scrim fixed inset-0 z-50 flex items-end justify-center p-0 backdrop-blur-md sm:items-center sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-strong flex max-h-[95dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[30px] sm:max-h-[93vh] sm:rounded-[34px]"
      >
        {/* Mobile grabber */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-slate-400/40" />
        </div>

        {/* Header */}
        <div className="vora-border flex items-start justify-between gap-2 border-b px-4 py-3 sm:px-6 sm:py-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="vora-gold h-4 w-4 shrink-0" />
              <h2 className="vora-text text-base font-extrabold sm:text-lg">
                {t.studioModalTitle}
              </h2>
            </div>
            <p className="vora-text-muted mt-0.5 text-[11px] sm:text-xs">{t.studioModalDesc}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="liquid-pill flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Bar (horizontal scrollable pill rail on mobile) */}
        <div className="no-scrollbar vora-border flex items-center gap-1.5 overflow-x-auto border-b px-4 py-2.5 sm:flex-wrap sm:px-6 sm:py-3">
          {(
            [
              ['bg', Droplet, t.tabBg],
              ['crop', Crop, t.tabCrop],
              ['colors', Palette, t.tabColors],
              ['badge', Tag, t.tabBadge],
            ] as const
          ).map(([key, Icon, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === key ? 'liquid-pill-active' : 'liquid-pill vora-text-soft'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Main Studio Body */}
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 sm:gap-5 sm:p-6 md:grid-cols-[1fr_290px]">
          {/* Left Interactive Editor Area */}
          <div className="space-y-4">
            {tab === 'bg' && (
              <div className="space-y-3">
                <p className="vora-text-soft text-xs">{t.eyedropperHint}</p>
                <div className="logo-checker-bg vora-border flex min-h-[260px] items-center justify-center rounded-2xl border p-4">
                  <canvas
                    ref={eyeCanvasRef}
                    onClick={handleEyedropperClick}
                    className="max-h-[300px] max-w-full cursor-crosshair rounded-lg object-contain shadow-sm"
                  />
                </div>

                <div className="vora-subtle-surface flex flex-wrap items-center gap-4 rounded-2xl p-3.5 text-xs">
                  <label className="vora-text flex cursor-pointer items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={prep.removeBackground}
                      onChange={(e) => update({ removeBackground: e.target.checked })}
                      className="h-4 w-4 accent-[#C8923E]"
                    />
                    <span>{t.removeBgLabel}</span>
                  </label>

                  <label className="vora-text flex cursor-pointer items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={prep.removeEnclosedHoles}
                      onChange={(e) => update({ removeEnclosedHoles: e.target.checked })}
                      className="h-4 w-4 accent-[#C8923E]"
                    />
                    <span>{t.removeHolesLabel}</span>
                  </label>

                  <div className="flex flex-1 items-center gap-2 min-w-[160px]">
                    <span className="vora-text-muted">{t.bgTolerance}</span>
                    <input
                      type="range"
                      min={12}
                      max={85}
                      value={prep.tolerance}
                      onChange={(e) => update({ tolerance: Number(e.target.value) })}
                      className="glass-slider flex-1"
                    />
                  </div>
                </div>

                {prep.eyedropperColors.length > 0 && (
                  <div className="vora-subtle-surface flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="vora-text-muted font-semibold">{t.pickedColors}:</span>
                      {prep.eyedropperColors.map((c, idx) => (
                        <span
                          key={idx}
                          className="h-5 w-5 rounded-full border border-black/20 shadow-xs"
                          style={{ backgroundColor: `rgb(${c.r}, ${c.g}, ${c.b})` }}
                        />
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          update({ eyedropperColors: prep.eyedropperColors.slice(0, -1) })
                        }
                        className="liquid-pill flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                      >
                        <Undo2 className="h-3 w-3" />
                        <span>{t.undoColor}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => update({ eyedropperColors: [] })}
                        className="liquid-pill rounded-full px-2.5 py-1 text-[11px] font-semibold text-rose-500"
                      >
                        {t.clearColors}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'crop' && (
              <div className="space-y-3">
                <p className="vora-text-soft text-xs">{t.cropHint}</p>
                <div className="logo-checker-bg vora-border flex min-h-[260px] items-center justify-center rounded-2xl border p-4">
                  <div
                    ref={cropStageRef}
                    onPointerMove={handleCropMove}
                    onPointerUp={handleCropUp}
                    onPointerCancel={handleCropUp}
                    className="relative inline-block max-h-[300px] select-none touch-none"
                  >
                    <img
                      src={rawLogoSrc}
                      alt="Crop"
                      draggable={false}
                      className="block max-h-[300px] w-auto max-w-full rounded-lg"
                    />
                    {/* Crop box */}
                    <div
                      onPointerDown={(e) => startCropDrag(e, 'move')}
                      style={{
                        left: `${prep.crop.x * 100}%`,
                        top: `${prep.crop.y * 100}%`,
                        width: `${prep.crop.w * 100}%`,
                        height: `${prep.crop.h * 100}%`,
                      }}
                      className="absolute cursor-move border-2 border-[#E4B86B] bg-[#E4B86B]/10 shadow-[0_0_0_9999px_rgba(15,20,30,0.45)]"
                    >
                      {(
                        [
                          ['tl', '-start-3 -top-3 sm:-start-2 sm:-top-2 cursor-nwse-resize'],
                          ['tr', '-end-3 -top-3 sm:-end-2 sm:-top-2 cursor-nesw-resize'],
                          ['br', '-end-3 -bottom-3 sm:-end-2 sm:-bottom-2 cursor-nwse-resize'],
                          ['bl', '-start-3 -bottom-3 sm:-start-2 sm:-bottom-2 cursor-nesw-resize'],
                        ] as const
                      ).map(([corner, pos]) => (
                        <div
                          key={corner}
                          onPointerDown={(e) => startCropDrag(e, corner)}
                          className={`absolute ${pos} h-6 w-6 rounded-full border-2 border-[#141C2C] bg-[#F3D494] shadow sm:h-4 sm:w-4`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="vora-text-muted text-xs font-semibold">
                      {t.maskShapeLabel}:
                    </span>
                    {(
                      [
                        ['none', t.maskNone],
                        ['rounded', t.maskRounded],
                        ['circle', t.maskCircle],
                      ] as Array<[LogoMaskShape, string]>
                    ).map(([shape, label]) => (
                      <button
                        key={shape}
                        type="button"
                        onClick={() => update({ maskShape: shape })}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          prep.maskShape === shape
                            ? 'liquid-pill-active'
                            : 'liquid-pill vora-text-soft'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => update({ crop: { x: 0, y: 0, w: 1, h: 1 }, maskShape: 'none' })}
                    className="liquid-pill flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{t.resetCrop}</span>
                  </button>
                </div>
              </div>
            )}

            {tab === 'colors' && (
              <div className="space-y-4">
                <p className="vora-text-soft text-xs">{t.colorSwapHint}</p>

                {dominantColors.length === 0 ? (
                  <div className="vora-subtle-surface vora-text-muted rounded-2xl p-6 text-center text-xs">
                    No solid colors detected yet.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {dominantColors.map((c) => {
                        const swapped = prep.colorSwaps[c.hex];
                        const isSel = activeSwatch === c.hex;
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            onClick={() => setSelectedColorHex(c.hex)}
                            className={`flex items-center gap-2 rounded-2xl px-3 py-2 text-xs font-semibold transition ${
                              isSel ? 'liquid-pill-active' : 'liquid-pill'
                            }`}
                          >
                            <span
                              className="h-5 w-5 rounded-full border border-black/20"
                              style={{ backgroundColor: c.hex }}
                            />
                            {swapped && (
                              <>
                                <span>→</span>
                                <span
                                  className="h-5 w-5 rounded-full border border-black/20"
                                  style={{ backgroundColor: swapped }}
                                />
                              </>
                            )}
                            <span className="font-mono text-[11px] uppercase">
                              {Math.round(c.ratio * 100)}%
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {activeSwatch && (
                      <div className="vora-subtle-surface space-y-3 rounded-2xl p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          {QUICK_SWAP_COLORS.map((preset) => (
                            <button
                              key={preset.hex}
                              type="button"
                              onClick={() =>
                                update({
                                  colorSwaps: { ...prep.colorSwaps, [activeSwatch]: preset.hex },
                                })
                              }
                              className="liquid-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
                            >
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-black/20"
                                style={{ backgroundColor: preset.hex }}
                              />
                              <span>{preset.label}</span>
                            </button>
                          ))}

                          <label className="liquid-pill flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold">
                            <input
                              type="color"
                              value={prep.colorSwaps[activeSwatch] || activeSwatch}
                              onChange={(e) =>
                                update({
                                  colorSwaps: {
                                    ...prep.colorSwaps,
                                    [activeSwatch]: e.target.value,
                                  },
                                })
                              }
                              className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                            />
                            <span>Custom</span>
                          </label>
                        </div>

                        {Object.keys(prep.colorSwaps).length > 0 && (
                          <button
                            type="button"
                            onClick={() => update({ colorSwaps: {} })}
                            className="liquid-pill flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-rose-500"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>{t.resetSwaps}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {tab === 'badge' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <label className="vora-text text-xs font-bold">{t.badgeBackingLabel}</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['none', t.badgeNone],
                        ['white_pill', t.badgeWhitePill],
                        ['white_circle', t.badgeWhiteCircle],
                        ['frosted_pill', t.badgeFrostedPill],
                      ] as Array<[BadgeBacking, string]>
                    ).map(([b, label]) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => update({ badgeBacking: b })}
                        className={`rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition ${
                          prep.badgeBacking === b
                            ? 'liquid-pill-active'
                            : 'liquid-pill vora-text-soft'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="vora-text text-xs font-bold">{t.sloganLabel}</label>
                  <input
                    type="text"
                    maxLength={42}
                    value={prep.sloganText}
                    onChange={(e) => update({ sloganText: e.target.value })}
                    placeholder={t.sloganPlaceholder}
                    className="vora-input w-full rounded-2xl px-4 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right: Live Dual-Surface Result Preview (side-by-side 2-col on phones, stacked on desktop) */}
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-1 md:gap-3">
            <div className="rounded-2xl bg-[#181C23] p-3 text-center shadow-inner sm:p-4">
              <p className="mb-1.5 text-[9px] font-bold uppercase tracking-wider text-white/55 sm:mb-2 sm:text-[10px]">
                Dark Items
              </p>
              <div className="flex h-20 items-center justify-center sm:h-32">
                {darkPreviewUrl && (
                  <img
                    src={darkPreviewUrl}
                    alt="Dark Preview"
                    className="max-h-full max-w-full object-contain"
                  />
                )}
              </div>
            </div>

            <div className="vora-border rounded-2xl border bg-white p-3 text-center shadow-inner sm:p-4">
              <p className="mb-1.5 text-[9px] font-bold uppercase tracking-wider text-slate-400 sm:mb-2 sm:text-[10px]">
                Light / Silver Items
              </p>
              <div className="flex h-20 items-center justify-center sm:h-32">
                {lightPreviewUrl && (
                  <img
                    src={lightPreviewUrl}
                    alt="Light Preview"
                    className="max-h-full max-w-full object-contain"
                  />
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="vora-border pb-safe flex justify-end border-t px-4 py-3 sm:px-6 sm:py-4">
          <button
            type="button"
            onClick={onClose}
            className="gold-shimmer-btn w-full rounded-full px-6 py-2.5 text-xs sm:w-auto"
          >
            {t.applyClose}
          </button>
        </div>
      </div>
    </div>
  );
};
