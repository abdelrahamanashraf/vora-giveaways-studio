import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bookmark, Check, Instagram, Loader2, MessageCircle, Sparkles } from 'lucide-react';
import {
  BrandConfig,
  DEFAULT_ADJUSTMENT,
  DEFAULT_LOGO_PREP,
  FinishMode,
  FitPreset,
  ItemAdjustment,
  Lang,
  LogoPrepSettings,
  ProcessedLogo,
  Product,
  ProductCategory,
  ShortlistItem,
  ThemeMode,
} from './types';
import { CATEGORY_LABELS, UI_TEXT } from './i18n';
import { api } from './api';
import { getSampleVoraLogoDataUrl, processLogoImage } from './engine/logoProcessor';
import {
  downloadCatalogSheet,
  downloadMockupsZip,
  downloadSingleMockup,
} from './engine/exportUtils';
import { LiquidBackdrop } from './components/LiquidBackdrop';
import { Header } from './components/Header';
import { UploadDock } from './components/UploadDock';
import { ProductCard } from './components/ProductCard';
import { FineTuneModal } from './components/FineTuneModal';
import { LogoStudioModal } from './components/LogoStudioModal';
import { ShortlistDrawer } from './components/ShortlistDrawer';
import { AdminPanel } from './components/AdminPanel';

const CATEGORIES: ProductCategory[] = [
  'all',
  'gift_sets',
  'tech',
  'drinkware',
  'office',
  'apparel',
  'accessories',
];

const FALLBACK_BRAND: BrandConfig = {
  name: 'VORA',
  headlineEn: 'VORA | Beyond the Ordinary',
  headlineAr: 'VORA | أبعد من المألوف',
  mottoEn: 'Leave an Impression.',
  mottoAr: 'اترك أثراً لا يُنسى.',
  bioEn: 'Personalized Gifts & Corporate Giveaway — Making Every Detail Matter',
  bioAr: 'هدايا مخصصة وهدايا شركات — نهتم بكل تفصيلة لتصنع الفارق',
  instagramHandle: 'vora.39',
  instagramUrl: 'https://www.instagram.com/vora.39',
  whatsappNumber: '201115385058',
  whatsappDisplay: '+20 111 538 5058',
  logoUrl: '/uploads/brand/vora-logo.png',
  primaryColor: '#091933',
  accentColor: '#E4B86B',
};

const THEME_STORAGE_KEY = 'vora_theme_mode';

export default function App() {
  const [route, setRoute] = useState<'store' | 'admin'>(() =>
    window.location.pathname.startsWith('/admin') ? 'admin' : 'store'
  );
  const [lang, setLang] = useState<Lang>('en');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [brand, setBrand] = useState<BrandConfig>(FALLBACK_BRAND);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>('all');

  // Primary Client Logo + Advanced Logo Prep Studio settings
  const [rawLogoSrc, setRawLogoSrc] = useState<string | null>(null);
  const [rawLogoName, setRawLogoName] = useState<string>('');
  const [logoPrep, setLogoPrep] = useState<LogoPrepSettings>(DEFAULT_LOGO_PREP);
  const [processedLogo, setProcessedLogo] = useState<ProcessedLogo | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const [logoStudioOpen, setLogoStudioOpen] = useState(false);

  // Optional Secondary Compact Icon Mark (Dual-Logo Mode)
  const [rawIconSrc, setRawIconSrc] = useState<string | null>(null);
  const [rawIconName, setRawIconName] = useState<string>('');
  const [processedIcon, setProcessedIcon] = useState<ProcessedLogo | null>(null);
  const [iconPreviewUrl, setIconPreviewUrl] = useState<string | null>(null);

  // Global Mockup Controls
  const [globalFinish, setGlobalFinish] = useState<FinishMode>('auto');
  const [fitPreset, setFitPreset] = useState<FitPreset>('balanced');
  const [autoRotate, setAutoRotate] = useState(true);

  // Per-item fine-tuning
  const [adjustments, setAdjustments] = useState<Record<string, ItemAdjustment>>({});
  const [fineTuneProduct, setFineTuneProduct] = useState<Product | null>(null);

  // Shortlist / Quote bag & Toast
  const [shortlist, setShortlist] = useState<ShortlistItem[]>([]);
  const [shortlistOpen, setShortlistOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));

  useEffect(() => {
    const onPop = () => {
      setRoute(window.location.pathname.startsWith('/admin') ? 'admin' : 'store');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (next: 'store' | 'admin') => {
    const path = next === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const fetchCatalog = useCallback(async () => {
    try {
      const data = await api.getCatalog();
      setBrand(data.brand);
      setProducts(data.products);
    } catch (err) {
      console.error('Failed to fetch catalog:', err);
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const loadLogoFile = useCallback((file: File, target: 'primary' | 'icon' = 'primary') => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (target === 'icon') {
          setRawIconSrc(reader.result);
          setRawIconName(file.name || 'icon.png');
        } else {
          setLogoPrep(DEFAULT_LOGO_PREP);
          setRawLogoSrc(reader.result);
          setRawLogoName(file.name || 'logo.png');
        }
      }
    };
    reader.readAsDataURL(file);
  }, []);

  // Global Ctrl+V / Cmd+V Clipboard Paste support on Storefront
  useEffect(() => {
    if (route !== 'store') return;
    const onPaste = (e: ClipboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            loadLogoFile(blob, 'primary');
            showToast(UI_TEXT[lang].pastedToast);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [route, lang, loadLogoFile, showToast]);

  // Process Primary Logo whenever source or Logo Studio settings change
  useEffect(() => {
    if (!rawLogoSrc) {
      setProcessedLogo(null);
      setLogoPreviewUrl(null);
      return;
    }
    let cancelled = false;
    setIsProcessingLogo(true);
    processLogoImage(rawLogoSrc, rawLogoName, logoPrep)
      .then((res) => {
        if (cancelled) return;
        setProcessedLogo(res);
        setLogoPreviewUrl(res.variants.original.toDataURL('image/png'));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsProcessingLogo(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rawLogoSrc, rawLogoName, logoPrep]);

  // Process Optional Compact Icon Mark
  useEffect(() => {
    if (!rawIconSrc) {
      setProcessedIcon(null);
      setIconPreviewUrl(null);
      return;
    }
    let cancelled = false;
    processLogoImage(rawIconSrc, rawIconName, {
      removeBackground: logoPrep.removeBackground,
      removeEnclosedHoles: logoPrep.removeEnclosedHoles,
      tolerance: logoPrep.tolerance,
      badgeBacking: logoPrep.badgeBacking,
    })
      .then((res) => {
        if (cancelled) return;
        setProcessedIcon(res);
        setIconPreviewUrl(res.variants.original.toDataURL('image/png'));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    rawIconSrc,
    rawIconName,
    logoPrep.removeBackground,
    logoPrep.removeEnclosedHoles,
    logoPrep.tolerance,
    logoPrep.badgeBacking,
  ]);

  const handleTrySampleLogo = () => {
    setLogoPrep({ ...DEFAULT_LOGO_PREP, removeBackground: false });
    setRawLogoSrc(getSampleVoraLogoDataUrl());
    setRawLogoName('VORA-Emblem.svg');
  };

  const handleClearLogo = () => {
    setRawLogoSrc(null);
    setRawLogoName('');
    setProcessedLogo(null);
    setLogoPreviewUrl(null);
    setRawIconSrc(null);
    setRawIconName('');
    setProcessedIcon(null);
    setIconPreviewUrl(null);
    setLogoPrep(DEFAULT_LOGO_PREP);
    setAdjustments({});
  };

  const visibleProducts = useMemo(() => {
    if (selectedCategory === 'all') return products;
    return products.filter((p) => p.category === selectedCategory);
  }, [products, selectedCategory]);

  const categoryCounts = useMemo(() => {
    const counts: Record<ProductCategory, number> = {
      all: products.length,
      gift_sets: 0,
      tech: 0,
      drinkware: 0,
      office: 0,
      apparel: 0,
      accessories: 0,
    };
    products.forEach((p) => {
      if (counts[p.category] !== undefined) counts[p.category]++;
    });
    return counts;
  }, [products]);

  const shortlistedIds = useMemo(() => new Set(shortlist.map((s) => s.productId)), [shortlist]);

  const toggleShortlist = (productId: string) => {
    setShortlist((prev) => {
      if (prev.some((s) => s.productId === productId)) {
        return prev.filter((s) => s.productId !== productId);
      }
      return [...prev, { productId, quantity: 50 }];
    });
  };

  const updateShortlistQty = (productId: string, quantity: number) => {
    setShortlist((prev) =>
      prev.map((s) => (s.productId === productId ? { ...s, quantity } : s))
    );
  };

  const exportCtx = {
    logo: processedLogo,
    iconLogo: processedIcon,
    globalFinish,
    fitPreset,
    autoRotate,
  };

  const handleDownloadPng = async (product: Product) => {
    await downloadSingleMockup(product, exportCtx, adjustments[product.id]);
  };

  const handleDownloadZip = async (targetProducts: Product[], filename: string) => {
    if (targetProducts.length === 0) return;
    setIsExporting(true);
    try {
      await downloadMockupsZip(targetProducts, exportCtx, adjustments, filename);
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadSheet = async (targetProducts: Product[]) => {
    if (targetProducts.length === 0) return;
    setIsExporting(true);
    try {
      await downloadCatalogSheet(targetProducts, brand, exportCtx, adjustments, lang, theme);
    } finally {
      setIsExporting(false);
    }
  };

  if (route === 'admin') {
    return (
      <>
        <LiquidBackdrop theme={theme} />
        <AdminPanel
          theme={theme}
          onToggleTheme={toggleTheme}
          onBackToStorefront={() => navigate('store')}
          onCatalogUpdated={fetchCatalog}
        />
      </>
    );
  }

  const t = UI_TEXT[lang];
  const shortlistedProducts = products.filter((p) => shortlistedIds.has(p.id));

  return (
    <div className="min-h-screen pb-24">
      <LiquidBackdrop theme={theme} />

      <Header
        brand={brand}
        lang={lang}
        theme={theme}
        onToggleTheme={toggleTheme}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))}
        shortlistCount={shortlist.length}
        onOpenShortlist={() => setShortlistOpen(true)}
        onOpenAdmin={() => navigate('admin')}
        totalItems={products.length}
        giftSetsCount={categoryCounts.gift_sets}
      />

      <UploadDock
        lang={lang}
        logo={processedLogo}
        logoPreviewUrl={logoPreviewUrl}
        iconLogo={processedIcon}
        iconPreviewUrl={iconPreviewUrl}
        isProcessingLogo={isProcessingLogo}
        prep={logoPrep}
        globalFinish={globalFinish}
        fitPreset={fitPreset}
        autoRotate={autoRotate}
        isExporting={isExporting}
        onSelectFile={(f) => loadLogoFile(f, 'primary')}
        onSelectIconFile={(f) => loadLogoFile(f, 'icon')}
        onClearIconLogo={() => {
          setRawIconSrc(null);
          setRawIconName('');
        }}
        onTrySampleLogo={handleTrySampleLogo}
        onClearLogo={handleClearLogo}
        onChangePrep={setLogoPrep}
        onOpenLogoStudio={() => setLogoStudioOpen(true)}
        onChangeGlobalFinish={setGlobalFinish}
        onChangeFitPreset={setFitPreset}
        onToggleAutoRotate={setAutoRotate}
        onDownloadAllZip={() =>
          handleDownloadZip(visibleProducts, 'VORA-All-Giveaway-Mockups.zip')
        }
        onDownloadCatalogSheet={() => handleDownloadSheet(visibleProducts)}
      />

      {/* Instagram Story-Style Category Filter Rail */}
      <nav className="mx-auto mt-4 max-w-7xl px-3 sm:mt-5 sm:px-6">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 sm:gap-2">
          {CATEGORIES.map((cat) => {
            const count = categoryCounts[cat];
            if (cat !== 'all' && count === 0) return null;
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition sm:gap-2 sm:px-4 ${
                  active ? 'liquid-pill-active' : 'liquid-pill vora-text-soft'
                }`}
              >
                <span>{CATEGORY_LABELS[cat][lang]}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active
                      ? 'bg-[#E4B86B]/25 text-[#F6DC9E]'
                      : 'bg-[var(--vora-badge-bg)] vora-text-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Product Mockup Studio Grid (2-col Instagram layout on phones -> 4-col desktop) */}
      <main className="mx-auto mt-3.5 max-w-7xl px-3 sm:mt-5 sm:px-6">
        {loadingCatalog ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="vora-gold h-8 w-8 animate-spin" />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {visibleProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                lang={lang}
                logo={processedLogo}
                iconLogo={processedIcon}
                globalFinish={globalFinish}
                fitPreset={fitPreset}
                autoRotate={autoRotate}
                adjustment={adjustments[product.id]}
                isShortlisted={shortlistedIds.has(product.id)}
                onToggleShortlist={toggleShortlist}
                onOpenFineTune={setFineTuneProduct}
                onDownloadPng={handleDownloadPng}
              />
            ))}
          </div>
        )}
      </main>

      {/* Luxury Minimal Footer */}
      <footer className="mx-auto mt-10 max-w-7xl px-3 sm:mt-14 sm:px-6">
        <div className="liquid-glass flex flex-col items-center justify-between gap-4 rounded-[26px] px-4 py-5 text-center sm:flex-row sm:rounded-[28px] sm:px-6 sm:text-start">
          <div className="flex flex-col items-center gap-2.5 sm:flex-row sm:gap-3">
            <img
              src={brand.logoUrl}
              alt={brand.name}
              className="h-10 w-10 rounded-full border border-[#C8923E]/40 object-cover"
            />
            <div>
              <div className="flex items-center justify-center gap-1.5 sm:justify-start">
                <span className="vora-text text-sm font-extrabold tracking-[0.16em]">
                  {brand.name}
                </span>
                <Sparkles className="vora-gold h-3.5 w-3.5" />
                <span className="vora-gold text-xs font-bold">
                  {lang === 'ar' ? brand.mottoAr : brand.mottoEn}
                </span>
              </div>
              <p className="vora-text-muted text-xs">{t.footerNote}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <a
              href={brand.instagramUrl}
              target="_blank"
              rel="noreferrer"
              className="liquid-pill flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
            >
              <Instagram className="vora-gold h-3.5 w-3.5" />
              <span>@{brand.instagramHandle}</span>
            </a>
            <a
              href={`https://wa.me/${brand.whatsappNumber}`}
              target="_blank"
              rel="noreferrer"
              className="liquid-pill flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-emerald-600 dark:text-emerald-300"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span dir="ltr">{brand.whatsappDisplay}</span>
            </a>
          </div>
        </div>
      </footer>

      {/* Clipboard / Action Toast */}
      {toast && (
        <div className="liquid-glass-strong fixed bottom-20 inset-x-4 z-50 mx-auto flex w-fit items-center gap-2 rounded-full border-[#C8923E]/50 px-4 py-2.5 text-xs font-bold vora-text shadow-2xl sm:inset-x-auto sm:bottom-6 sm:end-6">
          <Check className="vora-gold h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Mobile Floating Shortlist Pill */}
      {shortlist.length > 0 && !shortlistOpen && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pt-2 sm:hidden">
          <button
            type="button"
            onClick={() => setShortlistOpen(true)}
            className="gold-shimmer-btn flex items-center gap-2 rounded-full px-6 py-3 text-sm shadow-2xl"
          >
            <Bookmark className="h-4 w-4 fill-current" />
            <span>
              {t.shortlist} ({shortlist.length})
            </span>
          </button>
        </div>
      )}

      {/* Advanced Logo Prep Studio Modal */}
      <LogoStudioModal
        open={logoStudioOpen}
        onClose={() => setLogoStudioOpen(false)}
        lang={lang}
        rawLogoSrc={rawLogoSrc}
        processedLogo={processedLogo}
        prep={logoPrep}
        onChangePrep={setLogoPrep}
      />

      {/* Interactive Fine-Tune Modal */}
      <FineTuneModal
        product={fineTuneProduct}
        lang={lang}
        logo={processedLogo}
        iconLogo={processedIcon}
        globalFinish={globalFinish}
        fitPreset={fitPreset}
        autoRotate={autoRotate}
        adjustment={
          fineTuneProduct
            ? adjustments[fineTuneProduct.id] || DEFAULT_ADJUSTMENT
            : DEFAULT_ADJUSTMENT
        }
        isShortlisted={fineTuneProduct ? shortlistedIds.has(fineTuneProduct.id) : false}
        onChangeAdjustment={(pid, next) =>
          setAdjustments((prev) => ({ ...prev, [pid]: next }))
        }
        onResetAdjustment={(pid) =>
          setAdjustments((prev) => {
            const copy = { ...prev };
            delete copy[pid];
            return copy;
          })
        }
        onToggleShortlist={toggleShortlist}
        onDownloadPng={handleDownloadPng}
        onClose={() => setFineTuneProduct(null)}
      />

      {/* Shortlist / Quote Bag Drawer */}
      <ShortlistDrawer
        open={shortlistOpen}
        onClose={() => setShortlistOpen(false)}
        lang={lang}
        brand={brand}
        products={products}
        shortlist={shortlist}
        globalFinish={globalFinish}
        adjustments={adjustments}
        isExporting={isExporting}
        onUpdateQty={updateShortlistQty}
        onRemoveItem={toggleShortlist}
        onDownloadShortlistZip={() =>
          handleDownloadZip(shortlistedProducts, 'VORA-Shortlist-Mockups.zip')
        }
        onDownloadShortlistSheet={() => handleDownloadSheet(shortlistedProducts)}
      />
    </div>
  );
}
