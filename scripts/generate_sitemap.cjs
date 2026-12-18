const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '../server/.env') });

const { DEFAULT_STOREFRONT_URL, buildSitemapXml } = require('../server/utils/sitemapBuilder.cjs');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_SITEMAP = path.join(ROOT_DIR, 'public/sitemap.xml');
const DIST_SITEMAP = path.join(ROOT_DIR, 'dist/sitemap.xml');
const LIVE_API_BASE = (process.env.LIVE_API_URL || 'https://backend.valuelifeessentials.com').replace(/\/+$/, '');
const STOREFRONT_URL = (process.env.STOREFRONT_URL || DEFAULT_STOREFRONT_URL).replace(/\/+$/, '');

async function fetchFromMysql() {
  if (!process.env.MYSQL_HOST || process.env.FORCE_API_SITEMAP === '1') {
    return null;
  }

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

    const [products] = await conn.query("SELECT id, title, slug, status, created_at FROM products WHERE status = 'Active' OR status IS NULL ORDER BY id DESC");
    const [categories] = await conn.query('SELECT id, name, slug FROM categories ORDER BY id ASC');
    const [collections] = await conn.query('SELECT id, name, slug FROM collections ORDER BY id ASC');
    const [blogs] = await conn.query('SELECT id, title, slug, is_published, created_at, updated_at FROM blog_posts WHERE is_published = 1 ORDER BY id DESC');
    const [pages] = await conn.query('SELECT id, title, slug, is_published, created_at FROM custom_pages WHERE is_published = 1 OR is_published IS NULL ORDER BY id ASC');

    return { source: 'mysql', products, categories, collections, blogs, pages };
  } catch (err) {
    console.log(`MySQL unavailable (${err.code || err.message}), falling back to ${LIVE_API_BASE}...`);
    return null;
  } finally {
    if (conn) await conn.end().catch(() => {});
  }
}

async function fetchJsonStrict(endpoint) {
  const res = await fetch(`${LIVE_API_BASE}${endpoint}`);
  if (!res.ok) {
    throw new Error(`GET ${LIVE_API_BASE}${endpoint} failed with HTTP ${res.status}`);
  }
  return res.json();
}

async function fetchFromLiveApi() {
  const [products, categories, collections, blogs, pages] = await Promise.all([
    fetchJsonStrict('/api/products'),
    fetchJsonStrict('/api/categories'),
    fetchJsonStrict('/api/collections'),
    fetchJsonStrict('/api/blogs'),
    fetchJsonStrict('/api/pages')
  ]);
  return { source: LIVE_API_BASE, products, categories, collections, blogs, pages };
}

(async () => {
  const data = (await fetchFromMysql()) || (await fetchFromLiveApi());

  // Remove any stale generated XML before writing fresh output
  for (const filePath of [PUBLIC_SITEMAP, DIST_SITEMAP]) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }

  const today = new Date().toISOString().split('T')[0];
  const { xml, count } = buildSitemapXml({
    ...data,
    storefrontUrl: STOREFRONT_URL,
    today,
    productMinDate: today
  });

  fs.mkdirSync(path.dirname(PUBLIC_SITEMAP), { recursive: true });
  fs.writeFileSync(PUBLIC_SITEMAP, xml, 'utf8');

  if (fs.existsSync(path.dirname(DIST_SITEMAP))) {
    fs.writeFileSync(DIST_SITEMAP, xml, 'utf8');
  }

  console.log(`Generated ${PUBLIC_SITEMAP} from ${data.source} | products=${data.products.length} | total_urls=${count} | bytes=${Buffer.byteLength(xml, 'utf8')}`);
})();
