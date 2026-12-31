import { estimateDeliveryFromHyderabad } from './deliveryEstimator.js';

export const DEFAULT_GCR_MERCHANT_ID = 5949492143;

export const GCR_OPT_IN_STYLES = [
  'CENTER_DIALOG',
  'BOTTOM_RIGHT_DIALOG',
  'BOTTOM_LEFT_DIALOG',
  'TOP_RIGHT_DIALOG',
  'TOP_LEFT_DIALOG',
  'BOTTOM_TRAY'
];

export const GCR_BADGE_POSITIONS = [
  'BOTTOM_RIGHT',
  'BOTTOM_LEFT'
];

const COUNTRY_NAME_TO_ISO = {
  india: 'IN',
  bharat: 'IN',
  'united states': 'US',
  'united states of america': 'US',
  usa: 'US',
  'united kingdom': 'GB',
  uk: 'GB',
  'great britain': 'GB',
  canada: 'CA',
  australia: 'AU',
  uae: 'AE',
  'united arab emirates': 'AE',
  singapore: 'SG',
  germany: 'DE',
  france: 'FR',
  'saudi arabia': 'SA',
  qatar: 'QA',
  kuwait: 'KW',
  oman: 'OM',
  malaysia: 'MY',
  japan: 'JP',
  netherlands: 'NL',
  spain: 'ES',
  italy: 'IT',
  'new zealand': 'NZ'
};

const renderedOptInOrderIds = new Set();
let renderedBadgeSignature = '';

export function normalizeIsoCountryCode(rawCountry = 'India') {
  const clean = String(rawCountry || '').trim();
  if (!clean) return 'IN';
  const mapped = COUNTRY_NAME_TO_ISO[clean.toLowerCase()];
  if (mapped) return mapped;
  if (/^[A-Za-z]{2}$/.test(clean)) return clean.toUpperCase();
  return 'IN';
}

export function isValidNumericGtin(rawBarcode) {
  const clean = String(rawBarcode || '').replace(/[\s-]/g, '').trim();
  if (!/^\d{8,14}$/.test(clean)) return null;
  if (/^0+$/.test(clean)) return null;
  return clean;
}

export function sanitizeCustomerEmail(rawEmail = '') {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email) return '';
  if (/@valuelifeessentials\.com$/i.test(email) || /@temporary\.com$/i.test(email)) {
    return '';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return '';
  return email;
}

export function estimateDeliveryIsoDate(pincode, stateName = '', baseDate = new Date()) {
  const est = estimateDeliveryFromHyderabad(pincode, stateName);
  const daysToAdd = Math.max(1, Number(est?.maxDays || 3));
  const d = new Date(baseDate.getTime());
  let added = 0;
  while (added < daysToAdd) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) {
      added++;
    }
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function extractPurchasedGtins(items = [], catalogProducts = []) {
  const catalogById = new Map();
  for (const prod of catalogProducts || []) {
    if (prod?.id) catalogById.set(Number(prod.id), prod);
  }

  const seen = new Set();
  const result = [];

  for (const item of items || []) {
    if (!item) continue;
    const prodId = Number(item.product_id || item.id);
    const catalogProd = prodId ? catalogById.get(prodId) : null;
    const variantId = item.variant_id || item.variantId;
    const catalogVar = (variantId && Array.isArray(catalogProd?.variants))
      ? catalogProd.variants.find((v) => Number(v.id) === Number(variantId))
      : null;

    const candidates = [
      item.gtin,
      item.barcode,
      catalogVar?.barcode,
      catalogProd?.barcode
    ];

    for (const rawCode of candidates) {
      const gtin = isValidNumericGtin(rawCode);
      if (gtin && !seen.has(gtin)) {
        seen.add(gtin);
        result.push({ gtin });
        break;
      }
    }
  }

  return result;
}

export function buildGcrOptInPayload({
  order,
  customerForm = {},
  currentUser = null,
  cart = [],
  products = [],
  settings = {}
} = {}) {
  if (!order) return null;
  if (settings && settings.gcr_enabled !== undefined && Number(settings.gcr_enabled) === 0) {
    return null;
  }

  const merchantId = Number(settings?.gcr_merchant_id || DEFAULT_GCR_MERCHANT_ID);
  if (!Number.isFinite(merchantId) || merchantId <= 0) return null;

  const orderId = String(order.order_number || order.orderNumber || order.order_id || order.id || '').trim();
  if (!orderId) return null;

  const email = [
    order.customer_email,
    order.email,
    customerForm?.email,
    currentUser?.email
  ]
    .map(sanitizeCustomerEmail)
    .find(Boolean) || '';

  if (!email) return null;

  const deliveryCountry = normalizeIsoCountryCode(
    order.country || customerForm?.country || 'India'
  );
  const estimatedDeliveryDate = estimateDeliveryIsoDate(
    order.shipping_pincode || customerForm?.pincode,
    order.shipping_state || customerForm?.state
  );

  const payload = {
    merchant_id: merchantId,
    order_id: orderId,
    email,
    delivery_country: deliveryCountry,
    estimated_delivery_date: estimatedDeliveryDate
  };

  const rawStyle = String(settings?.gcr_opt_in_style || '').trim().toUpperCase();
  if (GCR_OPT_IN_STYLES.includes(rawStyle) && rawStyle !== 'CENTER_DIALOG') {
    payload.opt_in_style = rawStyle;
  }

  const itemList = Array.isArray(order.items) && order.items.length > 0 ? order.items : cart;
  const gtinProducts = extractPurchasedGtins(itemList, products);
  if (gtinProducts.length > 0) {
    payload.products = gtinProducts;
  }

  return payload;
}

function ensureGapiPlatformScript(onloadCallbackName = 'renderOptIn') {
  if (typeof document === 'undefined') return null;
  const existing = document.getElementById('vl-gcr-platform-js');
  if (existing) return existing;

  const script = document.createElement('script');
  script.id = 'vl-gcr-platform-js';
  script.src = `https://apis.google.com/js/platform.js?onload=${onloadCallbackName}`;
  script.async = true;
  script.defer = true;
  (document.body || document.head).appendChild(script);
  return script;
}

export function triggerGoogleCustomerReviewsOptIn(payload) {
  if (!payload || typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (renderedOptInOrderIds.has(payload.order_id)) return false;

  const executeOptIn = () => {
    if (!window.gapi || typeof window.gapi.load !== 'function') return;
    if (renderedOptInOrderIds.has(payload.order_id)) return;
    renderedOptInOrderIds.add(payload.order_id);

    window.gapi.load('surveyoptin', () => {
      if (window.gapi?.surveyoptin?.render) {
        window.gapi.surveyoptin.render(payload);
        window.__VL_LAST_GCR_OPTIN = payload;
      }
    });
  };

  window.renderOptIn = executeOptIn;

  if (window.gapi && typeof window.gapi.load === 'function') {
    executeOptIn();
  } else {
    const existingScript = document.getElementById('vl-gcr-platform-js');
    if (existingScript) {
      existingScript.addEventListener('load', executeOptIn, { once: true });
    } else {
      ensureGapiPlatformScript('renderOptIn');
    }
  }

  return true;
}

export function syncGoogleCustomerReviewsBadge(settings = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.body) return;

  const enabled = Number(settings?.gcr_badge_enabled || 0) === 1;
  const existingBadge = document.getElementById('vl-gcr-badge-container');

  if (!enabled) {
    renderedBadgeSignature = '';
    if (existingBadge) existingBadge.remove();
    return;
  }

  const merchantId = Number(settings?.gcr_merchant_id || DEFAULT_GCR_MERCHANT_ID);
  if (!Number.isFinite(merchantId) || merchantId <= 0) return;

  const rawPos = String(settings?.gcr_badge_position || 'BOTTOM_RIGHT').trim().toUpperCase();
  const position = GCR_BADGE_POSITIONS.includes(rawPos) ? rawPos : 'BOTTOM_RIGHT';
  const sig = `${merchantId}:${position}`;
  if (sig === renderedBadgeSignature && existingBadge) return;
  renderedBadgeSignature = sig;

  const renderBadge = () => {
    if (!window.gapi || typeof window.gapi.load !== 'function') return;
    let container = document.getElementById('vl-gcr-badge-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'vl-gcr-badge-container';
      document.body.appendChild(container);
    }
    window.gapi.load('ratingbadge', () => {
      if (window.gapi?.ratingbadge?.render) {
        window.gapi.ratingbadge.render(container, {
          merchant_id: merchantId,
          position
        });
      }
    });
  };

  window.renderBadge = renderBadge;

  if (window.gapi && typeof window.gapi.load === 'function') {
    renderBadge();
  } else {
    const existingScript = document.getElementById('vl-gcr-platform-js');
    if (existingScript) {
      existingScript.addEventListener('load', renderBadge, { once: true });
    } else {
      ensureGapiPlatformScript('renderBadge');
    }
  }
}

export function resetGcrStateForTests() {
  renderedOptInOrderIds.clear();
  renderedBadgeSignature = '';
}
