import React, { useState } from 'react';
import {
  Code2,
  Activity,
  Search,
  Share2,
  Save,
  Loader2,
  CheckCircle2,
  Sparkles,
  ExternalLink,
  AlertTriangle,
  Star
} from 'lucide-react';

function extractVerificationPreview(raw = '') {
  const val = String(raw || '').trim();
  if (!val) return '';
  const match = val.match(/content\s*=\s*["']([^"']+)["']/i);
  return match ? match[1].trim() : val;
}

function splitIdList(raw = '') {
  return String(raw || '')
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const SAMPLE_SNIPPETS = {
  ga4: `<!-- Google Analytics (GA4) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-XXXXXXXXXX');
</script>`,
  meta: `<!-- Meta Pixel Code -->
<script>
  !function(f,b,e,v,n,t,s)
  {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};
  if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
  n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];
  s.parentNode.insertBefore(t,s)}(window, document,'script',
  'https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', 'YOUR_PIXEL_ID');
  fbq('track', 'PageView');
</script>`,
  gsc: `<meta name="google-site-verification" content="YOUR_VERIFICATION_CODE" />`,
  clarity: `<!-- Microsoft Clarity / Verification Link -->
<meta name="msvalidate.01" content="YOUR_BING_OR_META_CODE" />`
};

export default function HeaderLinksTab({
  settingsForm = {},
  setSettingsForm,
  adminFetch,
  setSettings,
  onUpdateSettings,
  showToast
}) {
  const [saving, setSaving] = useState(false);

  const gaIds = splitIdList(settingsForm.google_analytics_id);
  const pixelIds = splitIdList(settingsForm.meta_pixel_id);
  const gtmIds = splitIdList(settingsForm.gtm_container_id);
  const gscToken = extractVerificationPreview(settingsForm.google_site_verification);
  const customHead = String(settingsForm.custom_head_code || '');
  const customBody = String(settingsForm.custom_body_code || '');
  const gcrEnabled = settingsForm.gcr_enabled !== undefined ? Number(settingsForm.gcr_enabled) === 1 : true;
  const gcrMerchantId = String(settingsForm.gcr_merchant_id || '5949492143');
  const gcrOptInStyle = String(settingsForm.gcr_opt_in_style || 'CENTER_DIALOG');
  const gcrBadgeEnabled = Number(settingsForm.gcr_badge_enabled || 0) === 1;
  const gcrBadgePosition = String(settingsForm.gcr_badge_position || 'BOTTOM_RIGHT');

  const customHeadLooksLikePlainText =
    customHead.trim().length > 0 && !/<(script|meta|link|style|noscript|!--)/i.test(customHead);

  const activeIntegrationsCount =
    (gaIds.length > 0 ? 1 : 0) +
    (pixelIds.length > 0 ? 1 : 0) +
    (gtmIds.length > 0 ? 1 : 0) +
    (gscToken ? 1 : 0) +
    (gcrEnabled && gcrMerchantId ? 1 : 0) +
    (customHead.trim() ? 1 : 0) +
    (customBody.trim() ? 1 : 0);

  const handleFieldChange = (field, value) => {
    if (typeof setSettingsForm === 'function') {
      setSettingsForm((prev) => ({ ...(prev || {}), [field]: value }));
    }
  };

  const appendSampleSnippet = (snippet) => {
    const existing = String(settingsForm.custom_head_code || '').trim();
    const next = existing ? `${existing}\n\n${snippet}` : snippet;
    handleFieldChange('custom_head_code', next);
  };

  const handleSave = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!adminFetch) return;
    setSaving(true);
    try {
      const payload = {
        ...settingsForm,
        google_analytics_id: String(settingsForm.google_analytics_id || '').trim(),
        meta_pixel_id: String(settingsForm.meta_pixel_id || '').trim(),
        gtm_container_id: String(settingsForm.gtm_container_id || '').trim(),
        google_site_verification: String(settingsForm.google_site_verification || '').trim(),
        custom_head_code: String(settingsForm.custom_head_code || ''),
        custom_body_code: String(settingsForm.custom_body_code || ''),
        gcr_enabled: gcrEnabled ? 1 : 0,
        gcr_merchant_id: gcrMerchantId.trim() || '5949492143',
        gcr_opt_in_style: gcrOptInStyle || 'CENTER_DIALOG',
        gcr_badge_enabled: gcrBadgeEnabled ? 1 : 0,
        gcr_badge_position: gcrBadgePosition || 'BOTTOM_RIGHT'
      };

      const res = await adminFetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const savedData = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(savedData.error || `Failed to save header links (HTTP ${res.status})`);
      }

      const merged = {
        ...payload,
        ...(savedData && typeof savedData === 'object' ? savedData : {})
      };
      delete merged.success;
      delete merged.message;

      if (typeof setSettings === 'function') setSettings(merged);
      if (typeof setSettingsForm === 'function') setSettingsForm(merged);
      if (typeof onUpdateSettings === 'function') onUpdateSettings(merged);

      if (showToast) {
        showToast(
          'success',
          'Header Links & Pixels Saved',
          'Google Analytics, Meta Pixel, Search Console, and custom header code are now live dynamically on the storefront.'
        );
      }
    } catch (err) {
      if (showToast) showToast('error', 'Save Failed', err.message || 'Could not save header tracking links.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 w-full max-w-5xl" data-reticle-target="admin-header-links-tab">
      {/* Header Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase text-emerald-400 tracking-widest block">
            DYNAMIC TRACKING, PIXELS & HEAD INJECTION
          </span>
          <h3 className="text-xl font-black text-white font-['Outfit'] flex items-center gap-2 mt-0.5">
            <Code2 size={22} className="text-emerald-400" />
            Header Links, Pixels, GA4 & Search Console
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Add Meta Pixel, Google Analytics (GA4), Google Tag Manager, Search Console verification, or custom{' '}
            <code className="text-emerald-300 font-mono">&lt;head&gt;</code> links/scripts. Changes apply dynamically on{' '}
            <span className="text-slate-200 font-semibold">valuelifeessentials.com</span> right after saving.
          </p>
        </div>

        <a
          href="https://valuelifeessentials.com"
          target="_blank"
          rel="noopener noreferrer"
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
        >
          Open Storefront <ExternalLink size={14} />
        </a>
      </div>

      {/* Live Status Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Google Analytics', active: gaIds.length > 0, detail: gaIds[0] || 'Not set' },
          { label: 'Meta Pixel', active: pixelIds.length > 0, detail: pixelIds[0] || 'Not set' },
          { label: 'Tag Manager', active: gtmIds.length > 0, detail: gtmIds[0] || 'Not set' },
          { label: 'Search Console', active: Boolean(gscToken), detail: gscToken ? 'Verified tag set' : 'Not set' },
          { label: 'Google Reviews', active: gcrEnabled && Boolean(gcrMerchantId), detail: gcrEnabled ? `ID ${gcrMerchantId}` : 'Off' },
          { label: 'Custom <head>', active: Boolean(customHead.trim()), detail: customHead.trim() ? `${customHead.length} chars` : 'Empty' }
        ].map((item) => (
          <div
            key={item.label}
            className={`p-3 rounded-xl border text-xs ${
              item.active
                ? 'bg-emerald-950/30 border-emerald-700/50 text-emerald-200'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            <div className="flex items-center justify-between font-bold">
              <span>{item.label}</span>
              {item.active && <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />}
            </div>
            <div className="font-mono text-[11px] truncate mt-1 text-slate-300">{item.detail}</div>
          </div>
        ))}
      </div>

      {/* Quick ID Fields (Zero Code Needed) */}
      <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-md space-y-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <span className="font-extrabold text-sm text-white block">
              ⚡ Quick Tracking IDs & Site Verification (No HTML Coding Needed)
            </span>
            <p className="text-slate-400 text-xs">
              Just paste your IDs below — ValueLife automatically injects valid Google Analytics, Meta Pixel, GTM & Search Console tags into{' '}
              <code className="font-mono text-emerald-300">&lt;head&gt;</code>.
            </p>
          </div>
          <span className="bg-emerald-950 text-emerald-300 border border-emerald-800 text-[10px] font-black px-3 py-1 rounded-full uppercase">
            {activeIntegrationsCount} Active
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* GA4 */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2">
            <label className="font-bold text-slate-200 flex items-center gap-1.5">
              <Activity size={14} className="text-amber-400" />
              Google Analytics / Google Ads ID (GA4)
            </label>
            <input
              type="text"
              value={settingsForm.google_analytics_id || ''}
              onChange={(e) => handleFieldChange('google_analytics_id', e.target.value)}
              placeholder="G-XXXXXXXXXX or AW-XXXXXXXXX (comma-separated for multiple)"
              className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-xs focus:border-emerald-500 focus:outline-none"
              data-reticle-target="header-input-ga4"
            />
            <p className="text-[11px] text-slate-400">
              Also fires SPA PageView events automatically whenever customers browse products or categories.
            </p>
          </div>

          {/* Meta Pixel */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2">
            <label className="font-bold text-slate-200 flex items-center gap-1.5">
              <Share2 size={14} className="text-sky-400" />
              Meta (Facebook) Pixel ID
            </label>
            <input
              type="text"
              value={settingsForm.meta_pixel_id || ''}
              onChange={(e) => handleFieldChange('meta_pixel_id', e.target.value)}
              placeholder="123456789012345"
              className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-xs focus:border-sky-500 focus:outline-none"
              data-reticle-target="header-input-meta-pixel"
            />
            <p className="text-[11px] text-slate-400">
              Initializes <code className="font-mono text-slate-300">fbq(&apos;init&apos;, ID)</code> & tracks PageViews across all storefront pages.
            </p>
          </div>

          {/* Google Tag Manager */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2">
            <label className="font-bold text-slate-200 flex items-center gap-1.5">
              <Sparkles size={14} className="text-indigo-400" />
              Google Tag Manager Container ID (GTM)
            </label>
            <input
              type="text"
              value={settingsForm.gtm_container_id || ''}
              onChange={(e) => handleFieldChange('gtm_container_id', e.target.value)}
              placeholder="GTM-PCN8C8RK"
              className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-xs focus:border-indigo-500 focus:outline-none"
              data-reticle-target="header-input-gtm"
            />
            <p className="text-[11px] text-slate-400">
              Loads dynamic GTM container automatically (deduplicated if already present in static shell).
            </p>
          </div>

          {/* Google Search Console */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-2">
            <label className="font-bold text-slate-200 flex items-center gap-1.5">
              <Search size={14} className="text-emerald-400" />
              Google Search Console Verification Code / Meta Tag
            </label>
            <input
              type="text"
              value={settingsForm.google_site_verification || ''}
              onChange={(e) => handleFieldChange('google_site_verification', e.target.value)}
              placeholder='Token OR <meta name="google-site-verification" content="..." />'
              className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-xs focus:border-emerald-500 focus:outline-none"
              data-reticle-target="header-input-gsc"
            />
            {gscToken && (
              <p className="text-[11px] text-emerald-300 font-mono truncate">
                Normalized: &lt;meta name=&quot;google-site-verification&quot; content=&quot;{gscToken}&quot; /&gt;
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Google Customer Reviews (Merchant Center Opt-in + Badge) */}
      <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <span className="font-extrabold text-sm text-white flex items-center gap-2">
              <Star size={16} className="text-amber-400" />
              Google Customer Reviews (Order Confirmation Survey Opt-In &amp; Badge)
            </span>
            <p className="text-slate-400 text-xs mt-0.5">
              Automatically triggers <code className="font-mono text-emerald-300">gapi.surveyoptin.render</code> on order confirmation with real Order ID, Customer Email, Country (<code className="font-mono">IN</code>), Estimated Delivery Date (<code className="font-mono">YYYY-MM-DD</code>), and valid product GTINs.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
            <input
              type="checkbox"
              checked={gcrEnabled}
              onChange={(e) => handleFieldChange('gcr_enabled', e.target.checked ? 1 : 0)}
              className="rounded border-slate-600 bg-slate-900 text-emerald-500"
              data-reticle-target="header-gcr-enabled"
            />
            Opt-In Survey Active
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-300 mb-1">Merchant Center ID</label>
            <input
              type="text"
              value={gcrMerchantId}
              onChange={(e) => handleFieldChange('gcr_merchant_id', e.target.value)}
              placeholder="5949492143"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-mono text-xs"
              data-reticle-target="header-gcr-merchant-id"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1">Opt-In Dialog Style</label>
            <select
              value={gcrOptInStyle}
              onChange={(e) => handleFieldChange('gcr_opt_in_style', e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-xs"
              data-reticle-target="header-gcr-style"
            >
              <option value="CENTER_DIALOG">CENTER_DIALOG (Default)</option>
              <option value="BOTTOM_RIGHT_DIALOG">BOTTOM_RIGHT_DIALOG</option>
              <option value="BOTTOM_LEFT_DIALOG">BOTTOM_LEFT_DIALOG</option>
              <option value="TOP_RIGHT_DIALOG">TOP_RIGHT_DIALOG</option>
              <option value="TOP_LEFT_DIALOG">TOP_LEFT_DIALOG</option>
              <option value="BOTTOM_TRAY">BOTTOM_TRAY</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1">Store Rating Badge Widget</label>
            <select
              value={gcrBadgeEnabled ? '1' : '0'}
              onChange={(e) => handleFieldChange('gcr_badge_enabled', Number(e.target.value))}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-xs"
              data-reticle-target="header-gcr-badge-enabled"
            >
              <option value="0">Disabled (Opt-In Only)</option>
              <option value="1">Enabled Floating Badge</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1">Badge Position</label>
            <select
              value={gcrBadgePosition}
              onChange={(e) => handleFieldChange('gcr_badge_position', e.target.value)}
              disabled={!gcrBadgeEnabled}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-xs disabled:opacity-50"
              data-reticle-target="header-gcr-badge-position"
            >
              <option value="BOTTOM_RIGHT">BOTTOM_RIGHT</option>
              <option value="BOTTOM_LEFT">BOTTOM_LEFT</option>
            </select>
          </div>
        </div>
      </div>

      {/* Custom Head Code Editor */}
      <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <span className="font-extrabold text-sm text-white block">
              🧩 Custom Header Code / Links (&lt;head&gt; Scripts, &lt;meta&gt;, &lt;link&gt;)
            </span>
            <p className="text-slate-400 text-xs">
              Paste full HTML snippets here: Facebook/Meta Domain Verification, Google Analytics / Ads tags, Microsoft Clarity, Pinterest/Snapchat pixels, external stylesheets, or verification links.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'meta', label: '+ Meta Pixel Snippet' },
              { key: 'ga4', label: '+ GA4 Snippet' },
              { key: 'gsc', label: '+ Search Console Meta' },
              { key: 'clarity', label: '+ Custom Verification Link' }
            ].map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => appendSampleSnippet(SAMPLE_SNIPPETS[btn.key])}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer"
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {customHeadLooksLikePlainText && (
          <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-700/50 text-amber-200 text-xs flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-400 shrink-0" />
            <span>
              Tip: Paste valid HTML tags starting with <code className="font-mono">&lt;script&gt;</code>,{' '}
              <code className="font-mono">&lt;meta&gt;</code>, or <code className="font-mono">&lt;link&gt;</code> (not bare URLs).
            </span>
          </div>
        )}

        <textarea
          rows={9}
          value={customHead}
          onChange={(e) => handleFieldChange('custom_head_code', e.target.value)}
          placeholder={'<!-- Example: Paste full <script>...</script>, <meta ... />, or <link ... /> tags meant for <head> -->'}
          className="w-full p-3.5 bg-slate-950 border border-slate-700 rounded-xl text-emerald-200 font-mono text-xs leading-relaxed focus:border-emerald-500 focus:outline-none"
          data-reticle-target="header-input-custom-head"
        />

        {/* Optional Body Scripts */}
        <div className="space-y-2 pt-2">
          <label className="block text-xs font-bold text-slate-300">
            📦 Optional Body / &lt;noscript&gt; Tracking Code (Injected into Storefront &lt;body&gt;)
          </label>
          <textarea
            rows={3}
            value={customBody}
            onChange={(e) => handleFieldChange('custom_body_code', e.target.value)}
            placeholder={'<!-- Optional: Meta Pixel <noscript><img>...</noscript>, GTM <noscript><iframe>...</iframe></noscript>, or chat widgets -->'}
            className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-sky-200 font-mono text-xs leading-relaxed focus:border-sky-500 focus:outline-none"
            data-reticle-target="header-input-custom-body"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black py-3.5 rounded-xl text-xs tracking-wider shadow-lg uppercase flex items-center justify-center gap-2 cursor-pointer"
          data-reticle-target="header-links-save-btn"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Saving Header Links & Tracking Codes...' : 'Save Header Links, Pixels & Verification Codes'}
        </button>
      </div>
    </form>
  );
}
