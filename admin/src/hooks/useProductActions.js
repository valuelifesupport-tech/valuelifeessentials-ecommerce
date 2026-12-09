import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getApiUrl } from '../api/config';
import { getProductLiveUrl, normalizeProductHandle } from '../config/env';
import { uploadFilesWithFallback, convertFileToBase64 } from '../utils/fileUpload';

const defaultProductForm = {
  title: '', sku: '', description: '', category_id: '', subcategory_id: '',
  price_inr: '', price_usd: '', discount_inr: '', discount_usd: '',
  compare_price_inr: '', compare_price_usd: '',
  cost_per_item_inr: '', cost_per_item_usd: '',
  gst_percent: '',
  stock: 100, status: 'Active', product_type: '', vendor: '',
  barcode: '', weight: 0.5, hs_code: '310100', country_of_origin: 'India', is_best_product: false,
  specs_json: '', frequently_bought_ids: '', related_collection_ids: '', related_mode: 'PRODUCTS',
  images: [], tags: '', collection_ids: [], variants: [],
  seo_title: '', seo_description: '', url_handle: '', slug: '',
  cross_sell_ids: [], upsell_ids: []
};

function serializeProductDraft(form = {}, pendingVariant = {}) {
  const cleanTags = Array.isArray(form.tags)
    ? form.tags.map(t => String(t).trim()).filter(Boolean).join(',')
    : String(form.tags || '').trim();
  const cleanCols = (Array.isArray(form.collection_ids) ? form.collection_ids : [])
    .map(Number)
    .filter(n => !isNaN(n))
    .sort((a, b) => a - b);
  const cleanImgs = (Array.isArray(form.images) ? form.images : [])
    .map(img => (typeof img === 'object' && img?.image_url ? img.image_url : img))
    .filter(Boolean);
  const cleanVars = (Array.isArray(form.variants) ? form.variants : []).map(v => ({
    variant_name: v.variant_name || v.name || '',
    price_inr: v.price_inr ?? '',
    price_usd: v.price_usd ?? '',
    compare_price_inr: v.compare_price_inr ?? '',
    compare_price_usd: v.compare_price_usd ?? '',
    stock: v.stock ?? '',
    sku: v.sku || ''
  }));

  return JSON.stringify({
    title: String(form.title || ''),
    sku: String(form.sku || ''),
    description: String(form.description || ''),
    status: String(form.status || 'Active'),
    category_id: String(form.category_id ?? ''),
    subcategory_id: String(form.subcategory_id ?? ''),
    price_inr: String(form.price_inr ?? ''),
    price_usd: String(form.price_usd ?? ''),
    compare_price_inr: String(form.compare_price_inr ?? ''),
    compare_price_usd: String(form.compare_price_usd ?? ''),
    cost_per_item_inr: String(form.cost_per_item_inr ?? ''),
    cost_per_item_usd: String(form.cost_per_item_usd ?? ''),
    gst_percent: String(form.gst_percent ?? ''),
    stock: String(form.stock ?? ''),
    track_inventory: form.track_inventory ?? 1,
    weight: String(form.weight ?? ''),
    hs_code: String(form.hs_code || ''),
    barcode: String(form.barcode || ''),
    country_of_origin: String(form.country_of_origin || ''),
    vendor: String(form.vendor || ''),
    product_type: String(form.product_type || ''),
    is_best_product: Boolean(form.is_best_product),
    seo_title: String(form.seo_title || ''),
    seo_description: String(form.seo_description || ''),
    url_handle: String(form.url_handle ?? form.slug ?? ''),
    tags: cleanTags,
    collection_ids: cleanCols,
    images: cleanImgs,
    variants: cleanVars,
    frequently_bought_ids: String(form.frequently_bought_ids || ''),
    related_collection_ids: String(form.related_collection_ids || ''),
    related_mode: String(form.related_mode || 'PRODUCTS'),
    specs_json: String(form.specs_json || ''),
    pending_variant_name: String(pendingVariant?.variant_name || '').trim()
  });
}

/**
 * Product-specific state, filtering, media handlers, tags, and CRUD actions.
 */
export default function useProductActions({ adminFetch, products, setProducts, categories, fetchAdminData, showToast, showProductModal, setShowProductModal, editingProduct, setEditingProduct, setDeleteConfirmProduct, setDeletingProductId, setIsCatDropdownOpen }) {
  // Form state
  const [productForm, setProductForm] = useState({ ...defaultProductForm });
  const [newVariantForm, setNewVariantForm] = useState({ variant_name: '', price_inr: '', price_usd: '', compare_price_inr: '', compare_price_usd: '', stock: '100' });
  const [isSavingAndViewing, setIsSavingAndViewing] = useState(false);
  const [savedDraftSignature, setSavedDraftSignature] = useState('');
  const wasModalOpenRef = useRef(false);

  useEffect(() => {
    if (showProductModal && !wasModalOpenRef.current) {
      setSavedDraftSignature(serializeProductDraft(productForm, newVariantForm));
    } else if (!showProductModal) {
      setSavedDraftSignature('');
    }
    wasModalOpenRef.current = Boolean(showProductModal);
  }, [showProductModal, editingProduct?.id]);

  const hasUnsavedChanges = useMemo(() => {
    if (!showProductModal) return false;
    if (!editingProduct) return true;
    if (!savedDraftSignature) return false;
    return serializeProductDraft(productForm, newVariantForm) !== savedDraftSignature;
  }, [showProductModal, editingProduct, productForm, newVariantForm, savedDraftSignature]);

  // Filters & pagination
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [productStatusFilter, setProductStatusFilter] = useState('ALL');
  const [productCategoryFilter, setProductCategoryFilter] = useState('ALL');
  const [adminProductPage, setAdminProductPage] = useState(1);
  const adminItemsPerPage = 12;

  // Media state
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [showSeoFields, setShowSeoFields] = useState(false);
  const [isDraggingOverArea, setIsDraggingOverArea] = useState(false);
  const [draggedImageIndex, setDraggedImageIndex] = useState(null);
  const [dragOverImageIndex, setDragOverImageIndex] = useState(null);
  const [isCatDropdownOpen, setIsCatDropdownOpenLocal] = useState(false);
  const [isSubcatDropdownOpen, setIsSubcatDropdownOpen] = useState(false);

  // Pagination reset
  useEffect(() => {
    setAdminProductPage(1);
  }, [productSearchQuery, productCategoryFilter, productStatusFilter]);

  // ------ Media handlers ------
  const handleAddImage = () => {
    if (!imageUrlInput) return;
    setProductForm(prev => ({ ...prev, images: [...(prev.images || []), imageUrlInput] }));
    setImageUrlInput('');
  };

  const handleProductMediaFileUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const urls = await uploadFilesWithFallback(files, adminFetch, { imageOnly: true });
    if (urls.length > 0) {
      setProductForm(prev => ({ ...prev, images: [...(prev.images || []), ...urls] }));
      if (showToast) showToast('success', 'Images Uploaded', `${urls.length} image(s) added.`);
    }
  };

  const handleFileUpload = handleProductMediaFileUpload;

  const draggedImageIndexRef = useRef(null);

  useEffect(() => {
    if (draggedImageIndex === null && !isDraggingOverArea) return;
    const resetDragState = () => {
      draggedImageIndexRef.current = null;
      setDraggedImageIndex(null);
      setDragOverImageIndex(null);
      setIsDraggingOverArea(false);
    };
    window.addEventListener('dragend', resetDragState);
    return () => window.removeEventListener('dragend', resetDragState);
  }, [draggedImageIndex, isDraggingOverArea]);

  const isExternalFileDrag = (e) => {
    if (draggedImageIndexRef.current !== null || draggedImageIndex !== null) return false;
    const types = Array.from(e.dataTransfer?.types || []);
    if (types.includes('application/x-product-image-index')) return false;
    return types.includes('Files') || (e.dataTransfer?.files && e.dataTransfer.files.length > 0);
  };

  const processFilesForUpload = async (filesList) => {
    const urls = await uploadFilesWithFallback(filesList, adminFetch, { imageOnly: true });
    if (urls.length > 0) {
      setProductForm(prev => ({ ...prev, images: [...(prev.images || []), ...urls] }));
      if (showToast) showToast('success', 'Images Uploaded', `${urls.length} image(s) added via drag & drop.`);
    }
  };

  const handleDropFilesOnArea = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOverArea(false);

    if (draggedImageIndexRef.current !== null || draggedImageIndex !== null) {
      draggedImageIndexRef.current = null;
      setDraggedImageIndex(null);
      setDragOverImageIndex(null);
      return;
    }

    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      processFilesForUpload(e.dataTransfer.files);
      return;
    }

    // Fallback when dragging an image directly from another web page
    const droppedUrl = e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || '';
    const cleanUrl = droppedUrl.split(/\r?\n/)[0]?.trim();
    if (cleanUrl && /^https?:\/\/.+/i.test(cleanUrl)) {
      setProductForm(prev => ({ ...prev, images: [...(prev.images || []), cleanUrl] }));
      if (showToast) showToast('success', 'Image Added', 'Dropped image URL attached.');
    }
  };

  const handleDragOverArea = (e) => {
    // Allow internal thumbnail sorting without showing the file-upload overlay
    if (!isExternalFileDrag(e)) {
      if (draggedImageIndexRef.current !== null || draggedImageIndex !== null) {
        e.preventDefault();
      }
      if (isDraggingOverArea) setIsDraggingOverArea(false);
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    if (!isDraggingOverArea) setIsDraggingOverArea(true);
  };

  const handleDragLeaveArea = (e) => {
    e.preventDefault();
    e.stopPropagation();
    // Ignore dragleave events bubbling from child nodes inside the drop container
    if (e.relatedTarget && e.currentTarget && e.currentTarget.contains(e.relatedTarget)) {
      return;
    }
    setIsDraggingOverArea(false);
  };

  // Thumbnail reordering
  const handleThumbnailDragStart = (e, index) => {
    setIsDraggingOverArea(false);
    draggedImageIndexRef.current = index;
    e.dataTransfer.setData('application/x-product-image-index', String(index));
    e.dataTransfer.setData('text/plain', String(index));
    e.dataTransfer.effectAllowed = 'move';
    setDraggedImageIndex(index);
  };

  const handleThumbnailDragOver = (e, index) => {
    // External files dropped over a thumbnail should bubble to file upload
    if (isExternalFileDrag(e)) {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      if (!isDraggingOverArea) setIsDraggingOverArea(true);
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (isDraggingOverArea) setIsDraggingOverArea(false);
    if (dragOverImageIndex !== index) setDragOverImageIndex(index);
  };

  const handleThumbnailDrop = (e, dropIndex) => {
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0 && draggedImageIndexRef.current === null) {
      handleDropFilesOnArea(e);
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOverArea(false);

    const rawIdx = e.dataTransfer?.getData('application/x-product-image-index') || e.dataTransfer?.getData('text/plain') || '';
    const parsedIdx = rawIdx.trim() !== '' ? Number(rawIdx) : NaN;
    const sourceIndex = draggedImageIndexRef.current !== null
      ? draggedImageIndexRef.current
      : (draggedImageIndex !== null ? draggedImageIndex : parsedIdx);

    draggedImageIndexRef.current = null;
    if (sourceIndex === null || sourceIndex === undefined || Number.isNaN(sourceIndex) || sourceIndex === dropIndex) {
      setDraggedImageIndex(null);
      setDragOverImageIndex(null);
      return;
    }

    const newImages = [...(productForm.images || [])];
    if (sourceIndex < 0 || sourceIndex >= newImages.length) {
      setDraggedImageIndex(null);
      setDragOverImageIndex(null);
      return;
    }
    const [movedItem] = newImages.splice(sourceIndex, 1);
    newImages.splice(dropIndex, 0, movedItem);

    setProductForm(prev => ({ ...prev, images: newImages }));
    setDraggedImageIndex(null);
    setDragOverImageIndex(null);
    if (showToast) showToast('info', 'Images Reordered', sourceIndex === 0 || dropIndex === 0 ? 'Primary product image updated!' : 'Product gallery order updated.');
  };

  const handleRemoveImage = (index) => {
    const updated = productForm.images.filter((_, idx) => idx !== index);
    setProductForm({ ...productForm, images: updated });
  };

  // ------ Tags ------
  const handleAddTag = () => {
    if (!tagInput) return;
    const cleanTag = tagInput.trim().toLowerCase();
    const currentTags = Array.isArray(productForm.tags)
      ? productForm.tags
      : typeof productForm.tags === 'string'
        ? productForm.tags.split(',').map(t => t.trim()).filter(Boolean)
        : [];
    if (!currentTags.includes(cleanTag)) {
      setProductForm({ ...productForm, tags: [...currentTags, cleanTag] });
    }
    setTagInput('');
  };

  const handleRemoveTag = (tagToRemove) => {
    const currentTags = Array.isArray(productForm.tags)
      ? productForm.tags
      : typeof productForm.tags === 'string'
        ? productForm.tags.split(',').map(t => t.trim()).filter(Boolean)
        : [];
    setProductForm({ ...productForm, tags: currentTags.filter(t => t !== tagToRemove) });
  };

  const handleToggleCollection = (colId) => {
    const targetId = Number(colId);
    const current = (productForm.collection_ids || []).map(id => Number(id)).filter(id => !isNaN(id));
    const updated = current.includes(targetId) ? current.filter(id => id !== targetId) : [...current, targetId];
    setProductForm({ ...productForm, collection_ids: updated });
  };

  // ------ SKU validation ------
  const isDuplicateSku = useMemo(() => {
    if (!productForm.sku || !productForm.sku.trim()) return false;
    const cleanSku = productForm.sku.trim().toUpperCase();
    const targetId = editingProduct?.id || productForm?.id;
    return products.some(p => {
      if (targetId && (p.id === targetId || String(p.id) === String(targetId) || Number(p.id) === Number(targetId))) return false;
      return (p.sku?.toUpperCase() === cleanSku || p.variants?.some(v => v.sku?.toUpperCase() === cleanSku));
    });
  }, [productForm.sku, productForm.id, editingProduct, products]);

  // ------ Product CRUD & View on Website ------
  const buildProductSavePayload = () => {
    let finalSku = productForm.sku;
    if (isDuplicateSku || !finalSku || !finalSku.trim()) {
      const titleSlug = (productForm.title || 'PROD').trim().replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 10).toUpperCase().replace(/(^-|-$)+/g, '');
      finalSku = `VLE-${titleSlug || 'PROD'}-${Math.floor(100 + Math.random() * 900)}`;
    }

    const cleanFormImages = (productForm.images || [])
      .map(img => (typeof img === 'object' && img?.image_url) ? img.image_url : img)
      .filter(Boolean);

    // Auto-commit pending variant form inputs
    let mergedVariants = [...(productForm.variants || [])];
    if (newVariantForm && newVariantForm.variant_name && newVariantForm.variant_name.trim()) {
      const vPrice = Number(newVariantForm.price_inr || productForm.price_inr || 0);
      const vPriceUsd = newVariantForm.price_usd !== '' && Number(newVariantForm.price_usd) > 0 ? Number(newVariantForm.price_usd) : Number((vPrice / 95).toFixed(2));
      const vCompInr = Number(newVariantForm.compare_price_inr || 0);
      const vCompUsd = newVariantForm.compare_price_usd !== '' && Number(newVariantForm.compare_price_usd) > 0 ? Number(newVariantForm.compare_price_usd) : (vCompInr > 0 ? Number((vCompInr / 95).toFixed(2)) : 0);
      const vStock = newVariantForm.stock !== '' && newVariantForm.stock !== undefined ? Number(newVariantForm.stock) : 100;
      mergedVariants.push({
        id: `var_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        variant_name: newVariantForm.variant_name.trim(),
        price_inr: vPrice,
        price: vPrice,
        discount_inr: vPrice,
        price_usd: vPriceUsd,
        discount_usd: vPriceUsd,
        compare_price_inr: vCompInr || null,
        compare_price_usd: vCompUsd || null,
        stock: vStock,
        sku: `OB-VAR-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
        image_url: cleanFormImages.length > 0 ? cleanFormImages[0] : null
      });
    }

    const cleanFormVariants = mergedVariants.map(v => {
      const vPriceInr = Number(v.price_inr !== undefined && v.price_inr !== '' ? v.price_inr : (v.price || productForm.price_inr || 0));
      const vPriceUsd = (v.price_usd !== undefined && v.price_usd !== '' && Number(v.price_usd) > 0) ? Number(v.price_usd) : (vPriceInr > 0 ? Number((vPriceInr / 95).toFixed(2)) : 0);
      const vCompInr = (v.compare_price_inr !== undefined && v.compare_price_inr !== '' && Number(v.compare_price_inr) > 0) ? Number(v.compare_price_inr) : null;
      const vCompUsd = (v.compare_price_usd !== undefined && v.compare_price_usd !== '' && Number(v.compare_price_usd) > 0) ? Number(v.compare_price_usd) : (vCompInr ? Number((vCompInr / 95).toFixed(2)) : null);
      return {
        ...v,
        variant_name: v.variant_name || v.name || 'Standard Pack',
        price_inr: vPriceInr,
        price_usd: vPriceUsd,
        discount_inr: vPriceInr,
        discount_usd: vPriceUsd,
        compare_price_inr: vCompInr,
        compare_price_usd: vCompUsd,
        stock: Number(v.stock !== undefined && v.stock !== '' ? v.stock : 50),
        image_url: typeof v.image_url === 'object' ? v.image_url?.image_url : (v.image_url || cleanFormImages[0] || null)
      };
    });

    // Fallback base price from variants
    let submitPriceInr = productForm.price_inr !== '' && productForm.price_inr !== undefined ? Number(productForm.price_inr) : 0;
    let submitPriceUsd = productForm.price_usd !== '' && productForm.price_usd !== undefined ? Number(productForm.price_usd) : 0;
    let submitDiscInr = productForm.discount_inr !== '' && productForm.discount_inr !== undefined ? Number(productForm.discount_inr) : submitPriceInr;
    let submitDiscUsd = productForm.discount_usd !== '' && productForm.discount_usd !== undefined ? Number(productForm.discount_usd) : submitPriceUsd;

    if (submitPriceInr === 0 && cleanFormVariants.length > 0) {
      submitPriceInr = cleanFormVariants[0].price_inr;
      submitPriceUsd = cleanFormVariants[0].price_usd;
      submitDiscInr = cleanFormVariants[0].discount_inr || submitPriceInr;
      submitDiscUsd = cleanFormVariants[0].discount_usd || submitPriceUsd;
    }

    const cleanSlug = normalizeProductHandle(productForm.url_handle || productForm.slug || productForm.title || '');
    const payload = {
      ...productForm,
      slug: cleanSlug,
      url_handle: cleanSlug,
      seo_title: (productForm.seo_title || '').trim(),
      seo_description: (productForm.seo_description || '').trim(),
      price_inr: submitPriceInr,
      price_usd: submitPriceUsd,
      discount_inr: submitDiscInr,
      discount_usd: submitDiscUsd,
      images: cleanFormImages,
      variants: cleanFormVariants,
      tags: Array.isArray(productForm.tags) ? productForm.tags.join(', ') : productForm.tags,
      sku: finalSku
    };
    if (!editingProduct) delete payload.id;

    return { payload, cleanFormImages, cleanFormVariants, finalSku };
  };

  const validateProductForm = () => {
    if (!productForm.title || !String(productForm.title).trim()) {
      if (showToast) showToast('error', 'Title Required', 'Please enter a product title before saving.');
      return false;
    }
    if (!productForm.category_id) {
      if (showToast) showToast('error', 'Category Required', 'Main Category select karna mandatory (required) hai. Please select a Main Category.');
      setIsCatDropdownOpenLocal(true);
      return false;
    }
    const hasPrice = productForm.price_inr !== '' && productForm.price_inr !== undefined && productForm.price_inr !== null;
    const hasVariantPrice = Array.isArray(productForm.variants) && productForm.variants.some(v => Number(v.price_inr || v.price || 0) > 0);
    if (!hasPrice && !hasVariantPrice && !(newVariantForm?.variant_name?.trim() && Number(newVariantForm?.price_inr || 0) > 0)) {
      if (showToast) showToast('error', 'Price Required', 'Please enter a valid INR price before saving.');
      return false;
    }
    return true;
  };

  const saveProduct = async ({ closeOnSuccess = true } = {}) => {
    if (!validateProductForm()) return { ok: false };

    const { payload, cleanFormImages, cleanFormVariants, finalSku } = buildProductSavePayload();
    const isEdit = Boolean(editingProduct?.id);
    const url = isEdit ? getApiUrl(`/api/products/${editingProduct.id}`) : getApiUrl('/api/products');
    const method = isEdit ? 'PUT' : 'POST';

    try {
      const res = await adminFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        if (showToast) showToast('error', 'Save Product Error', errorData.error || `Server returned HTTP status ${res.status}`);
        return { ok: false };
      }

      const savedData = await res.json().catch(() => ({}));
      const savedId = savedData.id || editingProduct?.id;
      const savedSlug = savedData.slug || payload.slug || String(savedId || '');
      const clearedVariant = { variant_name: '', price_inr: '', price_usd: '', compare_price_inr: '', compare_price_usd: '', stock: '100' };

      const syncedForm = {
        ...productForm,
        id: savedId,
        sku: savedData.sku || finalSku,
        slug: savedSlug,
        url_handle: savedSlug,
        seo_title: payload.seo_title,
        seo_description: payload.seo_description,
        price_inr: payload.price_inr,
        price_usd: payload.price_usd,
        discount_inr: payload.discount_inr,
        discount_usd: payload.discount_usd,
        images: cleanFormImages,
        variants: cleanFormVariants
      };

      setNewVariantForm(clearedVariant);

      if (closeOnSuccess) {
        setShowProductModal(false);
        setEditingProduct(null);
        await fetchAdminData();
        if (showToast) showToast('success', 'Product Saved', isEdit ? 'Product updated!' : 'New product created!');
      } else {
        setProductForm(syncedForm);
        setEditingProduct(prev => ({ ...(prev || {}), ...syncedForm, id: savedId, slug: savedSlug }));
        setSavedDraftSignature(serializeProductDraft(syncedForm, clearedVariant));
        await fetchAdminData();
        if (showToast) showToast('success', 'Changes Saved', 'Opening updated product page on website...');
      }

      return { ok: true, id: savedId, slug: savedSlug, form: syncedForm };
    } catch (err) {
      if (showToast) showToast('error', 'Network Error', err.message || 'Could not connect to backend server');
      return { ok: false };
    }
  };

  const handleProductSubmit = async (e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    await saveProduct({ closeOnSuccess: true });
  };

  const handleViewProductOnWebsite = async (e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    if (isSavingAndViewing) return;

    // Fast path when editing an existing product with zero pending changes
    if (editingProduct && !hasUnsavedChanges) {
      const liveUrl = getProductLiveUrl(productForm, editingProduct.slug || editingProduct.id);
      window.open(liveUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    if (!validateProductForm()) return;

    // Pre-open synchronously inside click gesture so browsers do not block the popup after await
    const previewWin = window.open('about:blank', '_blank');
    if (previewWin && !previewWin.closed) {
      try {
        previewWin.document.write(
          '<!doctype html><html><body style="margin:0;background:#0f172a;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;"><div style="text-align:center;"><div style="font-size:16px;font-weight:700;color:#34d399;margin-bottom:6px;">Saving recent changes...</div><div style="font-size:13px;color:#94a3b8;">Redirecting to live product page</div></div></body></html>'
        );
        previewWin.document.close();
      } catch (_) {}
    }

    setIsSavingAndViewing(true);
    try {
      const result = await saveProduct({ closeOnSuccess: false });
      if (!result.ok) {
        if (previewWin && !previewWin.closed) previewWin.close();
        return;
      }

      const liveUrl = getProductLiveUrl(result.form, result.slug || result.id);
      if (previewWin && !previewWin.closed) {
        try { previewWin.opener = null; } catch (_) {}
        previewWin.location.replace(liveUrl);
      } else {
        window.open(liveUrl, '_blank', 'noopener,noreferrer');
      }
    } finally {
      setIsSavingAndViewing(false);
    }
  };

  const handleConfirmDeleteProduct = async (deleteConfirmProduct) => {
    if (!deleteConfirmProduct) return;
    setDeletingProductId(deleteConfirmProduct.id);
    try {
      const res = await adminFetch(`/api/products/${deleteConfirmProduct.id}`, { method: 'DELETE' });
      if (res.ok) {
        if (showToast) showToast('success', 'Product Deleted 🗑️', `Product "${deleteConfirmProduct.title}" was deleted.`);
        fetchAdminData();
      } else {
        if (showToast) showToast('error', 'Delete Failed', 'Could not delete product from server.');
      }
    } catch (err) {
      if (showToast) showToast('error', 'Error', err.message);
    } finally {
      setDeletingProductId(null);
      setDeleteConfirmProduct(null);
    }
  };

  // ------ Computed values ------
  const filteredProducts = products.filter(p => {
    const query = productSearchQuery.toLowerCase().trim();
    const matchesQuery = !query ||
      p.title?.toLowerCase().includes(query) ||
      p.sku?.toLowerCase().includes(query) ||
      p.vendor?.toLowerCase().includes(query) ||
      p.category_name?.toLowerCase().includes(query) ||
      p.subcategory_name?.toLowerCase().includes(query);

    const matchesStatus = productStatusFilter === 'ALL' || (p.status || 'Active') === productStatusFilter;
    const matchesCategory = productCategoryFilter === 'ALL' || p.category_id === Number(productCategoryFilter);

    return matchesQuery && matchesStatus && matchesCategory;
  });

  return {
    defaultProductForm,
    productForm, setProductForm,
    newVariantForm, setNewVariantForm,
    productSearchQuery, setProductSearchQuery,
    productStatusFilter, setProductStatusFilter,
    productCategoryFilter, setProductCategoryFilter,
    adminProductPage, setAdminProductPage,
    adminItemsPerPage,
    imageUrlInput, setImageUrlInput,
    tagInput, setTagInput,
    showSeoFields, setShowSeoFields,
    isDraggingOverArea, setIsDraggingOverArea,
    draggedImageIndex, setDraggedImageIndex,
    dragOverImageIndex, setDragOverImageIndex,
    isCatDropdownOpen, setIsCatDropdownOpen: setIsCatDropdownOpenLocal,
    isSubcatDropdownOpen, setIsSubcatDropdownOpen,
    isDuplicateSku,
    hasUnsavedChanges,
    isSavingAndViewing,
    filteredProducts,
    // Handlers
    handleAddImage,
    handleProductMediaFileUpload,
    handleFileUpload,
    handleDropFilesOnArea,
    handleDragOverArea,
    handleDragLeaveArea,
    handleThumbnailDragStart,
    handleThumbnailDragOver,
    handleThumbnailDrop,
    handleRemoveImage,
    handleAddTag,
    handleRemoveTag,
    handleToggleCollection,
    handleProductSubmit,
    handleViewProductOnWebsite,
    handleConfirmDeleteProduct
  };
}
