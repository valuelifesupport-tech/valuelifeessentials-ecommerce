import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, List, ListOrdered, Link2, Image as ImageIcon, Code2, Eye, Eraser, UploadCloud, X } from 'lucide-react';
import { resolveImgUrl } from '../../../../utils/resolveImgUrl';
import { uploadFilesWithFallback } from '../../../../utils/fileUpload';

function decodeEscapedHtmlIfNeeded(value = '') {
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

function toVisualHtml(raw = '') {
  const decoded = decodeEscapedHtmlIfNeeded(raw);
  const trimmed = decoded.trim();
  if (!trimmed) return '';
  if (/<\/?[a-z][\s\S]*?>/i.test(decoded)) {
    return decoded;
  }
  const escaped = decoded
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped
    .split(/\n{2,}/)
    .map(para => `<p>${para.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function cleanVisualHtml(html = '') {
  const str = String(html || '').trim();
  if (!str || str === '<br>' || str === '<p><br></p>' || str === '<div><br></div>') {
    return '';
  }
  return str;
}

function escapeAttr(str = '') {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeHrefInput(raw = '') {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^(javascript:|vbscript:|data:)/i.test(trimmed)) return '';
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export default function ProductDescriptionEditor({
  value = '',
  onChange,
  productImages = [],
  adminFetch,
  showToast
}) {
  const [editorMode, setEditorMode] = useState('visual'); // 'visual' | 'html'
  const [showParagraphMenu, setShowParagraphMenu] = useState(false);
  const [showListMenu, setShowListMenu] = useState(false);
  const [showLinkPopover, setShowLinkPopover] = useState(false);
  const [showImagePopover, setShowImagePopover] = useState(false);
  const [activeFormats, setActiveFormats] = useState({ bold: false, italic: false, underline: false });

  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [imgUrl, setImgUrl] = useState('');
  const [imgAlt, setImgAlt] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);

  const visualRef = useRef(null);
  const htmlTextareaRef = useRef(null);
  const savedRangeRef = useRef(null);
  const savedHtmlSelRef = useRef({ start: 0, end: 0, text: '' });
  const lastEmittedRef = useRef(null);
  const prevModeRef = useRef('visual');

  useEffect(() => {
    const modeSwitched = prevModeRef.current !== editorMode;
    prevModeRef.current = editorMode;

    if (editorMode === 'visual' && visualRef.current) {
      const normalizedVal = value ?? '';
      if (lastEmittedRef.current === null || modeSwitched || normalizedVal !== lastEmittedRef.current) {
        visualRef.current.innerHTML = toVisualHtml(normalizedVal);
        lastEmittedRef.current = normalizedVal;
      }
    }
  }, [value, editorMode]);

  const emitChange = (nextHtml) => {
    const cleaned = cleanVisualHtml(nextHtml);
    lastEmittedRef.current = cleaned;
    onChange(cleaned);
  };

  const refreshActiveFormats = () => {
    if (editorMode !== 'visual') return;
    try {
      setActiveFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline')
      });
    } catch {
      // ignore unsupported command query errors
    }
  };

  const closeAllMenus = () => {
    setShowParagraphMenu(false);
    setShowListMenu(false);
    setShowLinkPopover(false);
    setShowImagePopover(false);
  };

  const saveCurrentSelection = () => {
    if (editorMode === 'visual') {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && visualRef.current?.contains(sel.anchorNode)) {
        savedRangeRef.current = sel.getRangeAt(0).cloneRange();
        return sel.toString();
      }
      savedRangeRef.current = null;
      return '';
    }
    const ta = htmlTextareaRef.current;
    if (ta) {
      const start = ta.selectionStart ?? 0;
      const end = ta.selectionEnd ?? 0;
      const selected = String(value || '').slice(start, end);
      savedHtmlSelRef.current = { start, end, text: selected };
      return selected;
    }
    return '';
  };

  const restoreVisualSelection = () => {
    if (!visualRef.current) return;
    visualRef.current.focus();
    if (savedRangeRef.current) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      }
    }
  };

  const wrapHtmlSelection = (openTag, closeTag, placeholder = '') => {
    const ta = htmlTextareaRef.current;
    const source = String(value || '');
    const start = ta ? (ta.selectionStart ?? source.length) : source.length;
    const end = ta ? (ta.selectionEnd ?? source.length) : source.length;
    const selected = source.slice(start, end) || placeholder;
    const inserted = `${openTag}${selected}${closeTag}`;
    const next = source.slice(0, start) + inserted + source.slice(end);
    emitChange(next);
    if (ta) {
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(start + openTag.length, start + openTag.length + selected.length);
      });
    }
  };

  const insertHtmlAtCursor = (snippet, overrideRange = null) => {
    const source = String(value || '');
    const start = overrideRange ? overrideRange.start : (htmlTextareaRef.current?.selectionStart ?? source.length);
    const end = overrideRange ? overrideRange.end : (htmlTextareaRef.current?.selectionEnd ?? source.length);
    const next = source.slice(0, start) + snippet + source.slice(end);
    emitChange(next);
    if (htmlTextareaRef.current) {
      const nextCursor = start + snippet.length;
      requestAnimationFrame(() => {
        htmlTextareaRef.current?.focus();
        htmlTextareaRef.current?.setSelectionRange(nextCursor, nextCursor);
      });
    }
  };

  const runCommand = (cmd, cmdValue = null) => {
    closeAllMenus();
    if (editorMode === 'visual') {
      if (!visualRef.current) return;
      visualRef.current.focus();
      document.execCommand(cmd, false, cmdValue);
      emitChange(visualRef.current.innerHTML);
      refreshActiveFormats();
      return;
    }

    if (cmd === 'bold') wrapHtmlSelection('<strong>', '</strong>', 'Bold text');
    else if (cmd === 'italic') wrapHtmlSelection('<em>', '</em>', 'Italic text');
    else if (cmd === 'underline') wrapHtmlSelection('<u>', '</u>', 'Underlined text');
    else if (cmd === 'removeFormat') {
      const ta = htmlTextareaRef.current;
      const source = String(value || '');
      if (ta) {
        const start = ta.selectionStart ?? 0;
        const end = ta.selectionEnd ?? 0;
        if (end > start) {
          const stripped = source.slice(start, end).replace(/<\/?(b|strong|i|em|u|s|span)[^>]*>/gi, '');
          insertHtmlAtCursor(stripped, { start, end });
        }
      }
    }
  };

  const applyBlockTag = (tag) => {
    setShowParagraphMenu(false);
    if (editorMode === 'visual') {
      if (!visualRef.current) return;
      visualRef.current.focus();
      document.execCommand('formatBlock', false, `<${tag}>`);
      emitChange(visualRef.current.innerHTML);
      return;
    }
    const labels = {
      p: 'Paragraph text',
      h2: 'Section Heading',
      h3: 'Subheading',
      h4: 'Small Heading',
      blockquote: 'Highlighted note'
    };
    wrapHtmlSelection(`<${tag}>`, `</${tag}>`, labels[tag] || 'Text');
  };

  const applyListTag = (ordered = false) => {
    setShowListMenu(false);
    if (editorMode === 'visual') {
      if (!visualRef.current) return;
      visualRef.current.focus();
      document.execCommand(ordered ? 'insertOrderedList' : 'insertUnorderedList', false, null);
      emitChange(visualRef.current.innerHTML);
      return;
    }

    const ta = htmlTextareaRef.current;
    const source = String(value || '');
    const start = ta ? (ta.selectionStart ?? source.length) : source.length;
    const end = ta ? (ta.selectionEnd ?? source.length) : source.length;
    const selected = source.slice(start, end).trim();
    const lines = selected ? selected.split(/\r?\n/).map(l => l.trim()).filter(Boolean) : ['Key point 1', 'Key point 2'];
    const tag = ordered ? 'ol' : 'ul';
    const snippet = `\n<${tag}>\n${lines.map(item => `  <li>${item}</li>`).join('\n')}\n</${tag}>\n`;
    insertHtmlAtCursor(snippet, { start, end });
  };

  const openLinkTool = () => {
    const wasOpen = showLinkPopover;
    closeAllMenus();
    if (wasOpen) return;
    const selectedText = saveCurrentSelection();
    setLinkText(selectedText.trim());
    setLinkUrl('https://');
    setShowLinkPopover(true);
  };

  const applyLink = () => {
    const safeUrl = sanitizeHrefInput(linkUrl);
    if (!safeUrl || safeUrl === 'https://') {
      if (showToast) showToast('warning', 'Valid URL Required', 'Please enter a valid link URL (e.g. https://valuelifeessentials.com/...)');
      return;
    }
    const label = (linkText || safeUrl).trim();
    const anchorHtml = `<a href="${escapeAttr(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeAttr(label)}</a>`;

    if (editorMode === 'visual') {
      restoreVisualSelection();
      document.execCommand('insertHTML', false, anchorHtml);
      emitChange(visualRef.current?.innerHTML || '');
    } else {
      insertHtmlAtCursor(anchorHtml, savedHtmlSelRef.current);
    }

    setShowLinkPopover(false);
    setLinkUrl('');
    setLinkText('');
  };

  const removeLink = () => {
    if (editorMode === 'visual') {
      restoreVisualSelection();
      document.execCommand('unlink', false, null);
      emitChange(visualRef.current?.innerHTML || '');
    }
    setShowLinkPopover(false);
  };

  const openImageTool = () => {
    const wasOpen = showImagePopover;
    closeAllMenus();
    if (wasOpen) return;
    saveCurrentSelection();
    setImgUrl('');
    setImgAlt('');
    setShowImagePopover(true);
  };

  const insertImageTag = (urlToInsert, altText = '') => {
    const cleanUrl = sanitizeHrefInput(urlToInsert);
    if (!cleanUrl) {
      if (showToast) showToast('warning', 'Valid Image URL Required', 'Please enter or select a valid image URL.');
      return;
    }
    const imgHtml = `<img src="${escapeAttr(cleanUrl)}" alt="${escapeAttr(altText || 'Product detail image')}" />`;
    if (editorMode === 'visual') {
      restoreVisualSelection();
      document.execCommand('insertHTML', false, imgHtml);
      emitChange(visualRef.current?.innerHTML || '');
    } else {
      insertHtmlAtCursor(`\n${imgHtml}\n`, savedHtmlSelRef.current);
    }
    setShowImagePopover(false);
    setImgUrl('');
    setImgAlt('');
  };

  const handleUploadInlineImage = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    if (!adminFetch) {
      if (showToast) showToast('error', 'Upload Unavailable', 'Admin upload client is not available.');
      return;
    }
    setUploadingImg(true);
    try {
      const urls = await uploadFilesWithFallback(files, adminFetch, { imageOnly: true });
      if (urls.length > 0) {
        insertImageTag(urls[0], imgAlt || 'Product description image');
        if (showToast) showToast('success', 'Image Inserted', 'Image uploaded and inserted into description.');
      }
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const toggleEditorMode = () => {
    closeAllMenus();
    if (editorMode === 'visual') {
      if (visualRef.current) {
        emitChange(visualRef.current.innerHTML);
      }
      setEditorMode('html');
    } else {
      setEditorMode('visual');
    }
  };

  const handleVisualPaste = (e) => {
    const plain = e.clipboardData?.getData('text/plain') || '';
    if (/<\/?(p|div|br|b|strong|i|em|u|ul|ol|li|h[1-6]|a|img|blockquote|table)\b[^>]*>/i.test(plain)) {
      e.preventDefault();
      const safePasted = plain
        .replace(/<(script|style|iframe|object|embed|svg|math|form)\b[\s\S]*?<\/\1>/gi, '')
        .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/\s(href|src)\s*=\s*(['"])\s*(?:javascript:|vbscript:|data:text\/html)[\s\S]*?\2/gi, '');
      document.execCommand('insertHTML', false, safePasted);
      if (visualRef.current) {
        emitChange(visualRef.current.innerHTML);
      }
    }
  };

  const btnClass = (isActive = false) =>
    `px-2 py-1 rounded transition-colors cursor-pointer inline-flex items-center gap-1 ${
      isActive ? 'bg-emerald-600 text-white' : 'hover:bg-slate-800 text-slate-300'
    }`;

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-lg overflow-hidden" data-reticle-target="admin-product-description-editor">
      {/* FUNCTIONAL RICH TEXT & HTML TOOLBAR */}
      <div className="bg-slate-900 border-b border-slate-700 p-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold relative">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); runCommand('bold'); }}
            className={`${btnClass(editorMode === 'visual' && activeFormats.bold)} font-serif text-sm`}
            title="Bold (Ctrl+B)"
          >
            B
          </button>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); runCommand('italic'); }}
            className={`${btnClass(editorMode === 'visual' && activeFormats.italic)} italic text-sm px-2.5`}
            title="Italic (Ctrl+I)"
          >
            I
          </button>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); runCommand('underline'); }}
            className={`${btnClass(editorMode === 'visual' && activeFormats.underline)} underline text-sm`}
            title="Underline (Ctrl+U)"
          >
            U
          </button>

          <span className="text-slate-600 mx-0.5">|</span>

          {/* Paragraph / Heading Dropdown */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                const next = !showParagraphMenu;
                closeAllMenus();
                setShowParagraphMenu(next);
              }}
              className={btnClass(showParagraphMenu)}
              title="Text style & headings"
            >
              <span>Paragraph</span>
              <ChevronDown size={12} />
            </button>
            {showParagraphMenu && (
              <div className="absolute left-0 top-full mt-1 w-44 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-30 py-1 divide-y divide-slate-800">
                {[
                  { tag: 'p', label: 'Normal Paragraph', cls: 'text-xs font-normal text-slate-200' },
                  { tag: 'h2', label: 'Heading 2 (Large)', cls: 'text-sm font-extrabold text-white' },
                  { tag: 'h3', label: 'Heading 3 (Medium)', cls: 'text-xs font-extrabold text-emerald-300' },
                  { tag: 'h4', label: 'Heading 4 (Small)', cls: 'text-xs font-bold text-slate-300' },
                  { tag: 'blockquote', label: 'Quote / Callout', cls: 'text-xs italic text-emerald-400' }
                ].map(opt => (
                  <button
                    key={opt.tag}
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); applyBlockTag(opt.tag); }}
                    className={`w-full text-left px-3 py-2 hover:bg-slate-800 cursor-pointer ${opt.cls}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Bullet & Numbered List Dropdown */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                const next = !showListMenu;
                closeAllMenus();
                setShowListMenu(next);
              }}
              className={btnClass(showListMenu)}
              title="Bullet or numbered list"
            >
              <List size={13} />
              <span>List</span>
              <ChevronDown size={12} />
            </button>
            {showListMenu && (
              <div className="absolute left-0 top-full mt-1 w-44 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-30 py-1">
                <button
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); applyListTag(false); }}
                  className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <List size={13} className="text-emerald-400" />
                  <span>Bullet List (•)</span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); applyListTag(true); }}
                  className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <ListOrdered size={13} className="text-emerald-400" />
                  <span>Numbered List (1.)</span>
                </button>
              </div>
            )}
          </div>

          {/* Link Tool */}
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); openLinkTool(); }}
            className={btnClass(showLinkPopover)}
            title="Insert or remove hyperlink"
          >
            <Link2 size={13} />
            <span>Link</span>
          </button>

          {/* Image Tool */}
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); openImageTool(); }}
            className={btnClass(showImagePopover)}
            title="Insert image into description"
          >
            <ImageIcon size={13} />
            <span>Image</span>
          </button>

          {/* Clear Formatting */}
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); runCommand('removeFormat'); }}
            className={btnClass(false)}
            title="Clear inline text formatting"
          >
            <Eraser size={13} />
          </button>
        </div>

        {/* VISUAL / RAW HTML SOURCE SWITCH */}
        <button
          type="button"
          onClick={toggleEditorMode}
          className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold border flex items-center gap-1 cursor-pointer transition-colors ${
            editorMode === 'html'
              ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
              : 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border-slate-700'
          }`}
          title={editorMode === 'html' ? 'Switch back to formatted visual editor' : 'Edit raw HTML code directly'}
          data-reticle-target="admin-description-html-toggle-btn"
        >
          {editorMode === 'html' ? <Eye size={12} /> : <Code2 size={12} />}
          <span>{editorMode === 'html' ? 'Visual View' : '</> HTML'}</span>
        </button>
      </div>

      {/* INLINE LINK POPOVER */}
      {showLinkPopover && (
        <div className="bg-slate-900/95 border-b border-slate-700 p-3 space-y-2 text-xs">
          <div className="flex justify-between items-center">
            <span className="font-bold text-emerald-400">Insert Hyperlink</span>
            <button type="button" onClick={() => setShowLinkPopover(false)} className="text-slate-400 hover:text-white cursor-pointer">
              <X size={14} />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="URL (e.g. https://valuelifeessentials.com/...)"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyLink(); } }}
              className="p-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs"
            />
            <input
              type="text"
              placeholder="Display text (optional)"
              value={linkText}
              onChange={(e) => setLinkText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyLink(); } }}
              className="p-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={applyLink} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer">
              Apply Link
            </button>
            {editorMode === 'visual' && (
              <button type="button" onClick={removeLink} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-rose-300 border border-slate-700 rounded-lg font-bold cursor-pointer">
                Remove Link
              </button>
            )}
          </div>
        </div>
      )}

      {/* INLINE IMAGE POPOVER */}
      {showImagePopover && (
        <div className="bg-slate-900/95 border-b border-slate-700 p-3 space-y-2.5 text-xs">
          <div className="flex justify-between items-center">
            <span className="font-bold text-emerald-400">Insert Image in Description</span>
            <button type="button" onClick={() => setShowImagePopover(false)} className="text-slate-400 hover:text-white cursor-pointer">
              <X size={14} />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Paste image URL (https://...)"
              value={imgUrl}
              onChange={(e) => setImgUrl(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); insertImageTag(imgUrl, imgAlt); } }}
              className="p-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs"
            />
            <input
              type="text"
              placeholder="Image alt description (optional)"
              value={imgAlt}
              onChange={(e) => setImgAlt(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); insertImageTag(imgUrl, imgAlt); } }}
              className="p-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => insertImageTag(imgUrl, imgAlt)}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
            >
              Insert Image URL
            </button>
            <label className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 rounded-lg font-bold cursor-pointer inline-flex items-center gap-1.5">
              <UploadCloud size={13} />
              <span>{uploadingImg ? 'Uploading...' : 'Upload Image'}</span>
              <input type="file" accept="image/*" onChange={handleUploadInlineImage} disabled={uploadingImg} className="hidden" />
            </label>
          </div>
          {Array.isArray(productImages) && productImages.length > 0 && (
            <div className="pt-1 border-t border-slate-800">
              <span className="text-[10px] text-slate-400 block mb-1.5">Or click a product image to insert:</span>
              <div className="flex flex-wrap gap-2">
                {productImages.map((raw, idx) => {
                  const u = typeof raw === 'object' ? raw?.image_url : raw;
                  if (!u) return null;
                  return (
                    <button
                      key={`${u}-${idx}`}
                      type="button"
                      onClick={() => insertImageTag(u, imgAlt || 'Product image')}
                      className="w-11 h-11 rounded-lg overflow-hidden border border-slate-700 hover:border-emerald-400 cursor-pointer bg-slate-950"
                      title="Click to insert this image"
                    >
                      <img src={resolveImgUrl(u)} alt="" className="w-full h-full object-cover" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* EDITOR CANVAS: VISUAL WYSIWYG OR RAW HTML */}
      {editorMode === 'html' ? (
        <textarea
          ref={htmlTextareaRef}
          rows={7}
          placeholder="<p>Write product HTML description, &lt;ul&gt;&lt;li&gt;Key benefits&lt;/li&gt;&lt;/ul&gt;...</p>"
          value={value || ''}
          onChange={(e) => emitChange(e.target.value)}
          className="w-full p-3 bg-slate-950/60 border-0 text-emerald-300 font-mono text-xs leading-relaxed focus:outline-none min-h-[180px] custom-scrollbar"
          data-reticle-target="admin-product-description-html-input"
        />
      ) : (
        <div
          ref={visualRef}
          contentEditable
          suppressContentEditableWarning
          data-placeholder="Write detailed product description, benefits, usage instructions... (Use toolbar above or click </> HTML to paste raw HTML)"
          onInput={(e) => {
            emitChange(e.currentTarget.innerHTML);
            refreshActiveFormats();
          }}
          onPaste={handleVisualPaste}
          onKeyUp={refreshActiveFormats}
          onMouseUp={refreshActiveFormats}
          onFocus={refreshActiveFormats}
          className="admin-rich-editor w-full p-3 bg-slate-800 text-white text-xs min-h-[180px] max-h-[380px] overflow-y-auto focus:outline-none custom-scrollbar"
          data-reticle-target="admin-product-description-visual-input"
        />
      )}
    </div>
  );
}
