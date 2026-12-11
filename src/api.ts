import { BrandConfig, Product, QuoteRecord } from './types';

const TOKEN_KEY = 'vora_admin_jwt';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, { ...init, headers, credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && url.startsWith('/api/admin')) setStoredToken(null);
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export const api = {
  getCatalog: () => apiFetch<{ brand: BrandConfig; products: Product[] }>('/api/catalog'),

  submitQuote: (payload: {
    clientName: string;
    companyName: string;
    phone: string;
    channel: 'whatsapp' | 'instagram';
    lang: 'en' | 'ar';
    notes: string;
    items: Array<{
      productId: string;
      nameEn: string;
      nameAr: string;
      quantity: number;
      finish: string;
    }>;
  }) =>
    apiFetch<{ quote: { id: string } }>('/api/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      // keepalive lets the log request finish even while the browser navigates to WhatsApp/IG
      keepalive: true,
    }),

  adminMe: () => apiFetch<{ authenticated: boolean; username?: string }>('/api/admin/me'),

  adminLogin: async (username: string, password: string) => {
    const res = await apiFetch<{ ok: boolean; token: string; username: string }>(
      '/api/admin/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      }
    );
    setStoredToken(res.token);
    return res;
  },

  adminLogout: async () => {
    await apiFetch('/api/admin/logout', { method: 'POST' }).catch(() => {});
    setStoredToken(null);
  },

  adminChangePassword: async (
    currentPassword: string,
    newPassword: string,
    newUsername?: string
  ) => {
    const res = await apiFetch<{ ok: boolean; token: string; username: string }>(
      '/api/admin/password',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword, newUsername }),
      }
    );
    // Server rotates the signing secret on password change; store the fresh session token
    if (res.token) setStoredToken(res.token);
    return res;
  },

  adminGetCatalog: () =>
    apiFetch<{ brand: BrandConfig; products: Product[] }>('/api/admin/catalog'),

  adminCreateProduct: (formData: FormData) =>
    apiFetch<{ product: Product }>('/api/admin/products', {
      method: 'POST',
      body: formData,
    }),

  adminUpdateProduct: (id: string, formData: FormData) =>
    apiFetch<{ product: Product }>(`/api/admin/products/${id}`, {
      method: 'PUT',
      body: formData,
    }),

  adminDeleteProduct: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/products/${id}`, {
      method: 'DELETE',
    }),

  adminUpdateBrand: (formData: FormData) =>
    apiFetch<{ brand: BrandConfig }>('/api/admin/brand', {
      method: 'PUT',
      body: formData,
    }),

  adminGetQuotes: () => apiFetch<{ quotes: QuoteRecord[] }>('/api/admin/quotes'),

  adminUpdateQuote: (id: string, body: { status?: QuoteRecord['status']; adminNote?: string }) =>
    apiFetch<{ quote: QuoteRecord }>(`/api/admin/quotes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  adminDeleteQuote: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/quotes/${id}`, {
      method: 'DELETE',
    }),
};
