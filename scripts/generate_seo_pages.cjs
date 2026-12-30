/**
 * ValueLife Essentials — Static SEO HTML Pre-Renderer & Sitemap Builder
 * Runs post-build against dist/index.html + live catalog (MySQL or API fallback):
 *  1. Regenerates clean deduplicated public/sitemap.xml & dist/sitemap.xml
 *  2. Emits pre-rendered HTML snapshots under dist/seo-pages/... for all indexable
 *     routes (Home, Catalog/Categories/Collections, 777 Products, Blogs, CMS Pages)
 *     containing real <title>, <meta name="description">, <link rel="canonical">,
 *     OpenGraph/Twitter tags, Schema.org JSON-LD, and semantic SSR HTML inside <div id="root">.
 *  3. Injects canonical/redirect/.htaccess rules including 736 exact old-slug 301s.
 */

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.resolve(__dirname, '../server/.env') });

const { DEFAULT_STOREFRONT_URL, buildSitemapXml } = require('../server/utils/sitemapBuilder.cjs');

const ROOT_DIR = path.resolve(__dirname, '..');
const SOURCE_INDEX = path.join(ROOT_DIR, 'index.html');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SEO_PAGES_DIR = path.join(ROOT_DIR, 'public/seo-pages');
const DIST_SEO_PAGES_DIR = path.join(DIST_DIR, 'seo-pages');
const PUBLIC_SITEMAP = path.join(ROOT_DIR, 'public/sitemap.xml');
const DIST_SITEMAP = path.join(DIST_DIR, 'sitemap.xml');
const OLD_REDIRECTS_PATH = path.join(__dirname, 'old_slug_redirects.json');
const HTACCESS_PATH = path.join(ROOT_DIR, 'public/.htaccess');
const DIST_HTACCESS_PATH = path.join(DIST_DIR, '.htaccess');

const LIVE_API_BASE = (process.env.LIVE_API_URL || 'https://backend.valuelifeessentials.com').replace(/\/+$/, '');
const SITE_URL = (process.env.STOREFRONT_URL || DEFAULT_STOREFRONT_URL).replace(/\/+$/, '');
const DEFAULT_DESC = 'Shop certified 100% pure organic groceries, herbal supplements, cold-pressed oils, and natural ayurvedic wellness products at ValueLife Essentials.';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripTags(html, maxLen = 160) {
  const plain = String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return '';
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen).trim()}...`;
}

function sanitizeBasicHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed|form)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function resolveAbsoluteImg(raw) {
  const s = String(raw || '').trim();
  if (!s) return `${SITE_URL}/valuelife_logo.png`;
  if (/^https?:\/\//i.test(s)) return s;
  return `${LIVE_API_BASE}${s.startsWith('/') ? '' : '/'}${s}`;
}

async function fetchCatalogData() {
  if (process.env.MYSQL_HOST && process.env.FORCE_API_SITEMAP !== '1') {
    let conn;
    try {
      conn = await mysql.createConnection({
        host: process.env.MYSQL_HOST,
        user: process.env.MYSQL_USER,
        password: process.env.MYSQL_PASSWORD,
        database: process.env.MYSQL_DATABASE,
        port: Number(process.env.MYSQL_PORT) || 3306,
        connectTimeout: 5000
      });

      const [products] = await conn.query("SELECT * FROM products WHERE status = 'Active' OR status IS NULL ORDER BY id DESC");
      const [categories] = await conn.query('SELECT * FROM categories ORDER BY id ASC');
      const [collections] = await conn.query('SELECT * FROM collections ORDER BY id ASC');
      const [blogs] = await conn.query('SELECT * FROM blog_posts WHERE is_published = 1 ORDER BY id DESC');
      const [pages] = await conn.query('SELECT * FROM custom_pages WHERE is_published = 1 OR is_published IS NULL ORDER BY id ASC');
      const [images] = await conn.query('SELECT product_id, image_url FROM product_images ORDER BY sort_order ASC, id ASC').catch(() => [[]]);
      const [variants] = await conn.query('SELECT product_id, title, variant_name, sku, price_inr, compare_price_inr, stock FROM product_variants ORDER BY id ASC').catch(() => [[]]);
      const [prodCols] = await conn.query('SELECT product_id, collection_id FROM product_collections').catch(() => [[]]);

      const catById = new Map(categories.map(c => [Number(c.id), c]));
      const imgsByProd = new Map();
      for (const row of images) {
        const pid = Number(row.product_id);
        if (!imgsByProd.has(pid)) imgsByProd.set(pid, []);
        imgsByProd.get(pid).push(row.image_url);
      }
      const varsByProd = new Map();
      for (const row of variants) {
        const pid = Number(row.product_id);
        if (!varsByProd.has(pid)) varsByProd.set(pid, []);
        varsByProd.get(pid).push(row);
      }
      const colsByProd = new Map();
      for (const row of prodCols) {
        const pid = Number(row.product_id);
        if (!colsByProd.has(pid)) colsByProd.set(pid, []);
        colsByProd.get(pid).push(Number(row.collection_id));
      }

      const enrichedProducts = products.map(p => {
        const cat = catById.get(Number(p.category_id));
        const pImages = imgsByProd.get(Number(p.id)) || [];
        return {
          ...p,
          category_name: cat?.name || '',
          category_slug: cat?.slug || '',
          images: pImages.length ? pImages : (p.image_url ? [p.image_url] : []),
          variants: varsByProd.get(Number(p.id)) || [],
          collection_ids: colsByProd.get(Number(p.id)) || []
        };
      });

      return { source: 'mysql', products: enrichedProducts, categories, collections, blogs, pages };
    } catch (err) {
      console.log(`MySQL unavailable (${err.code || err.message}), falling back to ${LIVE_API_BASE}...`);
    } finally {
      if (conn) await conn.end().catch(() => {});
    }
  }

  const fetchJson = async (ep) => {
    const res = await fetch(`${LIVE_API_BASE}${ep}`);
    if (!res.ok) throw new Error(`GET ${LIVE_API_BASE}${ep} -> HTTP ${res.status}`);
    return res.json();
  };

  const [products, categories, collections, blogs, pages] = await Promise.all([
    fetchJson('/api/products'),
    fetchJson('/api/categories'),
    fetchJson('/api/collections'),
    fetchJson('/api/blogs'),
    fetchJson('/api/pages')
  ]);

  return { source: LIVE_API_BASE, products, categories, collections, blogs, pages };
}

function buildPageHtml(templateHtml, {
  title,
  description,
  keywords = '',
  canonicalUrl,
  ogType = 'website',
  ogImage = `${SITE_URL}/valuelife_logo.png`,
  extraHead = '',
  schemaObj = null,
  bodyHtml = ''
}) {
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description || DEFAULT_DESC);
  const safeCanon = escapeHtml(canonicalUrl);
  const safeImg = escapeHtml(ogImage);

  let html = templateHtml;

  // Replace default <title> & default <meta name="description">
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  html = html.replace(/<meta\s+name="description"[^>]*>/i, `<meta name="description" content="${safeDesc}" />`);

  const injectedHead = [
    keywords ? `<meta name="keywords" content="${escapeHtml(keywords)}" />` : '',
    `<meta name="robots" content="index, follow" />`,
    canonicalUrl ? `<link rel="canonical" href="${safeCanon}" />` : '',
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    canonicalUrl ? `<meta property="og:url" content="${safeCanon}" />` : '',
    `<meta property="og:type" content="${escapeHtml(ogType)}" />`,
    `<meta property="og:site_name" content="ValueLife Essentials" />`,
    `<meta property="og:image" content="${safeImg}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${safeImg}" />`,
    extraHead,
    schemaObj ? `<script type="application/ld+json">${safeJsonLd(schemaObj)}</script>` : ''
  ].filter(Boolean).join('\n    ');

  html = html.replace('</head>', `    ${injectedHead}\n  </head>`);
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root">${bodyHtml}</div>`
  );

  return html;
}

function writeRelSeoFile(relPath, content) {
  const cleanRel = String(relPath).replace(/^\/+/, '');
  const fullPath = path.join(SEO_PAGES_DIR, cleanRel);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
}

function buildNavHeaderFooterHtml(categories) {
  const catLinks = (categories || [])
    .filter(c => c?.slug)
    .map(c => `<a href="/category/${escapeHtml(c.slug)}" style="margin-right:12px;color:#1b4332">${escapeHtml(c.name)}</a>`)
    .join(' ');
  const footerLinks = [
    '<a href="/products">All Products</a>',
    '<a href="/offers">Offers</a>',
    '<a href="/bestsellers">Best Sellers</a>',
    '<a href="/new-arrivals">New Arrivals</a>',
    '<a href="/blog">Blog</a>',
    '<a href="/pages/about-us">About Us</a>',
    '<a href="/pages/contact-us">Contact Us</a>',
    '<a href="/pages/shipping-policy">Shipping Policy</a>',
    '<a href="/pages/refund-policy">Refund Policy</a>',
    '<a href="/pages/privacy-policy">Privacy Policy</a>',
    '<a href="/pages/terms-of-service">Terms of Service</a>',
    '<a href="/pages/faq">FAQ</a>',
    '<a href="/pages/track-order">Track Order</a>'
  ].join(' · ');

  return { catLinks, footerLinks };
}

function updateHtaccessRedirects(oldRedirectMap) {
  if (!fs.existsSync(HTACCESS_PATH)) return;
  const content = fs.readFileSync(HTACCESS_PATH, 'utf8');

  const lines = Object.entries(oldRedirectMap)
    .filter(([oldSlug, newSlug]) => oldSlug && newSlug && oldSlug !== newSlug && /^[a-z0-9-]+$/i.test(oldSlug))
    .map(([oldSlug, newSlug]) => `  RewriteRule ^products/${oldSlug}$ /products/${newSlug} [R=301,L]`);

  const block = [
    '  # BEGIN OLD_SLUG_301_REDIRECTS',
    ...lines,
    '  # END OLD_SLUG_301_REDIRECTS'
  ].join('\n');

  let updated;
  if (/^\s*#\s*BEGIN OLD_SLUG_301_REDIRECTS[\s\S]*?#\s*END OLD_SLUG_301_REDIRECTS/m.test(content)) {
    updated = content.replace(
      /^\s*#\s*BEGIN OLD_SLUG_301_REDIRECTS[\s\S]*?#\s*END OLD_SLUG_301_REDIRECTS/m,
      block
    );
  } else {
    updated = content.replace('# END OLD_SLUG_ANCHOR', block);
  }

  fs.writeFileSync(HTACCESS_PATH, updated, 'utf8');
  if (fs.existsSync(DIST_DIR)) {
    fs.writeFileSync(DIST_HTACCESS_PATH, updated, 'utf8');
  }
  return lines.length;
}

(async () => {
  if (!fs.existsSync(SOURCE_INDEX)) {
    throw new Error('index.html not found at project root');
  }

  // Strip dev /src/main.jsx tag & replace with placeholder for sync_seo_assets.cjs
  const rawSourceIndex = fs.readFileSync(SOURCE_INDEX, 'utf8');
  const templateHtml = rawSourceIndex.replace(
    /<script\s+type="module"\s+src="\/src\/main\.jsx"[^>]*><\/script>/i,
    '<!-- VITE_ASSETS -->'
  );
  const data = await fetchCatalogData();
  const { products, categories, collections, blogs, pages } = data;
  const activeProducts = products.filter(p => !p.status || String(p.status).toLowerCase() === 'active');

  // 1. Clean & rebuild SEO snapshots into public/seo-pages + sitemaps
  if (fs.existsSync(SEO_PAGES_DIR)) {
    fs.rmSync(SEO_PAGES_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(SEO_PAGES_DIR, { recursive: true });

  const today = new Date().toISOString().split('T')[0];
  const { xml, count: sitemapCount } = buildSitemapXml({
    products: activeProducts,
    categories,
    collections,
    blogs,
    pages,
    storefrontUrl: SITE_URL,
    today,
    productMinDate: today
  });

  fs.writeFileSync(PUBLIC_SITEMAP, xml, 'utf8');
  if (fs.existsSync(DIST_DIR)) {
    fs.writeFileSync(DIST_SITEMAP, xml, 'utf8');
  }

  const { catLinks, footerLinks } = buildNavHeaderFooterHtml(categories);
  const productsByCat = new Map();
  for (const p of activeProducts) {
    const cid = Number(p.category_id);
    if (!productsByCat.has(cid)) productsByCat.set(cid, []);
    productsByCat.get(cid).push(p);
  }
  const productsByCol = new Map();
  for (const p of activeProducts) {
    for (const cid of (p.collection_ids || [])) {
      const n = Number(cid);
      if (!productsByCol.has(n)) productsByCol.set(n, []);
      productsByCol.get(n).push(p);
    }
  }

  let htmlCount = 0;

  // 2. Homepage Snapshot (__home.html)
  const featuredListHtml = activeProducts.slice(0, 36).map(p =>
    `<li><a href="/products/${escapeHtml(p.slug)}">${escapeHtml(p.title)}</a> — ₹${Number(p.price_inr || 0)}</li>`
  ).join('\n');
  const blogSummaryHtml = (blogs || []).slice(0, 5).map(b =>
    `<li><a href="/blog/${escapeHtml(b.slug)}">${escapeHtml(b.title)}</a></li>`
  ).join('\n');

  writeRelSeoFile('__home.html', buildPageHtml(templateHtml, {
    title: 'ValueLife Essentials | Pure Organic & Wellness Products',
    description: DEFAULT_DESC,
    canonicalUrl: `${SITE_URL}/`,
    ogType: 'website',
    schemaObj: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'ValueLife Essentials',
      url: `${SITE_URL}/`,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${SITE_URL}/products?q={search_term_string}`,
        'query-input': 'required name=search_term_string'
      }
    },
    bodyHtml: `<main style="max-width:1200px;margin:0 auto;padding:24px;font-family:sans-serif">
      <h1>ValueLife Essentials — Pure Organic &amp; Natural Wellness Store</h1>
      <p>${escapeHtml(DEFAULT_DESC)}</p>
      <nav aria-label="Categories">${catLinks}</nav>
      <section><h2>Featured Organic Products</h2><ul>${featuredListHtml}</ul></section>
      <section><h2>Wellness Journal</h2><ul>${blogSummaryHtml}</ul></section>
      <footer>${footerLinks}</footer>
    </main>`
  }));
  htmlCount++;

  // 3. Collection & Top-Level Listing Pages
  const renderCatalogSnapshot = (relFile, routePath, heading, desc, listItems) => {
    const itemsHtml = listItems.slice(0, 120).map(p =>
      `<li><a href="/products/${escapeHtml(p.slug)}">${escapeHtml(p.title)}</a> — ₹${Number(p.price_inr || 0)}</li>`
    ).join('\n');
    writeRelSeoFile(relFile, buildPageHtml(templateHtml, {
      title: `${heading} | ValueLife Essentials`,
      description: desc,
      canonicalUrl: `${SITE_URL}${routePath}`,
      ogType: 'website',
      schemaObj: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: heading,
        description: desc,
        url: `${SITE_URL}${routePath}`
      },
      bodyHtml: `<main style="max-width:1200px;margin:0 auto;padding:24px;font-family:sans-serif">
        <nav><a href="/">Home</a> &gt; <span>${escapeHtml(heading)}</span></nav>
        <h1>${escapeHtml(heading)}</h1>
        <p>${escapeHtml(desc)}</p>
        <nav aria-label="Categories">${catLinks}</nav>
        <ul>${itemsHtml}</ul>
        <footer>${footerLinks}</footer>
      </main>`
    }));
    htmlCount++;
  };

  renderCatalogSnapshot('products.html', '/products', 'All Organic & Natural Wellness Products', 'Browse all pure organic groceries, herbs, spices, flours, and personal care items at ValueLife Essentials.', activeProducts);
  renderCatalogSnapshot('offers.html', '/offers', 'Special Offers & Deals', 'Save on ValueLife Essentials natural groceries and Ayurvedic wellness products.', activeProducts);
  renderCatalogSnapshot('bestsellers.html', '/bestsellers', 'Best Selling Natural & Ayurvedic Products', 'Shop ValueLife Essentials customer-favorite natural and organic essentials.', activeProducts.filter(p => p.is_best_product === 1).length ? activeProducts.filter(p => p.is_best_product === 1) : activeProducts);
  renderCatalogSnapshot('new-arrivals.html', '/new-arrivals', 'New Arrivals - Fresh Natural Essentials', 'Explore our latest natural powders, seeds, millets, and botanical essentials.', activeProducts);

  for (const cat of categories) {
    if (!cat?.slug) continue;
    const catProds = productsByCat.get(Number(cat.id)) || [];
    renderCatalogSnapshot(
      `category/${cat.slug}.html`,
      `/category/${cat.slug}`,
      `${cat.name} - Buy Pure Natural Products Online`,
      `Shop authentic ${cat.name} at ValueLife Essentials. Lab-tested natural & organic essentials delivered across India.`,
      catProds
    );
  }

  for (const col of collections) {
    const slug = String(col?.slug || '').trim();
    if (!slug || ['offers', 'bestsellers', 'new-arrivals'].includes(slug.toLowerCase())) continue;
    const colProds = productsByCol.get(Number(col.id)) || [];
    renderCatalogSnapshot(
      `collection/${slug}.html`,
      `/collection/${slug}`,
      `${col.name} Collection`,
      `Explore our curated ${col.name} selection from ValueLife Essentials.`,
      colProds
    );
  }

  // 4. Individual Product Snapshots (777 Products)
  for (let i = 0; i < activeProducts.length; i++) {
    const p = activeProducts[i];
    const slug = String(p.slug || p.id).trim();
    if (!slug) continue;

    const prodUrl = `${SITE_URL}/products/${slug}`;
    const title = p.seo_title || `${p.title} - Buy Online at Best Price | ValueLife Essentials`;
    const description = p.seo_description || stripTags(p.description, 160) || DEFAULT_DESC;
    const mainImg = resolveAbsoluteImg(p.image_url || p.thumbnail || p.images?.[0]);
    const price = Number(p.price_inr || p.price || 0);
    const inStock = p.stock === undefined || p.stock === null || Number(p.stock) > 0;

    const relatedPool = (productsByCat.get(Number(p.category_id)) || activeProducts)
      .filter(r => r.slug !== slug)
      .slice(0, 8);
    const relatedHtml = relatedPool.map(r =>
      `<li><a href="/products/${escapeHtml(r.slug)}">${escapeHtml(r.title)}</a> — ₹${Number(r.price_inr || 0)}</li>`
    ).join('\n');
    const variantsHtml = (p.variants || []).map(v =>
      `<li>${escapeHtml(v.variant_name || v.title)} — ₹${Number(v.price_inr || price)}</li>`
    ).join('');

    const schemaObj = {
      '@context': 'https://schema.org/',
      '@type': 'Product',
      name: p.title,
      image: [mainImg, ...(p.images || []).slice(0, 4).map(resolveAbsoluteImg)].filter((v, idx, a) => a.indexOf(v) === idx),
      description,
      sku: p.sku || `VL-${p.id}`,
      mpn: String(p.id),
      brand: { '@type': 'Brand', name: p.vendor || 'ValueLife Essentials' },
      offers: {
        '@type': 'Offer',
        url: prodUrl,
        priceCurrency: 'INR',
        price: String(price),
        priceValidUntil: '2027-12-31',
        itemCondition: 'https://schema.org/NewCondition',
        availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        seller: { '@type': 'Organization', name: 'ValueLife Essentials' }
      }
    };

    const extraHead = [
      `<meta property="og:price:amount" content="${escapeHtml(String(price))}" />`,
      '<meta property="og:price:currency" content="INR" />'
    ].join('\n    ');

    const safeDescHtml = sanitizeBasicHtml(p.description || '') || `<p>${escapeHtml(description)}</p>`;
    const catBreadcrumb = p.category_slug
      ? `<a href="/category/${escapeHtml(p.category_slug)}">${escapeHtml(p.category_name || p.category_slug)}</a> &gt; `
      : '';

    writeRelSeoFile(`products/${slug}.html`, buildPageHtml(templateHtml, {
      title,
      description,
      keywords: p.seo_keywords || '',
      canonicalUrl: prodUrl,
      ogType: 'product',
      ogImage: mainImg,
      extraHead,
      schemaObj,
      bodyHtml: `<main style="max-width:1100px;margin:0 auto;padding:24px;font-family:sans-serif">
        <nav><a href="/">Home</a> &gt; <a href="/products">Products</a> &gt; ${catBreadcrumb}<span>${escapeHtml(p.title)}</span></nav>
        <article>
          <h1>${escapeHtml(p.title)}</h1>
          <img src="${escapeHtml(mainImg)}" alt="${escapeHtml(p.title)}" width="400" height="400" />
          <p><strong>Price:</strong> ₹${price} INR ${inStock ? '(In Stock)' : '(Out of Stock)'}</p>
          ${p.sku ? `<p><strong>SKU:</strong> ${escapeHtml(p.sku)}</p>` : ''}
          ${variantsHtml ? `<section><h2>Available Packs</h2><ul>${variantsHtml}</ul></section>` : ''}
          <section><h2>Product Description &amp; Benefits</h2><div>${safeDescHtml}</div></section>
        </article>
        <section><h2>Related Products</h2><ul>${relatedHtml}</ul></section>
        <footer>${footerLinks}</footer>
      </main>`
    }));
    htmlCount++;
  }

  // 5. Blog Listing & Articles
  const blogItemsHtml = (blogs || []).map(b =>
    `<li><a href="/blog/${escapeHtml(b.slug)}">${escapeHtml(b.title)}</a><p>${escapeHtml(b.excerpt || stripTags(b.content, 160))}</p></li>`
  ).join('\n');
  writeRelSeoFile('blog.html', buildPageHtml(templateHtml, {
    title: 'Wellness & Organic Living Journal | ValueLife Essentials',
    description: 'Read Ayurvedic wellness guides, traditional herb preparation methods, and organic living insights.',
    canonicalUrl: `${SITE_URL}/blog`,
    ogType: 'blog',
    bodyHtml: `<main style="max-width:1000px;margin:0 auto;padding:24px;font-family:sans-serif">
      <nav><a href="/">Home</a> &gt; <span>Wellness Journal</span></nav>
      <h1>ValueLife Wellness &amp; Organic Living Journal</h1>
      <ul>${blogItemsHtml}</ul>
      <footer>${footerLinks}</footer>
    </main>`
  }));
  htmlCount++;

  for (const blog of blogs || []) {
    if (!blog?.slug) continue;
    const bUrl = `${SITE_URL}/blog/${blog.slug}`;
    const bDesc = blog.seo_description || blog.excerpt || stripTags(blog.content, 160) || DEFAULT_DESC;
    writeRelSeoFile(`blog/${blog.slug}.html`, buildPageHtml(templateHtml, {
      title: blog.seo_title || `${blog.title} | ValueLife Wellness Journal`,
      description: bDesc,
      canonicalUrl: bUrl,
      ogType: 'article',
      ogImage: resolveAbsoluteImg(blog.featured_image),
      schemaObj: {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: blog.title,
        description: bDesc,
        mainEntityOfPage: bUrl
      },
      bodyHtml: `<main style="max-width:900px;margin:0 auto;padding:24px;font-family:sans-serif">
        <nav><a href="/">Home</a> &gt; <a href="/blog">Journal</a> &gt; <span>${escapeHtml(blog.title)}</span></nav>
        <article>
          <h1>${escapeHtml(blog.title)}</h1>
          <div>${sanitizeBasicHtml(blog.content || `<p>${escapeHtml(bDesc)}</p>`)}</div>
        </article>
        <footer>${footerLinks}</footer>
      </main>`
    }));
    htmlCount++;
  }

  // 6. Custom CMS Pages (+ FAQ & Track Order fallbacks)
  const seenPageSlugs = new Set();
  const ignoreAliasPages = new Set(['blog', 'cancellation-policy', 'returns-refund', 'contact', 'about']);
  const pageList = [...(pages || [])];
  if (!pageList.some(p => p.slug === 'faq')) {
    pageList.push({
      slug: 'faq',
      title: 'Frequently Asked Questions (FAQ)',
      seo_description: 'Answers to common questions about ValueLife Essentials products, shipping, and COD orders.',
      content: '<h2>Frequently Asked Questions</h2><p>Find answers about our pure botanical products, pan-India delivery, and COD support.</p>'
    });
  }
  if (!pageList.some(p => p.slug === 'track-order')) {
    pageList.push({
      slug: 'track-order',
      title: 'Track Your Order',
      seo_description: 'Track your ValueLife Essentials order and courier AWB status across India.',
      content: '<h2>Track Your Order</h2><p>Sign in to My Account or contact WhatsApp support at +91 78931 00755 with your Order ID for live AWB tracking.</p>'
    });
  }

  for (const pg of pageList) {
    const pSlug = String(pg?.slug || '').trim().toLowerCase();
    if (!pSlug || ignoreAliasPages.has(pSlug) || seenPageSlugs.has(pSlug)) continue;
    seenPageSlugs.add(pSlug);
    const pDesc = pg.seo_description || stripTags(pg.content || pg.content_html, 160) || DEFAULT_DESC;
    writeRelSeoFile(`pages/${pSlug}.html`, buildPageHtml(templateHtml, {
      title: pg.seo_title || `${pg.title} | ValueLife Essentials`,
      description: pDesc,
      canonicalUrl: `${SITE_URL}/pages/${pSlug}`,
      ogType: 'article',
      bodyHtml: `<main style="max-width:900px;margin:0 auto;padding:24px;font-family:sans-serif">
        <nav><a href="/">Home</a> &gt; <span>${escapeHtml(pg.title)}</span></nav>
        <article>
          <h1>${escapeHtml(pg.title)}</h1>
          <div>${sanitizeBasicHtml(pg.content || pg.content_html || `<p>${escapeHtml(pDesc)}</p>`)}</div>
        </article>
        <footer>${footerLinks}</footer>
      </main>`
    }));
    htmlCount++;
  }

  // 7. Update public/.htaccess & dist/.htaccess with old-slug 301 map
  let redirectCount = 0;
  if (fs.existsSync(OLD_REDIRECTS_PATH)) {
    const map = JSON.parse(fs.readFileSync(OLD_REDIRECTS_PATH, 'utf8'));
    redirectCount = updateHtaccessRedirects(map) || 0;
  }

  // 8. Mirror to dist/seo-pages if dist/ already exists, then sync Vite assets if built
  if (fs.existsSync(DIST_DIR)) {
    if (fs.existsSync(DIST_SEO_PAGES_DIR)) {
      fs.rmSync(DIST_SEO_PAGES_DIR, { recursive: true, force: true });
    }
    fs.cpSync(SEO_PAGES_DIR, DIST_SEO_PAGES_DIR, { recursive: true, force: true });
    require('./sync_seo_assets.cjs');
  }

  console.log(`SEO generation complete from ${data.source}: ${htmlCount} pre-rendered HTML pages | ${sitemapCount} sitemap URLs | ${redirectCount} 301 legacy product redirects`);
})();
