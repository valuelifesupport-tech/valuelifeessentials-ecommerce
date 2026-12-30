/**
 * ValueLife Essentials — Zero-Dependency Post-Build Asset Sync
 * Runs automatically right after `vite build` (including inside Hostinger deployments).
 * Reads compiled JS & CSS tags from dist/index.html and stamps them into every
 * pre-rendered HTML snapshot under dist/seo-pages/.
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DIST_INDEX = path.join(DIST_DIR, 'index.html');
const SEO_PAGES_DIR = path.join(DIST_DIR, 'seo-pages');

function walkHtmlFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHtmlFiles(full, out);
    else if (entry.isFile() && entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

function run() {
  if (!fs.existsSync(DIST_INDEX) || !fs.existsSync(SEO_PAGES_DIR)) {
    console.log('sync_seo_assets: skipping (dist/index.html or dist/seo-pages not found)');
    return;
  }

  const distHtml = fs.readFileSync(DIST_INDEX, 'utf8');
  const scriptMatches = distHtml.match(/<script\s+type="module"[^>]*src="\/assets\/[^"]+\.js"[^>]*><\/script>/gi) || [];
  const cssMatches = distHtml.match(/<link\s+rel="stylesheet"[^>]*href="\/assets\/[^"]+\.css"[^>]*>/gi) || [];
  const assetBlock = [...scriptMatches, ...cssMatches].join('\n    ');

  if (!assetBlock) {
    console.log('sync_seo_assets: no compiled Vite asset tags found in dist/index.html');
    return;
  }

  const files = walkHtmlFiles(SEO_PAGES_DIR);
  let updated = 0;

  for (const filePath of files) {
    let html = fs.readFileSync(filePath, 'utf8');
    if (html.includes('<!-- VITE_ASSETS -->')) {
      html = html.replace('<!-- VITE_ASSETS -->', assetBlock);
    } else {
      html = html
        .replace(/<script\s+type="module"[^>]*src="\/assets\/[^"]+\.js"[^>]*><\/script>\s*/gi, '')
        .replace(/<link\s+rel="stylesheet"[^>]*href="\/assets\/[^"]+\.css"[^>]*>\s*/gi, '')
        .replace('</head>', `    ${assetBlock}\n  </head>`);
    }
    fs.writeFileSync(filePath, html, 'utf8');
    updated++;
  }

  console.log(`sync_seo_assets: stamped ${scriptMatches.length} JS + ${cssMatches.length} CSS tag(s) into ${updated} dist/seo-pages/*.html files`);
}

run();
