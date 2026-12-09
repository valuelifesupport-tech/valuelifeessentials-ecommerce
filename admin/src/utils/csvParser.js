/**
 * ValueLife Essentials Admin — Client-side RFC-4180 CSV Parser & Export Helper
 * Mirrors server/utils/productCsv.cjs normalization & grouping rules cleanly.
 */

const HEADER_ALIASES = {
  type: 'row_type',
  id: 'product_id',
  sku: 'product_sku',
  name: 'title',
  url_handle: 'slug',
  handle: 'slug',
  gst: 'gst_percent',
  gst_rate: 'gst_percent',
  tax_rate: 'gst_percent',
  hsn: 'hs_code',
  hsn_code: 'hs_code',
  image_url: 'primary_image_url',
  thumbnail: 'thumbnail_url',
  images: 'gallery_images',
  collections: 'collection_ids',
  meta_title: 'seo_title',
  meta_description: 'seo_description'
};

export function normalizeHeaderName(raw) {
  const clean = String(raw || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
  return HEADER_ALIASES[clean] || clean;
}

export function parseCsvText(rawText = '') {
  const input = String(rawText || '').replace(/^\uFEFF/, '');
  const records = [];
  let currentField = '';
  let currentRow = [];
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\r') {
        if (input[i + 1] === '\n') i++;
        currentRow.push(currentField);
        records.push(currentRow);
        currentRow = [];
        currentField = '';
      } else if (ch === '\n') {
        currentRow.push(currentField);
        records.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    records.push(currentRow);
  }

  const nonEmptyRecords = records.filter(row => row.some(cell => String(cell).trim() !== ''));
  if (nonEmptyRecords.length === 0) {
    return { headers: [], rawHeaders: [], rows: [] };
  }

  const rawHeaders = nonEmptyRecords[0].map(h => String(h || '').trim());
  const headers = rawHeaders.map(normalizeHeaderName);
  const rows = [];

  for (let rIdx = 1; rIdx < nonEmptyRecords.length; rIdx++) {
    const rawCells = nonEmptyRecords[rIdx];
    const obj = { _rowNumber: rIdx + 1 };
    headers.forEach((h, cIdx) => {
      if (!h) return;
      obj[h] = rawCells[cIdx] !== undefined ? String(rawCells[cIdx]) : '';
    });
    rows.push(obj);
  }

  return { headers, rawHeaders, rows };
}

export function groupCsvRowsToProductPayloads(headers, rows) {
  const headerSet = new Set((headers || []).map(normalizeHeaderName));
  const groups = [];
  const groupByKey = new Map();
  let lastProductKey = null;

  const ensureGroup = (key, initialRowNum) => {
    if (!groupByKey.has(key)) {
      const created = {
        _groupKey: key,
        rowNumber: initialRowNum,
        hasProductRow: false,
        providedFields: [],
        product: null,
        variants: []
      };
      groupByKey.set(key, created);
      groups.push(created);
    }
    return groupByKey.get(key);
  };

  for (const row of rows) {
    const explicitType = String(row.row_type || '').trim().toUpperCase();
    const hasVariantSignals = Boolean(
      (row.variant_id && row.variant_id.trim()) ||
      (row.variant_name && row.variant_name.trim()) ||
      (row.variant_sku && row.variant_sku.trim()) ||
      (row.variant_price_inr && row.variant_price_inr.trim()) ||
      (row.variant_stock && row.variant_stock.trim())
    );
    const hasProductTitleOrPrice = Boolean(
      (row.title && row.title.trim()) ||
      (row.price_inr && row.price_inr.trim()) ||
      (row.description && row.description.trim())
    );

    const isVariantRow = explicitType === 'VARIANT' || (explicitType !== 'PRODUCT' && hasVariantSignals && !hasProductTitleOrPrice);

    const pidClean = String(row.product_id || '').trim();
    const pSkuClean = String(row.product_sku || '').trim();
    const slugClean = String(row.slug || '').trim();

    let key = pidClean
      ? `ID:${pidClean}`
      : (pSkuClean
        ? `SKU:${pSkuClean.toUpperCase()}`
        : (slugClean ? `SLUG:${slugClean.toLowerCase()}` : null));

    if (!key && isVariantRow && lastProductKey) {
      key = lastProductKey;
    }
    if (!key) {
      key = `ROW:${row._rowNumber}`;
    }

    if (!isVariantRow) {
      lastProductKey = key;
    }

    const group = ensureGroup(key, row._rowNumber);

    if (!isVariantRow) {
      group.rowNumber = row._rowNumber;
      group.hasProductRow = true;
      group.providedFields = Array.from(headerSet);
      group.product = {
        rowNumber: row._rowNumber,
        id: pidClean || null,
        sku: pSkuClean,
        title: row.title ?? '',
        slug: slugClean,
        status: String(row.status || '').trim(),
        description: row.description ?? '',
        category_id: String(row.category_id || '').trim(),
        category_name: String(row.category_name || '').trim(),
        subcategory_id: String(row.subcategory_id || '').trim(),
        subcategory_name: String(row.subcategory_name || '').trim(),
        vendor: row.vendor ?? '',
        product_type: row.product_type ?? '',
        tags: row.tags ?? '',
        collection_ids: row.collection_ids ?? '',
        collection_names: row.collection_names ?? '',
        price_inr: row.price_inr ?? '',
        price_usd: row.price_usd ?? '',
        discount_inr: row.discount_inr ?? '',
        discount_usd: row.discount_usd ?? '',
        compare_price_inr: row.compare_price_inr ?? '',
        compare_price_usd: row.compare_price_usd ?? '',
        cost_per_item_inr: row.cost_per_item_inr ?? '',
        cost_per_item_usd: row.cost_per_item_usd ?? '',
        stock: row.stock ?? '',
        track_inventory: row.track_inventory ?? '',
        weight: row.weight ?? '',
        gst_percent: row.gst_percent ?? '',
        hs_code: row.hs_code ?? '',
        barcode: row.barcode ?? '',
        country_of_origin: row.country_of_origin ?? '',
        is_best_product: row.is_best_product ?? '',
        primary_image_url: String(row.primary_image_url || '').trim(),
        thumbnail_url: String(row.thumbnail_url || '').trim(),
        gallery_images: row.gallery_images ?? '',
        seo_title: row.seo_title ?? '',
        seo_description: row.seo_description ?? '',
        seo_keywords: row.seo_keywords ?? '',
        specs_json: row.specs_json ?? '',
        related_mode: String(row.related_mode || '').trim().toUpperCase(),
        frequently_bought_ids: row.frequently_bought_ids ?? '',
        related_collection_ids: row.related_collection_ids ?? ''
      };
    }

    if (hasVariantSignals) {
      if (!group.providedFields.length) {
        group.providedFields = Array.from(headerSet);
      }
      group.variants.push({
        rowNumber: row._rowNumber,
        providedFields: Array.from(headerSet),
        product_id: pidClean || null,
        product_sku: pSkuClean,
        id: String(row.variant_id || '').trim() || null,
        sku: String(row.variant_sku || '').trim(),
        variant_name: String(row.variant_name || '').trim(),
        price_inr: row.variant_price_inr ?? '',
        price_usd: row.variant_price_usd ?? '',
        compare_price_inr: row.variant_compare_price_inr ?? '',
        compare_price_usd: row.variant_compare_price_usd ?? '',
        discount_inr: row.variant_discount_inr ?? '',
        discount_usd: row.variant_discount_usd ?? '',
        stock: row.variant_stock ?? '',
        image_url: String(row.variant_image_url || '').trim()
      });
    }
  }

  return groups;
}

function escapeCsvCell(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildErrorLogCsv(entries = []) {
  const cols = ['rowNumber', 'sku', 'title', 'message'];
  const header = cols.join(',');
  const lines = (entries || []).map(item =>
    [item.rowNumber ?? '', item.sku ?? '', item.title ?? '', item.message ?? ''].map(escapeCsvCell).join(',')
  );
  return `\uFEFF${[header, ...lines].join('\r\n')}`;
}

export function triggerBlobDownload(data, filename, mimeType = 'text/csv; charset=utf-8') {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
