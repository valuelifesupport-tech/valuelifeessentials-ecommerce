import React, { useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { ADMIN_ENV, resolveProductHandle, getProductLiveUrl } from '../../../../config/env';

export default function ProductSeoSection({
  productForm,
  setProductForm,
  onViewOnWebsite,
  hasUnsavedChanges = false,
  isSavingAndViewing = false,
  editingProduct = null
}) {
  const [showSeoFields, setShowSeoFields] = useState(false);

  const rawHandle = productForm.url_handle !== undefined && productForm.url_handle !== null ? productForm.url_handle : (productForm.slug || '');
  const cleanHandle = String(rawHandle).replace(/^(https?:\/\/[^\/]+)?\/?(products?\/)?/i, '').trim();
  const displayHandle = resolveProductHandle(productForm);
  const defaultHandle = resolveProductHandle({ title: productForm.title, id: productForm.id });
  const storefrontUrl = ADMIN_ENV.STOREFRONT_URL || 'https://valuelifeessentials.com';
  const liveProductUrl = getProductLiveUrl(productForm);

  const triggerViewOnWebsite = (e) => {
    if (onViewOnWebsite) {
      onViewOnWebsite(e);
    } else {
      window.open(liveProductUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const pageTitle = productForm.seo_title || productForm.title || 'Product Title';
  const plainDesc = productForm.description
    ? String(productForm.description).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
    : '';
  const metaDesc = productForm.seo_description || plainDesc || 'Product description for search engine listing...';

  return (
    <div className="bg-slate-850 p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-3" data-reticle-target="admin-product-seo-section">
      <div className="flex justify-between items-center gap-2 flex-wrap">
        <div>
          <h3 className="font-extrabold text-white text-sm">Search Engine Listing Preview (Google SEO)</h3>
          <p className="text-xs text-slate-400">Preview of how this product will appear in Google search results.</p>
        </div>
        <button 
          type="button"
          onClick={() => setShowSeoFields(!showSeoFields)}
          className="text-xs font-bold text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
          data-reticle-target="admin-toggle-seo-fields-btn"
        >
          Edit website SEO {showSeoFields ? '▲' : '▼'}
        </button>
      </div>

      <div className="p-3 bg-white rounded-xl space-y-1 font-sans shadow-sm">
        <div className="text-[11px] text-gray-500 truncate">
          VALUELIFE ESSENTIALS › {storefrontUrl} › products/{displayHandle}
        </div>
        <button
          type="button"
          onClick={triggerViewOnWebsite}
          className="text-left text-sm font-bold text-blue-800 truncate hover:underline cursor-pointer block max-w-full"
          title="View this product on website"
        >
          {pageTitle}
        </button>
        <div className="text-xs text-gray-600 line-clamp-2 leading-normal">
          {metaDesc}
        </div>
        <div className="text-xs font-bold text-gray-900 pt-1">
          ₹{productForm.price_inr || productForm.discount_inr || 0}.00 INR
        </div>
      </div>

      {!showSeoFields && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-[11px]">
          <button
            type="button"
            onClick={triggerViewOnWebsite}
            className="text-left text-slate-400 hover:text-emerald-300 truncate cursor-pointer transition-colors"
            title={hasUnsavedChanges || !editingProduct ? 'Save recent changes & view on website' : 'Open product page on website'}
          >
            Product live link: {storefrontUrl}/products/<span className="text-emerald-400 font-mono font-bold underline decoration-emerald-500/50">{displayHandle}</span>
          </button>
          <button
            type="button"
            onClick={triggerViewOnWebsite}
            disabled={isSavingAndViewing}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-600/50 font-bold text-[11px] shrink-0 cursor-pointer transition-colors disabled:opacity-60"
            data-reticle-target="admin-seo-view-website-btn"
          >
            {isSavingAndViewing ? <Loader2 size={12} className="animate-spin" /> : <ExternalLink size={12} />}
            <span>{isSavingAndViewing ? 'Saving & Opening...' : 'View Live'}</span>
          </button>
        </div>
      )}

      {showSeoFields && (
        <div className="space-y-3 pt-2 border-t border-slate-800 animate-fadeIn">
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="font-bold text-slate-300">Page title</label>
              <span className="text-[10px] text-slate-400">{(productForm.seo_title || '').length} of 70 characters used</span>
            </div>
            <input 
              type="text"
              value={productForm.seo_title || ''}
              onChange={(e) => setProductForm({ ...productForm, seo_title: e.target.value })}
              placeholder={productForm.title || 'Enter custom SEO title tag'}
              className="w-full p-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs font-medium focus:border-emerald-500 outline-none"
              data-reticle-target="admin-product-seo-title-input"
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="font-bold text-slate-300">Meta description</label>
              <span className="text-[10px] text-slate-400">{(productForm.seo_description || '').length} of 160 characters used</span>
            </div>
            <textarea 
              rows={3}
              value={productForm.seo_description || ''}
              onChange={(e) => setProductForm({ ...productForm, seo_description: e.target.value })}
              placeholder={productForm.description ? productForm.description.replace(/<[^>]*>/g, '').slice(0, 150) : 'Enter custom meta description for Google'}
              className="w-full p-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs font-medium focus:border-emerald-500 outline-none"
              data-reticle-target="admin-product-seo-desc-input"
            ></textarea>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="font-bold text-slate-300">URL handle</label>
              <span className="text-[10px] text-slate-400">Direct product link slug</span>
            </div>
            <div className="flex items-center bg-slate-800 border border-slate-700 rounded-lg overflow-hidden focus-within:border-emerald-500">
              <span className="px-2.5 py-2 bg-slate-900 text-slate-400 font-mono text-xs select-none border-r border-slate-700 shrink-0">
                /products/
              </span>
              <input 
                type="text"
                value={cleanHandle}
                onChange={(e) => {
                  const val = e.target.value.replace(/^(https?:\/\/[^\/]+)?\/?(products?\/)?/i, '').replace(/\s+/g, '-');
                  setProductForm({ ...productForm, url_handle: val, slug: val });
                }}
                placeholder={defaultHandle}
                className="w-full p-2 bg-transparent text-emerald-400 font-mono text-xs outline-none"
                data-reticle-target="admin-product-url-handle-input"
              />
            </div>
            <div className="mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-900/70 border border-slate-800 rounded-lg px-2.5 py-2">
              <button
                type="button"
                onClick={triggerViewOnWebsite}
                className="text-left text-[11px] text-slate-400 hover:text-emerald-300 truncate cursor-pointer transition-colors"
                title={hasUnsavedChanges || !editingProduct ? 'Saves recent changes & opens live product page' : 'Open product page on website'}
              >
                Product live link: {storefrontUrl}/products/<span className="text-emerald-400 font-mono font-bold underline decoration-emerald-500/50">{displayHandle}</span>
              </button>
              <button
                type="button"
                onClick={triggerViewOnWebsite}
                disabled={isSavingAndViewing}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0 shadow-sm cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-wait"
                title={hasUnsavedChanges || !editingProduct ? 'Saves recent changes & opens live product page' : 'Open product page on website'}
                data-reticle-target="admin-seo-view-website-btn"
              >
                {isSavingAndViewing ? <Loader2 size={12} className="animate-spin" /> : <ExternalLink size={12} />}
                <span>{isSavingAndViewing ? 'Saving & Opening...' : 'View Live'}</span>
              </button>
            </div>
            {(hasUnsavedChanges || !editingProduct) && (
              <p className="text-[10px] text-amber-400/90 mt-1">
                Unsaved edits detected — clicking View Live will save recent changes and redirect to the updated page.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
