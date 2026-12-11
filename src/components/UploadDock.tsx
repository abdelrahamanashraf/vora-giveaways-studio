import React, { useRef, useState } from 'react';
import {
  Download,
  FileImage,
  Loader2,
  Maximize2,
  RotateCw,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  FinishMode,
  FitPreset,
  Lang,
  LogoPrepSettings,
  ProcessedLogo,
} from '../types';
import { FINISH_LABELS, FIT_PRESET_LABELS, UI_TEXT } from '../i18n';

interface UploadDockProps {
  lang: Lang;
  logo: ProcessedLogo | null;
  logoPreviewUrl: string | null;
  iconLogo: ProcessedLogo | null;
  iconPreviewUrl: string | null;
  isProcessingLogo: boolean;
  prep: LogoPrepSettings;
  globalFinish: FinishMode;
  fitPreset: FitPreset;
  autoRotate: boolean;
  isExporting: boolean;
  onSelectFile: (file: File) => void;
  onSelectIconFile: (file: File) => void;
  onClearIconLogo: () => void;
  onTrySampleLogo: () => void;
  onClearLogo: () => void;
  onChangePrep: (next: LogoPrepSettings) => void;
  onOpenLogoStudio: () => void;
  onChangeGlobalFinish: (finish: FinishMode) => void;
  onChangeFitPreset: (preset: FitPreset) => void;
  onToggleAutoRotate: (val: boolean) => void;
  onDownloadAllZip: () => void;
  onDownloadCatalogSheet: () => void;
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

const FIT_PRESETS: FitPreset[] = ['compact', 'balanced', 'bold'];

export const UploadDock: React.FC<UploadDockProps> = ({
  lang,
  logo,
  logoPreviewUrl,
  iconLogo,
  iconPreviewUrl,
  isProcessingLogo,
  prep,
  globalFinish,
  fitPreset,
  autoRotate,
  isExporting,
  onSelectFile,
  onSelectIconFile,
  onClearIconLogo,
  onTrySampleLogo,
  onClearLogo,
  onChangePrep,
  onOpenLogoStudio,
  onChangeGlobalFinish,
  onChangeFitPreset,
  onToggleAutoRotate,
  onDownloadAllZip,
  onDownloadCatalogSheet,
}) => {
  const t = UI_TEXT[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const iconInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const hasStudioEdits =
    prep.eyedropperColors.length > 0 ||
    Object.keys(prep.colorSwaps).length > 0 ||
    prep.maskShape !== 'none' ||
    prep.badgeBacking !== 'none' ||
    prep.sloganText.trim().length > 0 ||
    prep.crop.w < 0.99 ||
    prep.crop.h < 0.99;

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onSelectFile(file);
    }
  };

  return (
    <section className="mx-auto mt-3 max-w-7xl px-3 sm:mt-4 sm:px-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`liquid-glass relative overflow-hidden rounded-[26px] p-3.5 transition-all duration-300 sm:rounded-[30px] sm:p-5 ${
          isDragging ? 'ring-2 ring-[#C8923E]/60' : ''
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onSelectFile(f);
            e.target.value = '';
          }}
          className="hidden"
        />
        <input
          ref={iconInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onSelectIconFile(f);
            e.target.value = '';
          }}
          className="hidden"
        />

        {!logo ? (
          /* Empty Upload Dropzone */
          <div className="vora-subtle-surface flex flex-col items-center justify-between gap-4 rounded-[20px] border-dashed px-4 py-5 text-center sm:flex-row sm:rounded-[22px] sm:px-5 sm:py-6 sm:text-start">
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#C8923E]/35 bg-[var(--vora-gold-soft)] shadow-inner sm:h-14 sm:w-14">
                {isProcessingLogo ? (
                  <Loader2 className="vora-gold h-5 w-5 animate-spin sm:h-6 sm:w-6" />
                ) : (
                  <Upload className="vora-gold h-5 w-5 sm:h-6 sm:w-6" />
                )}
              </div>
              <div>
                <h2 className="vora-text text-sm font-bold sm:text-lg">
                  {t.uploadTitle}
                </h2>
                <p className="vora-text-soft mt-0.5 text-xs sm:text-sm">{t.uploadSubtitle}</p>
              </div>
            </div>

            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-center sm:gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="gold-shimmer-btn flex w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm sm:w-auto"
              >
                <Upload className="h-4 w-4" />
                <span>{t.uploadButton}</span>
              </button>

              <button
                type="button"
                onClick={onTrySampleLogo}
                className="liquid-pill flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold sm:w-auto"
              >
                <Sparkles className="vora-gold h-3.5 w-3.5" />
                <span>{t.trySampleLogo}</span>
              </button>
            </div>
          </div>
        ) : (
          /* Active Advanced Logo Studio Control Bar */
          <div className="space-y-3.5">
            {/* Row 1: Primary Logo + Optional Icon Mark + Studio Modal + Export */}
            <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                {/* Primary Logo Thumbnail */}
                <div className="logo-checker-bg vora-border relative flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border p-2">
                  {logoPreviewUrl && (
                    <img
                      src={logoPreviewUrl}
                      alt={logo.fileName}
                      className="max-h-full max-w-full object-contain drop-shadow-sm"
                    />
                  )}
                  {isProcessingLogo && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                      <Loader2 className="vora-gold h-5 w-5 animate-spin" />
                    </div>
                  )}
                </div>

                {/* Primary Actions + Optional Icon Mark Slot */}
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="vora-text max-w-[170px] truncate text-sm font-bold">
                      {logo.fileName}
                    </span>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                      LIVE
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="liquid-pill flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
                    >
                      <Upload className="vora-gold h-3 w-3" />
                      <span>{t.changeLogo}</span>
                    </button>

                    {/* Dual-Logo Secondary Compact Icon Slot */}
                    {iconLogo && iconPreviewUrl ? (
                      <div className="liquid-pill flex items-center gap-1.5 rounded-full py-0.5 pe-1.5 ps-2 text-xs font-semibold">
                        <img
                          src={iconPreviewUrl}
                          alt="Icon"
                          className="h-5 w-5 rounded object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => iconInputRef.current?.click()}
                          className="vora-text text-[11px]"
                        >
                          {t.changeIconMark}
                        </button>
                        <button
                          type="button"
                          onClick={onClearIconLogo}
                          className="vora-text-muted rounded-full p-0.5 hover:text-rose-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => iconInputRef.current?.click()}
                        title={t.iconMarkHint}
                        className="liquid-pill vora-text-soft flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
                      >
                        <span>{t.addIconMark}</span>
                      </button>
                    )}

                    {/* Open Advanced Logo Prep Studio Modal */}
                    <button
                      type="button"
                      onClick={onOpenLogoStudio}
                      className={`relative flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition ${
                        hasStudioEdits ? 'liquid-pill-active' : 'liquid-pill vora-gold'
                      }`}
                    >
                      <Sliders className="h-3 w-3" />
                      <span>{t.logoStudioBtn}</span>
                      {hasStudioEdits && (
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={onClearLogo}
                      className="liquid-pill vora-text-muted flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold hover:text-rose-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Quick BG Controls + Bulk Exports */}
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="vora-subtle-surface flex flex-wrap items-center gap-2.5 rounded-2xl px-3 py-2 text-xs">
                  <label className="vora-text flex cursor-pointer items-center gap-1.5 font-semibold">
                    <input
                      type="checkbox"
                      checked={prep.removeBackground}
                      onChange={(e) =>
                        onChangePrep({ ...prep, removeBackground: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#C8923E]"
                    />
                    <Wand2 className="vora-gold h-3.5 w-3.5" />
                    <span>{t.removeBgLabel}</span>
                  </label>

                  {prep.removeBackground && (
                    <>
                      <label className="vora-text-soft vora-border flex cursor-pointer items-center gap-1.5 border-s ps-2.5 font-medium">
                        <input
                          type="checkbox"
                          checked={prep.removeEnclosedHoles}
                          onChange={(e) =>
                            onChangePrep({ ...prep, removeEnclosedHoles: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#C8923E]"
                        />
                        <span>{t.removeHolesLabel}</span>
                      </label>

                      <input
                        type="range"
                        min={12}
                        max={85}
                        value={prep.tolerance}
                        onChange={(e) =>
                          onChangePrep({ ...prep, tolerance: Number(e.target.value) })
                        }
                        title={t.bgTolerance}
                        className="glass-slider w-20 sm:w-16"
                      />
                    </>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={onDownloadAllZip}
                    className="liquid-pill flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold disabled:opacity-50 sm:px-3.5"
                  >
                    {isExporting ? (
                      <Loader2 className="vora-gold h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="vora-gold h-3.5 w-3.5" />
                    )}
                    <span className="truncate">{isExporting ? t.exporting : t.downloadAllZip}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={onDownloadCatalogSheet}
                    className="gold-shimmer-btn flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs disabled:opacity-50 sm:px-4"
                  >
                    <FileImage className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{t.downloadSheet}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Row 2: Print Technique Rail (horizontal scroll on mobile) + Global Fit Preset + Auto-Rotate */}
            <div className="vora-border flex flex-col gap-2.5 border-t pt-3 xl:flex-row xl:items-center xl:justify-between">
              {/* Print Technique Pills */}
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible">
                <span className="vora-text-muted me-1 shrink-0 text-xs font-semibold">
                  {t.globalFinish}:
                </span>
                {FINISH_OPTIONS.map((f) => {
                  const active = globalFinish === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => onChangeGlobalFinish(f)}
                      className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition sm:py-1 ${
                        active ? 'liquid-pill-active' : 'liquid-pill vora-text-soft'
                      }`}
                    >
                      <FinishSwatch finish={f} />
                      <span>{FINISH_LABELS[f][lang]}</span>
                    </button>
                  );
                })}
              </div>

              {/* Global Fit Size + Auto-Orient */}
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible">
                <div className="flex shrink-0 items-center gap-1">
                  <Maximize2 className="vora-gold h-3.5 w-3.5" />
                  <span className="vora-text-muted me-1 text-[11px] font-semibold">
                    {t.globalFitSize}:
                  </span>
                  {FIT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onChangeFitPreset(preset)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        fitPreset === preset
                          ? 'liquid-pill-active'
                          : 'liquid-pill vora-text-soft'
                      }`}
                    >
                      {FIT_PRESET_LABELS[preset][lang]}
                    </button>
                  ))}
                </div>

                <label className="liquid-pill flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold">
                  <input
                    type="checkbox"
                    checked={autoRotate}
                    onChange={(e) => onToggleAutoRotate(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#C8923E]"
                  />
                  <RotateCw className="vora-gold h-3 w-3" />
                  <span>{t.autoRotateLabel}</span>
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export const FinishSwatch: React.FC<{ finish: FinishMode }> = ({ finish }) => {
  if (finish === 'auto') {
    return <Sparkles className="vora-gold h-3 w-3" />;
  }
  const styles: Record<Exclude<FinishMode, 'auto'>, string> = {
    original: 'bg-gradient-to-tr from-sky-400 via-rose-400 to-amber-300',
    white: 'bg-white border border-slate-300',
    silver: 'bg-gradient-to-tr from-slate-400 via-slate-100 to-slate-300',
    gold: 'bg-gradient-to-tr from-[#B8833D] via-[#F6DC9E] to-[#E4B86B]',
    embroidery: 'bg-gradient-to-tr from-amber-500 via-rose-400 to-indigo-500 ring-1 ring-white/50',
    deboss: 'bg-gradient-to-br from-slate-600 to-slate-900 border border-white/30',
    dark: 'bg-slate-800 border border-slate-500/50',
  };
  return <span className={`inline-block h-2.5 w-2.5 rounded-full ${styles[finish]}`} />;
};
