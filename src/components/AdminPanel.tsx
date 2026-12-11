import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  Moon,
  Package,
  Palette,
  Plus,
  ReceiptText,
  Save,
  Sun,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { BrandConfig, PrintZone, Product, QuoteRecord, ThemeMode } from '../types';
import { CATEGORY_LABELS } from '../i18n';
import { api, ApiError } from '../api';
import { ZoneEditor } from './ZoneEditor';

function formatWhatsAppDigits(rawPhone: string): string {
  const digits = rawPhone.replace(/[^\d]/g, '');
  // Convert Egyptian local mobile 01XXXXXXXXX -> 201XXXXXXXXX so wa.me opens cleanly
  if (/^01[0125]\d{8}$/.test(digits)) return `2${digits}`;
  return digits;
}

interface AdminPanelProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToStorefront: () => void;
  onCatalogUpdated: () => void;
}

type AdminTab = 'catalog' | 'brand' | 'quotes';

const CATEGORY_LIST: Array<Product['category']> = [
  'gift_sets',
  'tech',
  'drinkware',
  'office',
  'apparel',
  'accessories',
];

const DEFAULT_NEW_ZONES: PrintZone[] = [
  {
    id: 'zone-main',
    label: 'Primary Print Area',
    corners: [
      { x: 0.33, y: 0.36 },
      { x: 0.67, y: 0.36 },
      { x: 0.67, y: 0.64 },
      { x: 0.33, y: 0.64 },
    ],
    surface: 'dark_matte',
    defaultFinish: 'white',
    opacity: 0.9,
    shadingStrength: 0.35,
  },
];

export const AdminPanel: React.FC<AdminPanelProps> = ({
  theme,
  onToggleTheme,
  onBackToStorefront,
  onCatalogUpdated,
}) => {
  const [authLoading, setAuthLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<AdminTab>('catalog');
  const [products, setProducts] = useState<Product[]>([]);
  const [brand, setBrand] = useState<BrandConfig | null>(null);
  const [quotes, setQuotes] = useState<QuoteRecord[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Product Editor state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [formNameEn, setFormNameEn] = useState('');
  const [formNameAr, setFormNameAr] = useState('');
  const [formSubEn, setFormSubEn] = useState('');
  const [formSubAr, setFormSubAr] = useState('');
  const [formCategory, setFormCategory] = useState<Product['category']>('accessories');
  const [formActive, setFormActive] = useState(true);
  const [formFeatured, setFormFeatured] = useState(false);
  const [formZones, setFormZones] = useState<PrintZone[]>(DEFAULT_NEW_ZONES);
  const [formImageFile, setFormImageFile] = useState<File | null>(null);
  const [formImagePreview, setFormImagePreview] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);

  // Brand Settings state
  const [brandDraft, setBrandDraft] = useState<BrandConfig | null>(null);
  const [brandLogoFile, setBrandLogoFile] = useState<File | null>(null);
  const [brandLogoPreview, setBrandLogoPreview] = useState('');
  const [savingBrand, setSavingBrand] = useState(false);

  // Password & Username Change state
  const [newUsername, setNewUsername] = useState('admin');
  const [currPwd, setCurrPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const loadAdminData = async () => {
    const [cat, q] = await Promise.all([api.adminGetCatalog(), api.adminGetQuotes()]);
    setProducts(cat.products);
    setBrand(cat.brand);
    setBrandDraft(cat.brand);
    setBrandLogoPreview(cat.brand.logoUrl);
    setQuotes(q.quotes);
  };

  useEffect(() => {
    api
      .adminMe()
      .then(async (res) => {
        if (res.authenticated) {
          setAuthenticated(true);
          if (res.username) setNewUsername(res.username);
          await loadAdminData();
        }
      })
      .catch(() => {})
      .finally(() => setAuthLoading(false));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const res = await api.adminLogin(username, password);
      setAuthenticated(true);
      if (res.username) setNewUsername(res.username);
      setPassword('');
      await loadAdminData();
    } catch (err: any) {
      setLoginError(err.message || 'Invalid username or password');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await api.adminLogout();
    setAuthenticated(false);
  };

  const openCreateModal = () => {
    setIsNewProduct(true);
    setEditingProduct({
      id: '',
      nameEn: '',
      nameAr: '',
      subtitleEn: '',
      subtitleAr: '',
      category: 'accessories',
      imageUrl: '',
      active: true,
      sortOrder: products.length + 1,
      zones: JSON.parse(JSON.stringify(DEFAULT_NEW_ZONES)),
    });
    setFormNameEn('');
    setFormNameAr('');
    setFormSubEn('');
    setFormSubAr('');
    setFormCategory('accessories');
    setFormActive(true);
    setFormFeatured(false);
    setFormZones(JSON.parse(JSON.stringify(DEFAULT_NEW_ZONES)));
    setFormImageFile(null);
    setFormImagePreview('');
  };

  const openEditModal = (p: Product) => {
    setIsNewProduct(false);
    setEditingProduct(p);
    setFormNameEn(p.nameEn);
    setFormNameAr(p.nameAr);
    setFormSubEn(p.subtitleEn);
    setFormSubAr(p.subtitleAr);
    setFormCategory(p.category);
    setFormActive(p.active);
    setFormFeatured(Boolean(p.featured));
    setFormZones(JSON.parse(JSON.stringify(p.zones)));
    setFormImageFile(null);
    setFormImagePreview(p.imageUrl);
  };

  const handleAdminError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError && err.status === 401) {
      setAuthenticated(false);
      setLoginError('Session expired — please sign in again.');
      return;
    }
    showToast((err as Error)?.message || fallback);
  };

  const handleProductFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (formImagePreview.startsWith('blob:')) URL.revokeObjectURL(formImagePreview);
    setFormImageFile(file);
    setFormImagePreview(URL.createObjectURL(file));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNameEn.trim()) return showToast('English product name is required');
    if (isNewProduct && !formImageFile) return showToast('Please upload a product photo');

    setSavingProduct(true);
    try {
      const fd = new FormData();
      fd.append('nameEn', formNameEn.trim());
      fd.append('nameAr', formNameAr.trim() || formNameEn.trim());
      fd.append('subtitleEn', formSubEn.trim());
      fd.append('subtitleAr', formSubAr.trim());
      fd.append('category', formCategory);
      fd.append('active', String(formActive));
      fd.append('featured', String(formFeatured));
      fd.append('zones', JSON.stringify(formZones));
      if (formImageFile) fd.append('image', formImageFile);

      if (isNewProduct) {
        await api.adminCreateProduct(fd);
        showToast('New giveaway item added!');
      } else if (editingProduct) {
        await api.adminUpdateProduct(editingProduct.id, fd);
        showToast('Product updated!');
      }

      await loadAdminData();
      onCatalogUpdated();
      setEditingProduct(null);
    } catch (err) {
      handleAdminError(err, 'Save failed');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleActive = async (p: Product) => {
    try {
      const fd = new FormData();
      fd.append('active', String(!p.active));
      await api.adminUpdateProduct(p.id, fd);
      await loadAdminData();
      onCatalogUpdated();
      showToast(!p.active ? 'Item is now visible' : 'Item hidden from storefront');
    } catch (err) {
      handleAdminError(err, 'Failed to toggle visibility');
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    if (!window.confirm(`Delete "${p.nameEn}" permanently?`)) return;
    try {
      await api.adminDeleteProduct(p.id);
      await loadAdminData();
      onCatalogUpdated();
      showToast('Item deleted');
    } catch (err) {
      handleAdminError(err, 'Failed to delete item');
    }
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandDraft) return;
    setSavingBrand(true);
    try {
      const fd = new FormData();
      Object.entries(brandDraft).forEach(([k, v]) => {
        if (k !== 'logoUrl' && typeof v === 'string') fd.append(k, v);
      });
      if (brandLogoFile) fd.append('logo', brandLogoFile);
      const res = await api.adminUpdateBrand(fd);
      if (brandLogoPreview.startsWith('blob:')) URL.revokeObjectURL(brandLogoPreview);
      setBrand(res.brand);
      setBrandDraft(res.brand);
      setBrandLogoFile(null);
      setBrandLogoPreview(res.brand.logoUrl);
      onCatalogUpdated();
      showToast('Brand & contact settings saved!');
    } catch (err) {
      handleAdminError(err, 'Failed to update brand');
    } finally {
      setSavingBrand(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPwd(true);
    try {
      const res = await api.adminChangePassword(currPwd, newPwd, newUsername);
      if (res.username) setNewUsername(res.username);
      setCurrPwd('');
      setNewPwd('');
      showToast('Admin credentials updated!');
    } catch (err) {
      handleAdminError(err, 'Credentials update failed');
    } finally {
      setSavingPwd(false);
    }
  };

  const handleUpdateQuoteStatus = async (id: string, status: QuoteRecord['status']) => {
    try {
      await api.adminUpdateQuote(id, { status });
      setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, status } : q)));
      showToast(`Quote marked as ${status}`);
    } catch (err) {
      handleAdminError(err, 'Failed to update quote');
    }
  };

  const handleDeleteQuote = async (id: string) => {
    if (!window.confirm('Delete this quote record?')) return;
    try {
      await api.adminDeleteQuote(id);
      setQuotes((prev) => prev.filter((q) => q.id !== id));
      showToast('Quote removed');
    } catch (err) {
      handleAdminError(err, 'Failed to delete quote');
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="vora-gold h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4">
        <div className="liquid-glass-strong w-full max-w-md rounded-[34px] p-7">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="ig-story-ring mb-3 h-16 w-16 rounded-full">
              <img
                src="/uploads/brand/vora-logo.png"
                alt="VORA"
                className="h-full w-full rounded-full bg-[#091933] object-cover"
              />
            </div>
            <h1 className="vora-text text-xl font-extrabold">VORA Admin Studio</h1>
            <p className="vora-text-muted mt-1 text-xs">
              Manage giveaway items, 4-corner logo print zones, branding & client quotes
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="vora-text-soft mb-1.5 block text-xs font-semibold">
                Admin Username
              </label>
              <div className="relative">
                <User className="vora-gold pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter admin username"
                  autoComplete="username"
                  className="vora-input w-full rounded-2xl py-3 pe-4 ps-10 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="vora-text-soft mb-1.5 block text-xs font-semibold">
                Admin Password
              </label>
              <div className="relative">
                <Lock className="vora-gold pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  autoComplete="current-password"
                  autoFocus
                  className="vora-input w-full rounded-2xl py-3 pe-4 ps-10 text-sm"
                />
              </div>
              {loginError && <p className="mt-2 text-xs text-rose-500">{loginError}</p>}
            </div>

            <button
              type="submit"
              disabled={loggingIn || !username.trim() || !password}
              className="gold-shimmer-btn flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm disabled:opacity-50"
            >
              {loggingIn && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Sign In to Admin</span>
            </button>

            <button
              type="button"
              onClick={onBackToStorefront}
              className="liquid-pill flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-semibold"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Storefront</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const newQuotesCount = quotes.filter((q) => q.status === 'new').length;

  return (
    <div dir="ltr" className="min-h-screen pb-16">
      {/* Admin Top Bar */}
      <header className="sticky top-2.5 z-40 mx-auto max-w-7xl px-2.5 sm:top-3 sm:px-6">
        <div className="liquid-glass-strong flex flex-col gap-2 rounded-[24px] px-3.5 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:rounded-full sm:px-4">
          <div className="flex items-center justify-between gap-2 sm:justify-start sm:gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onBackToStorefront}
                className="liquid-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
              >
                <ArrowLeft className="vora-gold h-3.5 w-3.5" />
                <span>Storefront</span>
              </button>
              <span className="vora-text text-sm font-extrabold tracking-wider">
                VORA <span className="vora-gold">ADMIN</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:hidden">
              <button
                type="button"
                onClick={onToggleTheme}
                className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full"
                title="Toggle Off-White / Grey Dark theme"
              >
                {theme === 'light' ? (
                  <Moon className="vora-gold h-3.5 w-3.5" />
                ) : (
                  <Sun className="vora-gold h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="liquid-pill vora-text-soft flex h-8 w-8 items-center justify-center rounded-full hover:text-rose-500"
                title="Log out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:overflow-visible sm:pb-0">
            <button
              type="button"
              onClick={() => setTab('catalog')}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === 'catalog' ? 'liquid-pill-active' : 'liquid-pill vora-text-soft'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              <span>Catalog ({products.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('brand')}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === 'brand' ? 'liquid-pill-active' : 'liquid-pill vora-text-soft'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              <span>Brand & Settings</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('quotes')}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === 'quotes' ? 'liquid-pill-active' : 'liquid-pill vora-text-soft'
              }`}
            >
              <ReceiptText className="h-3.5 w-3.5" />
              <span>Quotes</span>
              {newQuotesCount > 0 && (
                <span className="rounded-full bg-[#E4B86B] px-1.5 text-[10px] font-bold text-[#141C2C]">
                  {newQuotesCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="liquid-pill hidden h-8 w-8 items-center justify-center rounded-full sm:flex"
              title="Toggle Off-White / Grey Dark theme"
            >
              {theme === 'light' ? (
                <Moon className="vora-gold h-3.5 w-3.5" />
              ) : (
                <Sun className="vora-gold h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="liquid-pill vora-text-soft hidden h-8 w-8 items-center justify-center rounded-full hover:text-rose-500 sm:flex"
              title="Log out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div className="liquid-glass-strong fixed bottom-6 end-6 z-50 flex items-center gap-2 rounded-full border-[#C8923E]/50 px-4 py-2.5 text-xs font-bold vora-text shadow-2xl">
          <Check className="vora-gold h-4 w-4" />
          <span>{toast}</span>
        </div>
      )}

      <main className="mx-auto mt-6 max-w-7xl px-4 sm:px-6">
        {/* TAB 1: CATALOG MANAGER */}
        {tab === 'catalog' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="vora-text text-2xl font-extrabold">Giveaway Catalog</h1>
                <p className="vora-text-muted text-xs">
                  Upload new giveaway items, edit names/categories, or fine-tune 4-corner logo placement zones.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateModal}
                className="gold-shimmer-btn flex items-center gap-2 rounded-full px-5 py-2.5 text-xs"
              >
                <Plus className="h-4 w-4" />
                <span>Add New Item</span>
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((p) => (
                <div
                  key={p.id}
                  className={`liquid-glass flex flex-col overflow-hidden rounded-[24px] p-3 transition ${
                    p.active ? '' : 'opacity-55'
                  }`}
                >
                  <div className="relative flex aspect-[4/3.2] items-center justify-center overflow-hidden rounded-2xl border border-black/[0.04] bg-white p-2">
                    <img
                      src={p.imageUrl}
                      alt={p.nameEn}
                      className="max-h-full max-w-full object-contain"
                    />
                    <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#141C2C]/85 px-2 py-0.5 text-[10px] font-semibold text-[#F5D89B]">
                      <Layers className="h-3 w-3" />
                      {p.zones.length} zone{p.zones.length > 1 ? 's' : ''}
                    </span>
                    {!p.active && (
                      <span className="absolute end-2 top-2 rounded-full bg-rose-600/90 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Hidden
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex-1">
                    <div className="vora-gold text-[10px] font-bold uppercase tracking-wider">
                      {CATEGORY_LABELS[p.category]?.en || p.category}
                    </div>
                    <h3 className="vora-text mt-0.5 line-clamp-1 text-sm font-bold">
                      {p.nameEn}
                    </h3>
                    <p className="vora-text-muted line-clamp-1 text-xs">{p.nameAr}</p>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      className="liquid-pill flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold"
                    >
                      <Edit3 className="vora-gold h-3.5 w-3.5" />
                      <span>Edit & Zones</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleActive(p)}
                      className="liquid-pill vora-text-soft flex h-8 w-8 items-center justify-center rounded-full"
                      title={p.active ? 'Hide item' : 'Show item'}
                    >
                      {p.active ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(p)}
                      className="liquid-pill vora-text-muted flex h-8 w-8 items-center justify-center rounded-full hover:text-rose-500"
                      title="Delete item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: BRAND & SETTINGS */}
        {tab === 'brand' && brandDraft && (
          <div className="grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleSaveBrand}
              className="liquid-glass space-y-5 rounded-[28px] p-6 lg:col-span-2"
            >
              <div className="flex items-center justify-between">
                <h2 className="vora-text text-lg font-extrabold">Brand & Contact Settings</h2>
                <button
                  type="submit"
                  disabled={savingBrand}
                  className="gold-shimmer-btn flex items-center gap-1.5 rounded-full px-5 py-2 text-xs"
                >
                  {savingBrand ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>Save Changes</span>
                </button>
              </div>

              {/* Brand Logo Upload */}
              <div className="vora-subtle-surface flex flex-wrap items-center gap-4 rounded-2xl p-4">
                <div className="ig-story-ring h-20 w-20 rounded-full">
                  <img
                    src={brandLogoPreview || brand?.logoUrl}
                    alt="Brand Logo"
                    className="h-full w-full rounded-full bg-[#091933] object-cover"
                  />
                </div>
                <div>
                  <p className="vora-text text-sm font-bold">VORA Brand Logo</p>
                  <p className="vora-text-muted text-xs">
                    Displayed in navigation, profile header & exported Catalog Sheets
                  </p>
                  <label className="liquid-pill vora-gold mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload New Logo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setBrandLogoFile(f);
                          setBrandLogoPreview(URL.createObjectURL(f));
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    Brand Name
                  </label>
                  <input
                    type="text"
                    value={brandDraft.name}
                    onChange={(e) => setBrandDraft({ ...brandDraft, name: e.target.value })}
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    Instagram Handle
                  </label>
                  <input
                    type="text"
                    value={brandDraft.instagramHandle}
                    onChange={(e) =>
                      setBrandDraft({ ...brandDraft, instagramHandle: e.target.value })
                    }
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    Headline (English)
                  </label>
                  <input
                    type="text"
                    value={brandDraft.headlineEn}
                    onChange={(e) =>
                      setBrandDraft({ ...brandDraft, headlineEn: e.target.value })
                    }
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    Headline (Arabic)
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={brandDraft.headlineAr}
                    onChange={(e) =>
                      setBrandDraft({ ...brandDraft, headlineAr: e.target.value })
                    }
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    Bio (English)
                  </label>
                  <input
                    type="text"
                    value={brandDraft.bioEn}
                    onChange={(e) => setBrandDraft({ ...brandDraft, bioEn: e.target.value })}
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    Bio (Arabic)
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={brandDraft.bioAr}
                    onChange={(e) => setBrandDraft({ ...brandDraft, bioAr: e.target.value })}
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    WhatsApp Number (digits w/ country code)
                  </label>
                  <input
                    type="text"
                    value={brandDraft.whatsappNumber}
                    onChange={(e) =>
                      setBrandDraft({ ...brandDraft, whatsappNumber: e.target.value })
                    }
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    WhatsApp Display Text
                  </label>
                  <input
                    type="text"
                    value={brandDraft.whatsappDisplay}
                    onChange={(e) =>
                      setBrandDraft({ ...brandDraft, whatsappDisplay: e.target.value })
                    }
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    Instagram URL
                  </label>
                  <input
                    type="url"
                    value={brandDraft.instagramUrl}
                    onChange={(e) =>
                      setBrandDraft({ ...brandDraft, instagramUrl: e.target.value })
                    }
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </form>

            {/* Change Admin Password */}
            <form
              onSubmit={handleChangePassword}
              className="liquid-glass h-fit space-y-4 rounded-[28px] p-6"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="vora-gold h-4 w-4" />
                <h2 className="vora-text text-base font-extrabold">Admin Security</h2>
              </div>
              <p className="vora-text-muted text-xs">
                Update the username and password used to access <code className="vora-gold font-bold">/admin</code>.
              </p>

              <input
                type="text"
                placeholder="Admin username"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                minLength={3}
                required
                className="vora-input w-full rounded-xl px-3 py-2.5 text-sm"
              />
              <input
                type="password"
                placeholder="Current password"
                value={currPwd}
                onChange={(e) => setCurrPwd(e.target.value)}
                required
                className="vora-input w-full rounded-xl px-3 py-2.5 text-sm"
              />
              <input
                type="password"
                placeholder="New password (min 8 chars)"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                minLength={8}
                required
                className="vora-input w-full rounded-xl px-3 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={savingPwd}
                className="liquid-pill vora-gold flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-bold"
              >
                {savingPwd && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Update Password</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: QUOTE REQUESTS LOG */}
        {tab === 'quotes' && (
          <div className="space-y-4">
            <div>
              <h1 className="vora-text text-2xl font-extrabold">Client Quote Requests</h1>
              <p className="vora-text-muted text-xs">
                Every shortlist sent to WhatsApp or Instagram is automatically logged here.
              </p>
            </div>

            {quotes.length === 0 ? (
              <div className="liquid-glass vora-text-muted rounded-[28px] p-12 text-center text-sm">
                No quote requests yet. When a client shortlists items and clicks WhatsApp or Instagram DM, it will show up here automatically.
              </div>
            ) : (
              <div className="space-y-3">
                {quotes.map((q) => (
                  <div key={q.id} className="liquid-glass rounded-[24px] p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="vora-text text-sm font-bold">
                            {q.companyName || q.clientName || 'Anonymous Visitor'}
                          </span>
                          {q.clientName && q.companyName && (
                            <span className="vora-text-soft text-xs">({q.clientName})</span>
                          )}
                          <span className="vora-gold rounded-full bg-[var(--vora-gold-soft)] px-2.5 py-0.5 text-[10px] font-bold uppercase">
                            {q.channel}
                          </span>
                        </div>
                        <p className="vora-text-muted mt-0.5 text-xs">
                          {new Date(q.createdAt).toLocaleString()} {q.phone ? `· ${q.phone}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={q.status}
                          onChange={(e) =>
                            handleUpdateQuoteStatus(q.id, e.target.value as QuoteRecord['status'])
                          }
                          className="vora-select vora-gold rounded-full px-3 py-1 text-xs font-bold"
                        >
                          <option value="new">New</option>
                          <option value="contacted">Contacted</option>
                          <option value="quoted">Quoted</option>
                          <option value="closed">Closed</option>
                        </select>

                        {q.phone && (
                          <a
                            href={`https://wa.me/${formatWhatsAppDigits(q.phone)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="liquid-pill flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Reply</span>
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDeleteQuote(q.id)}
                          className="liquid-pill vora-text-muted flex h-7 w-7 items-center justify-center rounded-full hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {q.items.map((it, idx) => (
                        <span
                          key={idx}
                          className="vora-subtle-surface vora-text rounded-xl px-2.5 py-1 text-xs"
                        >
                          {it.nameEn} · <strong className="vora-gold">{it.quantity} pcs</strong>{' '}
                          <span className="vora-text-muted">({it.finish})</span>
                        </span>
                      ))}
                    </div>

                    {q.notes && (
                      <p className="vora-subtle-surface vora-text-soft mt-2.5 rounded-xl px-3 py-2 text-xs">
                        Note: {q.notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Product Create / Edit + 4-Corner Zone Editor Modal */}
      {editingProduct && (
        <div
          onClick={() => setEditingProduct(null)}
          className="vora-scrim fixed inset-0 z-50 flex items-end justify-center p-0 backdrop-blur-md sm:items-center sm:p-6"
        >
          <form
            onSubmit={handleSaveProduct}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong flex max-h-[95dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-[30px] sm:max-h-[94vh] sm:rounded-[34px]"
          >
            <div className="vora-border flex items-center justify-between border-b px-4 py-3.5 sm:px-6 sm:py-4">
              <h2 className="vora-text truncate text-base font-extrabold sm:text-lg">
                {isNewProduct ? 'Add New Giveaway Item' : `Edit: ${editingProduct.nameEn}`}
              </h2>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="liquid-pill flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:space-y-6 sm:p-6">
              {/* Metadata Inputs */}
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    Product Name (English) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formNameEn}
                    onChange={(e) => setFormNameEn(e.target.value)}
                    placeholder="e.g. Executive Leather Notebook"
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    Product Name (Arabic)
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={formNameAr}
                    onChange={(e) => setFormNameAr(e.target.value)}
                    placeholder="مثال: نوت بوك جلدي فاخر"
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    Subtitle / Specs (English)
                  </label>
                  <input
                    type="text"
                    value={formSubEn}
                    onChange={(e) => setFormSubEn(e.target.value)}
                    placeholder="Material, capacity, print technique..."
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    Subtitle / Specs (Arabic)
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={formSubAr}
                    onChange={(e) => setFormSubAr(e.target.value)}
                    className="vora-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="vora-text-muted mb-1 block text-xs font-medium">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as Product['category'])}
                    className="vora-select w-full rounded-xl px-3 py-2 text-sm"
                  >
                    {CATEGORY_LIST.map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat].en} / {CATEGORY_LABELS[cat].ar}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-end gap-4 pb-1">
                  <label className="liquid-pill vora-gold inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold">
                    <Upload className="h-4 w-4" />
                    <span>{formImagePreview ? 'Replace Photo' : 'Upload Product Photo *'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleProductFile}
                      className="hidden"
                    />
                  </label>

                  <label className="vora-text flex cursor-pointer items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={formActive}
                      onChange={(e) => setFormActive(e.target.checked)}
                      className="h-4 w-4 accent-[#C8923E]"
                    />
                    <span>Visible</span>
                  </label>

                  <label className="vora-text flex cursor-pointer items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={formFeatured}
                      onChange={(e) => setFormFeatured(e.target.checked)}
                      className="h-4 w-4 accent-[#C8923E]"
                    />
                    <span>Featured</span>
                  </label>
                </div>
              </div>

              {/* Interactive 4-Corner Print-Zone Calibrator */}
              <div className="vora-border border-t pt-5">
                <h3 className="vora-text mb-3 text-sm font-extrabold">
                  4-Corner Logo Print-Zone Calibrator
                </h3>
                {formImagePreview ? (
                  <ZoneEditor
                    imageUrl={formImagePreview}
                    zones={formZones}
                    onChangeZones={setFormZones}
                  />
                ) : (
                  <div className="vora-subtle-surface vora-text-muted rounded-2xl border-dashed p-10 text-center text-xs">
                    Upload a product photo above to visually drag and calibrate where client logos will appear.
                  </div>
                )}
              </div>
            </div>

            <div className="vora-border pb-safe flex items-center justify-end gap-2.5 border-t px-4 py-3.5 sm:px-6 sm:py-4">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="liquid-pill rounded-full px-5 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="gold-shimmer-btn flex items-center gap-2 rounded-full px-6 py-2 text-xs disabled:opacity-50"
              >
                {savingProduct ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>{isNewProduct ? 'Publish Item' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
