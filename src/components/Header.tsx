import React from 'react';
import {
  Bookmark,
  Globe,
  Instagram,
  MessageCircle,
  Moon,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import { BrandConfig, Lang, ThemeMode } from '../types';
import { UI_TEXT } from '../i18n';

interface HeaderProps {
  brand: BrandConfig;
  lang: Lang;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  shortlistCount: number;
  onOpenShortlist: () => void;
  onOpenAdmin: () => void;
  totalItems: number;
  giftSetsCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  brand,
  lang,
  theme,
  onToggleTheme,
  onToggleLang,
  shortlistCount,
  onOpenShortlist,
  onOpenAdmin,
  totalItems,
  giftSetsCount,
}) => {
  const t = UI_TEXT[lang];
  const headline = lang === 'ar' ? brand.headlineAr : brand.headlineEn;
  const bio = lang === 'ar' ? brand.bioAr : brand.bioEn;
  const motto = lang === 'ar' ? brand.mottoAr : brand.mottoEn;

  return (
    <>
      {/* Floating iOS 26 Liquid Glass Navigation Pill */}
      <header className="sticky top-2.5 z-40 mx-auto max-w-7xl px-2.5 sm:top-3 sm:px-6">
        <div className="liquid-glass-strong flex items-center justify-between gap-1.5 rounded-full px-2.5 py-1.5 sm:gap-2 sm:px-4 sm:py-2">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <div className="ig-story-ring h-9 w-9 shrink-0 rounded-full shadow-sm sm:h-10 sm:w-10">
              <img
                src={brand.logoUrl}
                alt={brand.name}
                className="h-full w-full rounded-full bg-[#091933] object-cover"
              />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1">
                <span className="vora-text truncate text-xs font-extrabold tracking-[0.16em] sm:text-base sm:tracking-[0.18em]">
                  {brand.name}
                </span>
                <Sparkles className="vora-gold h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
              </div>
              <a
                href={brand.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="vora-text-muted block truncate text-[10px] font-semibold transition hover:text-[#B88433] sm:text-[11px]"
              >
                @{brand.instagramHandle}
              </a>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {/* Theme toggle: Off-White Light <-> Refined Slate Grey Dark */}
            <button
              type="button"
              onClick={onToggleTheme}
              className="liquid-pill flex h-8 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold sm:h-auto sm:px-3 sm:py-1.5"
              title={theme === 'light' ? t.themeDark : t.themeLight}
            >
              {theme === 'light' ? (
                <Moon className="vora-gold h-3.5 w-3.5" />
              ) : (
                <Sun className="vora-gold h-3.5 w-3.5" />
              )}
              <span className="hidden md:inline">
                {theme === 'light' ? t.themeDark : t.themeLight}
              </span>
            </button>

            {/* Language switcher */}
            <button
              type="button"
              onClick={onToggleLang}
              className="liquid-pill flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold sm:h-auto sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
              title="Switch Language"
            >
              <Globe className="vora-gold h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'عربي' : 'EN'}</span>
            </button>

            {/* Quote Bag / Shortlist Pill */}
            <button
              type="button"
              onClick={onOpenShortlist}
              className={`relative flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition sm:h-auto sm:gap-1.5 sm:px-3.5 sm:py-1.5 ${
                shortlistCount > 0 ? 'gold-shimmer-btn' : 'liquid-pill'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.shortlist}</span>
              <span
                className={`flex h-4 min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold sm:h-5 sm:min-w-[20px] sm:px-1.5 sm:text-[11px] ${
                  shortlistCount > 0
                    ? 'bg-[#141C2C] text-[#F5D89B]'
                    : 'bg-[var(--vora-badge-bg)] vora-text'
                }`}
              >
                {shortlistCount}
              </span>
            </button>

            {/* Admin panel shortcut */}
            <button
              type="button"
              onClick={onOpenAdmin}
              className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full vora-text-soft hover:vora-text"
              title={t.adminLink}
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Instagram-Inspired VORA Liquid Glass Profile Hero */}
      <section className="mx-auto mt-3.5 max-w-7xl px-3 sm:mt-5 sm:px-6">
        <div className="liquid-glass relative overflow-hidden rounded-[26px] p-4 sm:rounded-[34px] sm:p-8">
          {/* Top specular refractive sheen */}
          <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent" />

          <div className="flex flex-col items-center gap-4 text-center md:flex-row md:items-center md:justify-between md:text-start">
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-6">
              {/* Circular IG Profile Avatar */}
              <div className="ig-story-ring h-20 w-20 shrink-0 rounded-full shadow-[0_14px_34px_-10px_rgba(184,132,51,0.38)] sm:h-28 sm:w-28">
                <img
                  src={brand.logoUrl}
                  alt={brand.name}
                  className="h-full w-full rounded-full bg-[#091933] object-cover"
                />
              </div>

              <div className="space-y-1.5 sm:space-y-2">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C8923E]/30 bg-[var(--vora-gold-soft)] px-3 py-0.5 text-[10px] font-bold tracking-wide vora-gold sm:px-3.5 sm:py-1 sm:text-[11px]">
                  <Sparkles className="h-3 w-3" />
                  <span>{t.studioBadge}</span>
                </div>

                <h1 className="vora-text text-xl font-extrabold tracking-tight sm:text-3xl">
                  {headline}
                </h1>

                <p className="vora-text-soft max-w-xl text-xs leading-relaxed sm:text-[15px]">
                  {bio}
                </p>

                <div className="vora-text-muted flex flex-wrap items-center justify-center gap-1.5 pt-0.5 text-[11px] font-medium sm:justify-start sm:gap-2 sm:text-xs">
                  <span className="vora-gold font-bold">{motto}</span>
                  <span>·</span>
                  <span>
                    <strong className="vora-text">{totalItems}</strong> {t.itemsCount}
                  </span>
                  <span>·</span>
                  <span>
                    <strong className="vora-text">{giftSetsCount}</strong> {t.giftSetsCount}
                  </span>
                  <span className="hidden sm:inline">·</span>
                  <span className="hidden font-semibold text-emerald-600 dark:text-emerald-300 sm:inline">
                    {t.zeroApiNote}
                  </span>
                </div>
              </div>
            </div>

            {/* IG + WhatsApp Quick Action Pills (2-col full-width on phone) */}
            <div className="grid w-full shrink-0 grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-center sm:gap-2.5">
              <a
                href={brand.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="liquid-pill flex items-center justify-center gap-1.5 rounded-full px-3 py-2.5 text-xs font-semibold sm:gap-2 sm:px-4"
              >
                <Instagram className="vora-gold h-4 w-4 shrink-0" />
                <span className="truncate">{t.instagramCta}</span>
              </a>

              <a
                href={`https://wa.me/${brand.whatsappNumber}`}
                target="_blank"
                rel="noreferrer"
                className="gold-shimmer-btn flex items-center justify-center gap-1.5 rounded-full px-3 py-2.5 text-xs sm:gap-2 sm:px-5"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span className="truncate">{t.whatsappCta}</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
