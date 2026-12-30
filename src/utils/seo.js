/**
 * Dynamic SEO & Structured Data Manager for ValueLife Essentials
 * Automatically updates document head, OpenGraph tags, canonical links,
 * robots directives, and Schema.org JSON-LD across every storefront route.
 */

const DEFAULT_TITLE = 'ValueLife Essentials | Pure Organic & Wellness Products';
const DEFAULT_DESCRIPTION = 'Shop certified 100% pure organic groceries, herbal supplements, edible cold-pressed oils, and natural ayurvedic wellness products at ValueLife Essentials.';
const SITE_URL = 'https://valuelifeessentials.com';

/**
 * Strips HTML tags and normalizes whitespace for clean meta descriptions.
 */
export function cleanText(html, maxLength = 160) {
  if (!html || typeof html !== 'string') return '';
  const plain = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (plain.length <= maxLength) return plain;
  return plain.substring(0, maxLength).trim() + '...';
}

/**
 * Sets or updates a <meta> tag in <head>.
 */
export function setMetaTag(attributeName, attributeValue, content) {
  if (typeof document === 'undefined') return;
  if (!content) return;

  const selector = `meta[${attributeName}="${attributeValue}"]`;
  let element = document.head.querySelector(selector);

  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attributeName, attributeValue);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

/**
 * Sets or updates the canonical <link rel="canonical"> tag.
 */
export function setCanonicalUrl(url) {
  if (typeof document === 'undefined') return;
  if (!url) return;
  let element = document.head.querySelector('link[rel="canonical"]');
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', 'canonical');
    document.head.appendChild(element);
  }
  element.setAttribute('href', url);
}

/**
 * Removes <link rel="canonical"> (used on client-side 404 views).
 */
export function removeCanonicalUrl() {
  if (typeof document === 'undefined') return;
  const element = document.head.querySelector('link[rel="canonical"]');
  if (element && element.parentNode) {
    element.parentNode.removeChild(element);
  }
}

/**
 * Controls <meta name="robots" content="..."> safely across SPA route transitions.
 */
export function setRobotsMeta(content = 'index, follow') {
  setMetaTag('name', 'robots', content);
}

/**
 * Injects or updates a JSON-LD structured data script for Google Rich Snippets.
 */
export function setStructuredData(id, schemaObj) {
  if (typeof document === 'undefined') return;
  let script = document.getElementById(id);
  if (!script) {
    script = document.createElement('script');
    script.setAttribute('type', 'application/ld+json');
    script.setAttribute('id', id);
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(schemaObj, null, 2);
}

/**
 * Removes structured data script by id.
 */
export function removeStructuredData(id) {
  if (typeof document === 'undefined') return;
  const script = document.getElementById(id);
  if (script && script.parentNode) {
    script.parentNode.removeChild(script);
  }
}

/**
 * Prevents Soft 404 indexing when a client-side SPA route has no matching DB entity.
 */
export function applyNotFoundSEO(label = 'Page Not Found') {
  if (typeof document === 'undefined') return () => {};
  document.title = `404 ${label} | ValueLife Essentials`;
  setMetaTag('name', 'description', `${label}. Explore certified pure organic & wellness essentials at ValueLife Essentials.`);
  setRobotsMeta('noindex, nofollow');
  removeCanonicalUrl();
  removeStructuredData('product-schema-jsonld');
  removeStructuredData('page-schema-jsonld');
  return () => {
    setRobotsMeta('index, follow');
    document.title = DEFAULT_TITLE;
  };
}

/**
 * Applies Homepage SEO metadata, canonical URL, and Store/Organization JSON-LD.
 */
export function applyHomeSEO() {
  if (typeof document === 'undefined') return () => {};
  const homeUrl = `${SITE_URL}/`;
  document.title = DEFAULT_TITLE;
  setRobotsMeta('index, follow');
  setMetaTag('name', 'description', DEFAULT_DESCRIPTION);
  setCanonicalUrl(homeUrl);
  setMetaTag('property', 'og:title', DEFAULT_TITLE);
  setMetaTag('property', 'og:description', DEFAULT_DESCRIPTION);
  setMetaTag('property', 'og:url', homeUrl);
  setMetaTag('property', 'og:type', 'website');
  setMetaTag('property', 'og:site_name', 'ValueLife Essentials');
  setMetaTag('property', 'og:image', `${SITE_URL}/valuelife_logo.png`);
  setStructuredData('page-schema-jsonld', {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'ValueLife Essentials',
    url: homeUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE_URL}/products?q={search_term_string}`,
      'query-input': 'required name=search_term_string'
    }
  });
  return () => {
    removeStructuredData('page-schema-jsonld');
  };
}

/**
 * Applies dynamic SEO for Catalog, Category, Collection, Offers, Best Sellers, and Search routes.
 */
export function applyCatalogSEO({ route = {}, categories = [], collections = [], searchQuery = '' } = {}) {
  if (typeof document === 'undefined') return () => {};

  if (searchQuery && String(searchQuery).trim()) {
    document.title = `Search: ${String(searchQuery).trim()} | ValueLife Essentials`;
    setRobotsMeta('noindex, follow');
    setCanonicalUrl(`${SITE_URL}/products`);
    return () => setRobotsMeta('index, follow');
  }

  let path = '/products';
  let title = 'All Organic & Natural Wellness Products | ValueLife Essentials';
  let description = 'Browse our complete catalog of certified 100% pure organic herbs, flours, millets, cold-pressed oils, and natural daily essentials.';

  if (route?.category) {
    const target = String(route.category).trim().toLowerCase();
    const cat = (categories || []).find(
      c => String(c.id) === target || String(c.slug || '').toLowerCase() === target || String(c.name || '').toLowerCase() === target
    );
    const catSlug = cat?.slug || target;
    const catName = cat?.name || String(route.category).replace(/-/g, ' ');
    path = `/category/${catSlug}`;
    title = `${catName} - Buy Pure Natural Products Online | ValueLife Essentials`;
    description = `Shop authentic ${catName} products at ValueLife Essentials. 100% natural, lab-tested, and hygienically packed with fast India-wide shipping.`;
  } else if (route?.collection) {
    const target = String(route.collection).trim().toLowerCase();
    const col = (collections || []).find(
      c => String(c.id) === target || String(c.slug || '').toLowerCase() === target || String(c.name || '').toLowerCase() === target
    );
    const colSlug = col?.slug || target;
    const colName = col?.name || String(route.collection).replace(/-/g, ' ');
    path = `/collection/${colSlug}`;
    title = `${colName} Collection | ValueLife Essentials`;
    description = `Explore our curated ${colName} collection of natural and organic wellness essentials.`;
  } else if (route?.view === 'offers') {
    path = '/offers';
    title = 'Special Offers & Deals on Natural Essentials | ValueLife Essentials';
    description = 'Save on ValueLife Essentials pure herbs, superfoods, and daily natural groceries with exclusive bundle deals and discounts.';
  } else if (route?.view === 'bestsellers') {
    path = '/bestsellers';
    title = 'Best Selling Natural & Ayurvedic Products | ValueLife Essentials';
    description = 'Discover ValueLife Essentials customer favorites and best-selling organic wellness essentials across India.';
  } else if (route?.view === 'new_arrivals') {
    path = '/new-arrivals';
    title = 'New Arrivals - Fresh Natural Essentials | ValueLife Essentials';
    description = 'Shop the newest pure botanical powders, seeds, millets, and personal care arrivals from ValueLife Essentials.';
  }

  const canonical = `${SITE_URL}${path}`;
  document.title = title;
  setRobotsMeta('index, follow');
  setMetaTag('name', 'description', description);
  setCanonicalUrl(canonical);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', canonical);
  setMetaTag('property', 'og:type', 'website');
  setMetaTag('property', 'og:site_name', 'ValueLife Essentials');
  setStructuredData('page-schema-jsonld', {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title,
    description,
    url: canonical
  });

  return () => {
    document.title = DEFAULT_TITLE;
    setMetaTag('name', 'description', DEFAULT_DESCRIPTION);
    removeStructuredData('page-schema-jsonld');
  };
}

/**
 * Applies SEO for Wellness Journal / Blog Listing.
 */
export function applyBlogListingSEO() {
  if (typeof document === 'undefined') return () => {};
  const canonical = `${SITE_URL}/blog`;
  const title = 'Wellness & Organic Living Journal | ValueLife Essentials';
  const description = 'Read science-backed Ayurvedic wellness guides, traditional herb preparation tips, and nutrition insights from ValueLife Essentials.';
  document.title = title;
  setRobotsMeta('index, follow');
  setMetaTag('name', 'description', description);
  setCanonicalUrl(canonical);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', canonical);
  setMetaTag('property', 'og:type', 'blog');
  setMetaTag('property', 'og:site_name', 'ValueLife Essentials');
  return () => {
    document.title = DEFAULT_TITLE;
    setMetaTag('name', 'description', DEFAULT_DESCRIPTION);
  };
}

/**
 * Applies dynamic SEO and BlogPosting JSON-LD for a single Blog Article.
 */
export function applyBlogDetailSEO(blog) {
  if (!blog || typeof document === 'undefined') return () => {};
  const blogUrl = `${SITE_URL}/blog/${blog.slug}`;
  const title = blog.seo_title || `${blog.title} | ValueLife Wellness Journal`;
  const description = blog.seo_description || blog.excerpt || cleanText(blog.content, 160) || DEFAULT_DESCRIPTION;
  const image = blog.featured_image || `${SITE_URL}/valuelife_logo.png`;

  document.title = title;
  setRobotsMeta('index, follow');
  setMetaTag('name', 'description', description);
  setCanonicalUrl(blogUrl);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', blogUrl);
  setMetaTag('property', 'og:type', 'article');
  setMetaTag('property', 'og:image', image);
  setMetaTag('property', 'og:site_name', 'ValueLife Essentials');
  setStructuredData('page-schema-jsonld', {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: blog.title,
    description,
    image,
    datePublished: blog.created_at || undefined,
    dateModified: blog.updated_at || blog.created_at || undefined,
    author: {
      '@type': 'Person',
      name: blog.author_name || 'ValueLife Wellness Editorial'
    },
    publisher: {
      '@type': 'Organization',
      name: 'ValueLife Essentials'
    },
    mainEntityOfPage: blogUrl
  });

  return () => {
    document.title = DEFAULT_TITLE;
    setMetaTag('name', 'description', DEFAULT_DESCRIPTION);
    removeStructuredData('page-schema-jsonld');
  };
}

/**
 * Applies full SEO optimization for a single Product Page.
 */
export function applyProductSEO(product, currency = 'INR') {
  if (!product || typeof document === 'undefined') return () => {};

  const productUrl = `${SITE_URL}/products/${product.slug || product.id}`;
  const price = product.price_inr || product.price || 0;

  // 1. Dynamic Title & Robots
  const title = product.seo_title || `${product.title} - Buy Online at Best Price | ValueLife Essentials`;
  document.title = title;
  setRobotsMeta('index, follow');

  // 2. Dynamic Description & Keywords
  const description = product.seo_description || cleanText(product.description, 160) || DEFAULT_DESCRIPTION;
  const keywords = product.seo_keywords || `${product.title}, buy ${product.title} online, organic ${product.product_type || 'wellness'}, pure organic, ValueLife Essentials`;

  setMetaTag('name', 'description', description);
  setMetaTag('name', 'keywords', keywords);

  // 3. Canonical URL
  setCanonicalUrl(productUrl);

  // 4. OpenGraph (Facebook, WhatsApp, LinkedIn)
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', productUrl);
  setMetaTag('property', 'og:type', 'product');
  setMetaTag('property', 'og:site_name', 'ValueLife Essentials');

  const mainImage = product.image_url || product.thumbnail || `${SITE_URL}/logo.png`;
  setMetaTag('property', 'og:image', mainImage);
  setMetaTag('property', 'og:price:amount', String(price));
  setMetaTag('property', 'og:price:currency', currency === 'INR' ? 'INR' : currency);

  // 5. Twitter Card
  setMetaTag('name', 'twitter:card', 'summary_large_image');
  setMetaTag('name', 'twitter:title', title);
  setMetaTag('name', 'twitter:description', description);
  setMetaTag('name', 'twitter:image', mainImage);

  // 6. Google Rich Snippet (Schema.org/Product JSON-LD)
  const schemaImages = [];
  if (mainImage) schemaImages.push(mainImage);
  if (Array.isArray(product.images)) {
    product.images.forEach(img => {
      const u = typeof img === 'string' ? img : img?.image_url;
      if (u && !schemaImages.includes(u)) schemaImages.push(u);
    });
  }

  const inStock = (product.stock === undefined || product.stock === null || product.stock > 0);

  const productSchema = {
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: product.title,
    image: schemaImages.length > 0 ? schemaImages : [mainImage],
    description,
    sku: product.sku || `VL-${product.id}`,
    mpn: String(product.id),
    brand: {
      '@type': 'Brand',
      name: product.vendor || 'ValueLife Essentials'
    },
    offers: {
      '@type': 'Offer',
      url: productUrl,
      priceCurrency: 'INR',
      price: String(price),
      priceValidUntil: '2027-12-31',
      itemCondition: 'https://schema.org/NewCondition',
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      seller: {
        '@type': 'Organization',
        name: 'ValueLife Essentials'
      }
    }
  };

  // Add AggregateRating if reviews exist
  const reviewCount = Number(product.reviews_count || product.review_count || (Array.isArray(product.reviews) ? product.reviews.length : 0));
  const avgRating = Number(product.avg_rating || product.rating || 5);
  if (reviewCount > 0) {
    productSchema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Math.min(5, Math.max(1, avgRating)).toFixed(1),
      reviewCount: String(reviewCount)
    };
  }

  setStructuredData('product-schema-jsonld', productSchema);

  return () => {
    document.title = DEFAULT_TITLE;
    setMetaTag('name', 'description', DEFAULT_DESCRIPTION);
    removeStructuredData('product-schema-jsonld');
  };
}

/**
 * Applies dynamic SEO optimization for a Custom Page.
 */
export function applyPageSEO(page) {
  if (!page || typeof document === 'undefined') return () => {};

  const pageUrl = `${SITE_URL}/pages/${page.slug || ''}`;
  const title = page.seo_title || `${page.title} | ValueLife Essentials`;
  const description = page.seo_description || cleanText(page.content || page.content_html, 160) || DEFAULT_DESCRIPTION;

  document.title = title;
  setRobotsMeta('index, follow');
  setMetaTag('name', 'description', description);
  setCanonicalUrl(pageUrl);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', pageUrl);
  setMetaTag('property', 'og:type', 'article');
  setMetaTag('property', 'og:site_name', 'ValueLife Essentials');

  return () => {
    document.title = DEFAULT_TITLE;
    setMetaTag('name', 'description', DEFAULT_DESCRIPTION);
  };
}
