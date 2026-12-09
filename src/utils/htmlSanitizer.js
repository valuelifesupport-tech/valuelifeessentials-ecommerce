/**
 * Safe HTML sanitizer and normalizer for rich product descriptions.
 * Preserves semantic formatting markup (<p>, headings, lists, links, images)
 * while stripping executable/dangerous scripts and event attributes.
 */

const BLOCKED_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'link',
  'meta',
  'base',
  'svg',
  'math'
]);

const ALLOWED_TAGS = new Set([
  'p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'del', 'mark', 'small', 'sub', 'sup',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'hr',
  'a', 'img', 'div', 'span',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td'
]);

const ALLOWED_ATTRS = new Set([
  'href', 'target', 'rel', 'src', 'alt', 'title', 'colspan', 'rowspan'
]);

function isSafeUrl(urlValue, attrName) {
  const clean = String(urlValue || '').trim();
  if (!clean) return false;
  if (clean.startsWith('/') || clean.startsWith('#')) return true;
  if (attrName === 'src' && /^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(clean)) {
    return true;
  }
  try {
    const parsed = new URL(clean, 'https://valuelifeessentials.com');
    const proto = parsed.protocol.toLowerCase();
    if (attrName === 'href') {
      return proto === 'http:' || proto === 'https:' || proto === 'mailto:' || proto === 'tel:';
    }
    return proto === 'http:' || proto === 'https:';
  } catch {
    return false;
  }
}

export function decodeEscapedHtmlIfNeeded(value = '') {
  const str = String(value || '');
  if (!str) return '';
  if (!/&lt;(p|div|br|b|strong|i|em|u|ul|ol|li|h[1-6]|a|img|blockquote|table|span)\b/i.test(str)) {
    return str;
  }
  return str
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&');
}

function escapePlainText(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function plainTextToParagraphHtml(text) {
  const clean = String(text || '').trim();
  if (!clean) return '';
  return clean
    .split(/\n{2,}/)
    .map(para => `<p>${escapePlainText(para).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

function sanitizeNodeTree(node, doc) {
  const children = Array.from(node.childNodes || []);
  for (const child of children) {
    if (child.nodeType === 1) {
      const tag = child.tagName.toLowerCase();
      if (BLOCKED_TAGS.has(tag)) {
        child.remove();
        continue;
      }

      if (!ALLOWED_TAGS.has(tag)) {
        // Unwrap unknown container tags while keeping their sanitized children
        sanitizeNodeTree(child, doc);
        const frag = doc.createDocumentFragment();
        while (child.firstChild) {
          frag.appendChild(child.firstChild);
        }
        child.replaceWith(frag);
        continue;
      }

      // Filter attributes strictly
      for (const attr of Array.from(child.attributes || [])) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on') || !ALLOWED_ATTRS.has(name)) {
          child.removeAttribute(attr.name);
          continue;
        }
        if ((name === 'href' || name === 'src') && !isSafeUrl(attr.value, name)) {
          child.removeAttribute(attr.name);
        }
      }

      if (tag === 'a') {
        const href = child.getAttribute('href');
        if (href) {
          child.setAttribute('target', '_blank');
          child.setAttribute('rel', 'noopener noreferrer');
        }
      }

      sanitizeNodeTree(child, doc);
    } else if (child.nodeType === 8) {
      // Remove HTML comments
      child.remove();
    }
  }
}

export function sanitizeRichHtml(rawHtml = '') {
  const input = String(rawHtml || '').trim();
  if (!input) return '';

  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(input, 'text/html');
      sanitizeNodeTree(doc.body, doc);
      return doc.body.innerHTML;
    } catch {
      // Fallback below
    }
  }

  return input
    .replace(/<(script|style|iframe|object|embed|svg|math|form)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|link|meta|base)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(href|src)\s*=\s*(['"])\s*(?:javascript:|vbscript:|data:text\/html)[\s\S]*?\2/gi, '');
}

export function formatDescriptionToSafeHtml(rawDescription = '') {
  const decoded = decodeEscapedHtmlIfNeeded(rawDescription || '');
  if (!decoded.trim()) return '';

  const hasHtmlTags = /<\/?[a-z][\s\S]*?>/i.test(decoded);
  if (!hasHtmlTags) {
    return plainTextToParagraphHtml(decoded);
  }

  return sanitizeRichHtml(decoded);
}

export function stripHtmlToText(rawHtml = '') {
  const decoded = decodeEscapedHtmlIfNeeded(rawHtml || '');
  return decoded
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
