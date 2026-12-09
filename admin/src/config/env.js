/**
 * ValueLife Essentials — Standalone Admin Environment Configuration Resolver
 * Centralizes all Vite environment variable resolution and provides intelligent fallbacks.
 */

const isBrowser = typeof window !== 'undefined';

function resolveApiBaseUrl() {
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, '');
  }

  if (isBrowser) {
    const { hostname, protocol } = window.location;
    // Local development
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:5000';
    }
    // Production on Hostinger / custom domain: API is at root domain or /api
    return `${protocol}//${hostname}`;
  }

  return '';
}

function resolveStorefrontUrl() {
  const envUrl = import.meta.env.VITE_STOREFRONT_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, '');
  }

  if (isBrowser) {
    const { hostname } = window.location;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:5173';
    }
  }

  return 'https://valuelifeessentials.com';
}

export const ADMIN_ENV = {
  API_BASE_URL: resolveApiBaseUrl(),
  STOREFRONT_URL: resolveStorefrontUrl(),
  STORE_DOMAIN: import.meta.env.VITE_STORE_DOMAIN || 'valuelifeessentials.com',
  DEFAULT_GSTIN: import.meta.env.VITE_STORE_GSTIN || import.meta.env.VITE_DEFAULT_GSTIN || '36AAPFV4767N1Z4',
  DEFAULT_STORE_STATE: import.meta.env.VITE_DEFAULT_STORE_STATE || 'Telangana',
  IS_DEV: Boolean(import.meta.env.DEV),
  IS_PROD: Boolean(import.meta.env.PROD)
};

export function normalizeProductHandle(value = '') {
  return String(value || '')
    .replace(/^(https?:\/\/[^/]+)?\/?(products?\/)?/i, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function resolveProductHandle(productOrForm = {}, fallbackSlug = null) {
  if (fallbackSlug && String(fallbackSlug).trim()) {
    const cleanFallback = normalizeProductHandle(fallbackSlug);
    if (cleanFallback) return cleanFallback;
  }
  const candidate =
    productOrForm?.url_handle !== undefined && productOrForm?.url_handle !== null && String(productOrForm.url_handle).trim() !== ''
      ? productOrForm.url_handle
      : productOrForm?.slug;
  const cleanCandidate = normalizeProductHandle(candidate);
  if (cleanCandidate) return cleanCandidate;

  const titleHandle = normalizeProductHandle(productOrForm?.title || productOrForm?.name || '');
  if (titleHandle) return titleHandle;

  return productOrForm?.id ? String(productOrForm.id) : 'product';
}

export function getProductLiveUrl(productOrForm = {}, fallbackSlug = null) {
  const base = resolveStorefrontUrl() || 'https://valuelifeessentials.com';
  const handle = resolveProductHandle(productOrForm, fallbackSlug);
  return `${base}/products/${encodeURIComponent(handle)}`;
}

export default ADMIN_ENV;
