/**
 * ValueLife Essentials — Dynamic Head & Tracking Code Injector
 * Synchronizes GA4 / Google Ads, Google Tag Manager, Meta Pixel,
 * Search Console verification meta tag, and custom <head>/<body> HTML
 * snippets loaded from /api/settings across all SPA routes.
 */

import { syncGoogleCustomerReviewsBadge } from './googleCustomerReviews';

const MANAGED_ATTR = 'data-vl-dynamic-head';
const MANAGED_BODY_ATTR = 'data-vl-dynamic-body';

let lastAppliedSignature = '';
let lastTrackedUrl = '';

export function extractGoogleSiteVerificationToken(raw = '') {
  const val = String(raw || '').trim();
  if (!val) return '';
  const match = val.match(/content\s*=\s*["']([^"']+)["']/i);
  return (match ? match[1] : val).trim();
}

export function normalizeIdList(raw = '', pattern = null) {
  const parts = String(raw || '')
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const unique = [];
  const seen = new Set();
  for (const id of parts) {
    if (pattern && !pattern.test(id)) continue;
    const key = id.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(id);
  }
  return unique;
}

function createExecutableScript({ src = '', inlineCode = '', attributes = {}, attrFlag = MANAGED_ATTR }) {
  const script = document.createElement('script');
  for (const [k, v] of Object.entries(attributes || {})) {
    if (k.toLowerCase() === 'src') continue;
    if (v === '' || v === null || v === undefined) script.setAttribute(k, '');
    else script.setAttribute(k, v);
  }
  if (src) {
    script.src = src;
    if (!attributes.async && !attributes.defer) script.async = true;
  } else if (inlineCode) {
    script.textContent = inlineCode;
  }
  script.setAttribute(attrFlag, '1');
  return script;
}

function clearDynamicNodes() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll(`[${MANAGED_ATTR}], [${MANAGED_BODY_ATTR}]`).forEach((el) => el.remove());
}

function injectParsedHtmlNodes(rawHtml, targetContainer, attrFlag) {
  const cleanHtml = String(rawHtml || '').trim();
  if (!cleanHtml || typeof DOMParser === 'undefined' || !targetContainer) return;

  const doc = new DOMParser().parseFromString(cleanHtml, 'text/html');
  const collected = [
    ...Array.from(doc.head?.childNodes || []),
    ...Array.from(doc.body?.childNodes || [])
  ];

  for (const node of collected) {
    if (node.nodeType === 8) continue; // skip HTML comments
    if (node.nodeType !== 1) continue; // skip bare stray text nodes outside tags

    const tag = node.tagName.toUpperCase();
    if (tag === 'SCRIPT') {
      const attrs = {};
      for (const attr of Array.from(node.attributes || [])) {
        attrs[attr.name] = attr.value;
      }
      const src = node.getAttribute('src');
      if (src) {
        const existingStatic = Array.from(document.querySelectorAll('script[src]')).some(
          (s) => !s.hasAttribute(attrFlag) && s.getAttribute('src') === src
        );
        if (existingStatic) continue;
      }
      const execScript = createExecutableScript({
        src: src || '',
        inlineCode: node.textContent || '',
        attributes: attrs,
        attrFlag
      });
      targetContainer.appendChild(execScript);
      continue;
    }

    if (tag === 'META' && String(node.getAttribute('name') || '').toLowerCase() === 'google-site-verification') {
      const content = node.getAttribute('content');
      if (content) {
        const existingMeta = document.head.querySelector('meta[name="google-site-verification"]');
        if (existingMeta) {
          existingMeta.setAttribute('content', content);
          continue;
        }
      }
    }

    const cloned = document.importNode(node, true);
    cloned.setAttribute(attrFlag, '1');
    targetContainer.appendChild(cloned);
  }
}

export function resetDynamicHeadStateForTests() {
  lastAppliedSignature = '';
  lastTrackedUrl = '';
  clearDynamicNodes();
}

export function applyDynamicHeadSettings(settings) {
  if (!settings || typeof document === 'undefined' || !document.head) return;

  const signature = JSON.stringify({
    ga: settings.google_analytics_id || '',
    pixel: settings.meta_pixel_id || '',
    gtm: settings.gtm_container_id || '',
    gsc: settings.google_site_verification || '',
    head: settings.custom_head_code || '',
    body: settings.custom_body_code || '',
    gcrBadge: `${settings.gcr_badge_enabled || 0}:${settings.gcr_merchant_id || ''}:${settings.gcr_badge_position || ''}`
  });

  if (signature === lastAppliedSignature) return;
  lastAppliedSignature = signature;

  clearDynamicNodes();

  // 1. Google Search Console site verification meta tag
  const gscToken = extractGoogleSiteVerificationToken(settings.google_site_verification);
  if (gscToken) {
    const existingGsc = document.head.querySelector('meta[name="google-site-verification"]');
    if (existingGsc) {
      existingGsc.setAttribute('content', gscToken);
    } else {
      const meta = document.createElement('meta');
      meta.setAttribute('name', 'google-site-verification');
      meta.setAttribute('content', gscToken);
      meta.setAttribute(MANAGED_ATTR, '1');
      document.head.appendChild(meta);
    }
  }

  // 2. Google Tag Manager (avoid duplicate container init if static index.html already loaded same ID)
  const gtmIds = normalizeIdList(settings.gtm_container_id, /^GTM-[A-Z0-9]+$/i);
  for (const gtmId of gtmIds) {
    const alreadyLoadedStatic = Boolean(
      window.google_tag_manager?.[gtmId] ||
      Array.from(document.querySelectorAll('script')).some((s) =>
        !s.hasAttribute(MANAGED_ATTR) &&
        ((s.getAttribute('src') || '').includes(`id=${gtmId}`) || (s.textContent || '').includes(gtmId))
      )
    );
    if (!alreadyLoadedStatic) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
      const gtmScript = createExecutableScript({
        src: `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`
      });
      document.head.appendChild(gtmScript);
    }
  }

  // 3. Google Analytics / Google Ads (gtag.js)
  const gaIds = normalizeIdList(settings.google_analytics_id, /^(G|AW|GT|DC|UA)-[A-Z0-9-]+$/i);
  if (gaIds.length > 0) {
    const primaryGa = gaIds[0];
    const hasGtagScript = Array.from(document.querySelectorAll('script[src]')).some((s) =>
      (s.getAttribute('src') || '').includes(`googletagmanager.com/gtag/js?id=${primaryGa}`)
    );
    if (!hasGtagScript) {
      document.head.appendChild(
        createExecutableScript({
          src: `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(primaryGa)}`
        })
      );
    }
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function gtag() {
        window.dataLayer.push(arguments);
      };
    }
    window.gtag('js', new Date());
    for (const id of gaIds) {
      window.gtag('config', id);
    }
  }

  // 4. Meta (Facebook) Pixel
  const pixelIds = normalizeIdList(settings.meta_pixel_id, /^\d{6,25}$/);
  if (pixelIds.length > 0) {
    if (typeof window.fbq !== 'function') {
      const n = function () {
        if (n.callMethod) n.callMethod.apply(n, arguments);
        else n.queue.push(arguments);
      };
      if (!window._fbq) window._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = '2.0';
      n.queue = [];
      window.fbq = n;
      document.head.appendChild(
        createExecutableScript({
          src: 'https://connect.facebook.net/en_US/fbevents.js'
        })
      );
    }
    for (const pid of pixelIds) {
      window.fbq('init', pid);
    }
    window.fbq('track', 'PageView');
  }

  // 5. Custom Header HTML / Links (<script>, <meta>, <link>, <style>, <noscript>)
  if (settings.custom_head_code) {
    injectParsedHtmlNodes(settings.custom_head_code, document.head, MANAGED_ATTR);
  }

  // 6. Custom Body HTML / <noscript> / Widgets
  if (settings.custom_body_code && document.body) {
    injectParsedHtmlNodes(settings.custom_body_code, document.body, MANAGED_BODY_ATTR);
  }

  // 7. Google Customer Reviews Rating Badge (when enabled in Admin)
  syncGoogleCustomerReviewsBadge(settings);

  lastTrackedUrl = typeof window !== 'undefined' ? window.location.pathname + window.location.search : '';
}

export function trackDynamicPageView(settings) {
  if (!settings || typeof window === 'undefined') return;
  const currentUrl = window.location.pathname + window.location.search;
  if (!currentUrl || currentUrl === lastTrackedUrl) return;
  lastTrackedUrl = currentUrl;

  const gaIds = normalizeIdList(settings.google_analytics_id, /^(G|AW|GT|DC|UA)-[A-Z0-9-]+$/i);
  if (gaIds.length > 0 && typeof window.gtag === 'function') {
    for (const id of gaIds) {
      window.gtag('config', id, { page_path: currentUrl });
    }
  }

  const pixelIds = normalizeIdList(settings.meta_pixel_id, /^\d{6,25}$/);
  if (pixelIds.length > 0 && typeof window.fbq === 'function') {
    window.fbq('track', 'PageView');
  }
}
