import React, { useState } from 'react';

export default function ProductSeoSection({ productForm, setProductForm }) {
  const [showSeoFields, setShowSeoFields] = useState(false);

  const rawHandle = productForm.url_handle !== undefined && productForm.url_handle !== null ? productForm.url_handle : (productForm.slug || '');
  const cleanHandle = String(rawHandle).replace(/^(https?:\/\/[^\/]+)?\/?(products\/)?/i, '').trim();
  const defaultHandle = (productForm.title || 'product').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
  const displayHandle = cleanHandle || defaultHandle;

  const pageTitle = productForm.seo_title || productForm.title || 'Product Title';
  const metaDesc = productForm.seo_description || productForm.description || 'Product description for search engine listing...';

  return (
    <div className="bg-slate-850 p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-3" data-reticle-target="admin-product-seo-section">
      <div className="flex justify-between items-center">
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
          VALUELIFE ESSENTIALS › {import.meta.env.VITE_STOREFRONT_URL || 'https://valuelifeessentials.com'} › products/{displayHandle}
        </div>
        <div className="text-sm font-bold text-blue-800 truncate hover:underline cursor-pointer">
          {pageTitle}
        </div>
        <div className="text-xs text-gray-600 line-clamp-2 leading-normal">
          {metaDesc}
        </div>
        <div className="text-xs font-bold text-gray-900 pt-1">
          ₹{productForm.price_inr || productForm.discount_inr || 0}.00 INR
        </div>
      </div>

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
                  const val = e.target.value.replace(/^(https?:\/\/[^\/]+)?\/?(products\/)?/i, '').replace(/\s+/g, '-');
                  setProductForm({ ...productForm, url_handle: val, slug: val });
                }}
                placeholder={defaultHandle}
                className="w-full p-2 bg-transparent text-emerald-400 font-mono text-xs outline-none"
                data-reticle-target="admin-product-url-handle-input"
              />
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              Product live link: {import.meta.env.VITE_STOREFRONT_URL || 'https://valuelifeessentials.com'}/products/<span className="text-emerald-400 font-mono font-bold">{displayHandle}</span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
