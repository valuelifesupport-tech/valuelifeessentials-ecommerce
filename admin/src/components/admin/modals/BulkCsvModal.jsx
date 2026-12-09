import React, { useState, useRef } from 'react';
import {
  X,
  Download,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  RefreshCw,
  ArrowRight
} from 'lucide-react';
import {
  parseCsvText,
  groupCsvRowsToProductPayloads,
  buildErrorLogCsv,
  triggerBlobDownload
} from '../../../utils/csvParser';

export default function BulkCsvModal({
  showBulkCsvModal,
  setShowBulkCsvModal,
  adminFetch,
  fetchAdminData,
  showToast,
  productStatusFilter = 'ALL',
  productCategoryFilter = 'ALL',
  productSearchQuery = ''
}) {
  const fileInputRef = useRef(null);

  const [exportingType, setExportingType] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [parsedCsv, setParsedCsv] = useState(null);
  const [options, setOptions] = useState({
    replaceMissingVariants: false,
    clearBlankImages: false,
    clearBlankCollections: false
  });

  const [phase, setPhase] = useState('idle'); // idle | validating | validated | importing | done
  const [progress, setProgress] = useState({ done: 0, total: 0, batch: 0, totalBatches: 0 });
  const [report, setReport] = useState(null);
  const [requestError, setRequestError] = useState('');

  if (!showBulkCsvModal) return null;

  const hasActiveFilters =
    (productStatusFilter && productStatusFilter !== 'ALL') ||
    (productCategoryFilter && productCategoryFilter !== 'ALL') ||
    Boolean(productSearchQuery && productSearchQuery.trim());

  const isBusy = phase === 'validating' || phase === 'importing';

  const resetUploadState = () => {
    setParsedCsv(null);
    setPhase('idle');
    setReport(null);
    setRequestError('');
    setProgress({ done: 0, total: 0, batch: 0, totalBatches: 0 });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    if (isBusy) return;
    setShowBulkCsvModal(false);
  };

  const handleDownloadCsv = async (mode) => {
    setExportingType(mode);
    setRequestError('');
    try {
      let endpoint = '/api/products/export-csv';
      let fallbackName = `valuelife-products-full-${new Date().toISOString().slice(0, 10)}.csv`;

      if (mode === 'template') {
        endpoint = '/api/products/export-template-csv';
        fallbackName = 'valuelife-products-import-template.csv';
      } else if (mode === 'filtered') {
        const qs = new URLSearchParams();
        if (productStatusFilter && productStatusFilter !== 'ALL') qs.set('status', productStatusFilter);
        if (productCategoryFilter && productCategoryFilter !== 'ALL') qs.set('category_id', productCategoryFilter);
        if (productSearchQuery && productSearchQuery.trim()) qs.set('search', productSearchQuery.trim());
        endpoint = `/api/products/export-csv?${qs.toString()}`;
        fallbackName = `valuelife-products-filtered-${new Date().toISOString().slice(0, 10)}.csv`;
      }

      const res = await adminFetch(endpoint);
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Export failed (HTTP ${res.status})`);
      }

      const disposition = res.headers.get('content-disposition') || '';
      const matchedName = disposition.match(/filename="?([^"]+)"?/i)?.[1] || fallbackName;
      const blob = await res.blob();
      triggerBlobDownload(blob, matchedName, 'text/csv; charset=utf-8');
      if (showToast) {
        showToast(
          'success',
          mode === 'template' ? 'Template Ready' : 'CSV Exported',
          mode === 'template' ? 'Sample CSV template downloaded.' : 'Full CSV exported successfully!'
        );
      }
    } catch (err) {
      setRequestError(err.message || 'CSV download failed');
      if (showToast) showToast('error', 'Export Failed', err.message || 'CSV download failed');
    } finally {
      setExportingType(null);
    }
  };

  const ingestFile = async (file) => {
    if (!file) return;
    setRequestError('');
    setReport(null);
    setPhase('idle');

    try {
      const text = await file.text();
      const { headers, rows } = parseCsvText(text);
      if (!headers.length || !rows.length) {
        setRequestError('The uploaded CSV has no valid header row or data rows.');
        return;
      }

      const groups = groupCsvRowsToProductPayloads(headers, rows);
      const totalVariants = groups.reduce((acc, g) => acc + (g.variants?.length || 0), 0);

      setParsedCsv({
        fileName: file.name,
        fileSizeKb: Math.max(1, Math.round(file.size / 1024)),
        headerCount: headers.length,
        rowCount: rows.length,
        groups,
        totalVariants
      });
    } catch (err) {
      setRequestError(`Failed to read CSV file: ${err.message}`);
    }
  };

  const runBatchedEndpoint = async (endpoint, { chunkSize, targetPhase, donePhase, dryRunFlag }) => {
    if (!parsedCsv?.groups?.length) return;
    setRequestError('');
    setPhase(targetPhase);

    const groups = parsedCsv.groups;
    const totalBatches = Math.ceil(groups.length / chunkSize);
    setProgress({ done: 0, total: groups.length, batch: 0, totalBatches });

    const aggregated = {
      dryRun: dryRunFlag,
      totalGroups: 0,
      productsToCreate: 0,
      productsToUpdate: 0,
      variantsToCreate: 0,
      variantsToUpdate: 0,
      variantsDeleted: 0,
      imagesSynced: 0,
      collectionsSynced: 0,
      skippedCount: 0,
      errorCount: 0,
      warningCount: 0,
      errors: [],
      warnings: [],
      previews: []
    };

    try {
      for (let b = 0; b < totalBatches; b++) {
        const chunk = groups.slice(b * chunkSize, (b + 1) * chunkSize);
        const res = await adminFetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            groups: chunk,
            dryRun: dryRunFlag,
            replaceMissingVariants: options.replaceMissingVariants,
            clearBlankImages: options.clearBlankImages,
            clearBlankCollections: options.clearBlankCollections
          })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Batch ${b + 1}/${totalBatches} failed (HTTP ${res.status})`);
        }

        aggregated.totalGroups += data.totalGroups || 0;
        aggregated.productsToCreate += data.productsToCreate || 0;
        aggregated.productsToUpdate += data.productsToUpdate || 0;
        aggregated.variantsToCreate += data.variantsToCreate || 0;
        aggregated.variantsToUpdate += data.variantsToUpdate || 0;
        aggregated.variantsDeleted += data.variantsDeleted || 0;
        aggregated.imagesSynced += data.imagesSynced || 0;
        aggregated.collectionsSynced += data.collectionsSynced || 0;
        aggregated.skippedCount += data.skippedCount || 0;
        aggregated.errorCount += data.errorCount || 0;
        aggregated.warningCount += data.warningCount || 0;
        if (Array.isArray(data.errors)) aggregated.errors.push(...data.errors);
        if (Array.isArray(data.warnings)) aggregated.warnings.push(...data.warnings);
        if (Array.isArray(data.previews) && aggregated.previews.length < 60) {
          aggregated.previews.push(...data.previews.slice(0, 60 - aggregated.previews.length));
        }

        setProgress({
          done: Math.min(groups.length, (b + 1) * chunkSize),
          total: groups.length,
          batch: b + 1,
          totalBatches
        });
      }

      setReport(aggregated);
      setPhase(donePhase);

      if (!dryRunFlag) {
        if (fetchAdminData) await fetchAdminData();
        if (showToast) {
          showToast(
            aggregated.errorCount > 0 ? 'warning' : 'success',
            'Bulk Import Complete',
            `${aggregated.productsToCreate} created, ${aggregated.productsToUpdate} updated` +
              (aggregated.errorCount > 0 ? ` (${aggregated.errorCount} errors).` : '.')
          );
        }
      }
    } catch (err) {
      setRequestError(err.message || 'Bulk CSV operation failed.');
      setPhase('idle');
    }
  };

  const handleDryRun = () =>
    runBatchedEndpoint('/api/products/bulk-validate', {
      chunkSize: 60,
      targetPhase: 'validating',
      donePhase: 'validated',
      dryRunFlag: true
    });

  const handleCommitImport = () =>
    runBatchedEndpoint('/api/products/bulk-import', {
      chunkSize: 25,
      targetPhase: 'importing',
      donePhase: 'done',
      dryRunFlag: false
    });

  const handleDownloadErrors = () => {
    if (!report?.errors?.length) return;
    const csv = buildErrorLogCsv(report.errors);
    triggerBlobDownload(csv, `valuelife-bulk-csv-errors-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const progressPct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={handleClose}
      data-reticle-target="admin-bulk-csv-modal"
    >
      <div
        className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/95">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">Bulk CSV Export &amp; A-to-Z Update</h2>
              <p className="text-xs text-slate-400">
                Full catalog export &amp; transactional import preserving descriptions, HTML, variants, gallery order, collections, SEO &amp; specs.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isBusy}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            data-reticle-target="admin-bulk-csv-close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {requestError && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-300 text-xs flex items-start gap-2.5">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{requestError}</span>
            </div>
          )}

          {/* STEP 1: EXPORT & TEMPLATE */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">Step 1 · Export Current Store Data</span>
                <p className="text-xs text-slate-400 mt-0.5">
                  Download every product and variant row, edit prices, stocks, images (`|` separated in exact order), or HTML descriptions, then re-upload below.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadCsv('full')}
                  disabled={Boolean(exportingType) || isBusy}
                  className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  data-reticle-target="admin-csv-export-full-btn"
                >
                  {exportingType === 'full' ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                  Export Full Catalog CSV
                </button>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv('filtered')}
                    disabled={Boolean(exportingType) || isBusy}
                    className="bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-50 text-slate-200 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    data-reticle-target="admin-csv-export-filtered-btn"
                  >
                    {exportingType === 'filtered' ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                    Export Filtered View
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleDownloadCsv('template')}
                  disabled={Boolean(exportingType) || isBusy}
                  className="bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-50 text-slate-200 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  data-reticle-target="admin-csv-template-btn"
                >
                  {exportingType === 'template' ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
                  Sample Template
                </button>
              </div>
            </div>

            <div className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
              <strong>Excel / LibreOffice Tip:</strong> Keep SKU/Barcode columns formatted as <em>Text</em> so numbers do not turn into <code className="text-amber-200">2.005E+12</code>. Keep <code>product_id</code> intact when updating titles/SKUs, separate gallery URLs with <code>|</code> (first URL = Primary card #1), and list each option on a <code>VARIANT</code> row beneath its <code>PRODUCT</code> row.
            </div>
          </div>

          {/* STEP 2: UPLOAD & OPTIONS */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">Step 2 · Upload Edited or New CSV</span>
              {parsedCsv && (
                <button
                  type="button"
                  onClick={resetUploadState}
                  disabled={isBusy}
                  className="text-xs text-slate-400 hover:text-white flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <RefreshCw size={12} /> Choose Another File
                </button>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isBusy) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (isBusy) return;
                const file = e.dataTransfer.files?.[0];
                if (file) ingestFile(file);
              }}
              onClick={() => !isBusy && fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center transition cursor-pointer ${
                isDragging
                  ? 'border-emerald-400 bg-emerald-500/10'
                  : 'border-slate-700 hover:border-slate-500 bg-slate-900/50'
              }`}
              data-reticle-target="admin-csv-dropzone"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) ingestFile(file);
                }}
                data-reticle-target="admin-csv-file-input"
              />
              {!parsedCsv ? (
                <div className="space-y-2">
                  <Upload className="mx-auto text-slate-400" size={26} />
                  <div className="text-sm font-bold text-white">Drop your CSV file here or click to browse</div>
                  <div className="text-xs text-slate-400">Supports partial update CSVs (e.g. only SKU + Price/Stock) or full 53-column A-to-Z exports</div>
                </div>
              ) : (
                <div className="space-y-2">
                  <CheckCircle2 className="mx-auto text-emerald-400" size={24} />
                  <div className="text-sm font-extrabold text-white">
                    {parsedCsv.fileName} <span className="text-slate-400 font-normal">({parsedCsv.fileSizeKb} KB)</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 font-bold">{parsedCsv.rowCount} CSV Rows</span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 font-bold">{parsedCsv.groups.length} Products</span>
                    <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-300 font-bold">{parsedCsv.totalVariants} Variant Rows</span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300">{parsedCsv.headerCount} Columns</span>
                  </div>
                </div>
              )}
            </div>

            {/* Safe Import Options */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              <label className="flex items-start gap-2 bg-slate-900 border border-slate-800 rounded-xl p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.replaceMissingVariants}
                  disabled={isBusy}
                  onChange={(e) => setOptions(prev => ({ ...prev, replaceMissingVariants: e.target.checked }))}
                  className="mt-0.5 accent-emerald-500"
                />
                <span>
                  <strong className="block text-slate-200">Mirror Variants</strong>
                  <span className="text-[11px] text-slate-400">Delete variants absent from CSV</span>
                </span>
              </label>

              <label className="flex items-start gap-2 bg-slate-900 border border-slate-800 rounded-xl p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.clearBlankImages}
                  disabled={isBusy}
                  onChange={(e) => setOptions(prev => ({ ...prev, clearBlankImages: e.target.checked }))}
                  className="mt-0.5 accent-emerald-500"
                />
                <span>
                  <strong className="block text-slate-200">Allow Clear Images</strong>
                  <span className="text-[11px] text-slate-400">Clear photos if image columns blank</span>
                </span>
              </label>

              <label className="flex items-start gap-2 bg-slate-900 border border-slate-800 rounded-xl p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.clearBlankCollections}
                  disabled={isBusy}
                  onChange={(e) => setOptions(prev => ({ ...prev, clearBlankCollections: e.target.checked }))}
                  className="mt-0.5 accent-emerald-500"
                />
                <span>
                  <strong className="block text-slate-200">Allow Clear Collections</strong>
                  <span className="text-[11px] text-slate-400">Clear collections when cell blank</span>
                </span>
              </label>
            </div>
          </div>

          {/* PROGRESS BAR */}
          {isBusy && (
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-400 flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" />
                  {phase === 'validating' ? 'Validating CSV & computing field diffs...' : 'Running atomic MySQL import batches...'}
                </span>
                <span className="text-slate-300 font-mono">
                  Batch {progress.batch}/{progress.totalBatches} · {progress.done}/{progress.total} products ({progressPct}%)
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* STEP 3: DRY-RUN REPORT OR FINAL SUMMARY */}
          {report && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3">
                  <div className="text-[11px] text-emerald-300 font-bold">
                    {report.dryRun ? 'To Create' : 'Created'}
                  </div>
                  <div className="text-xl font-extrabold text-white">{report.productsToCreate}</div>
                </div>
                <div className="bg-sky-500/10 border border-sky-500/30 rounded-xl p-3">
                  <div className="text-[11px] text-sky-300 font-bold">
                    {report.dryRun ? 'To Update' : 'Updated'}
                  </div>
                  <div className="text-xl font-extrabold text-white">{report.productsToUpdate}</div>
                </div>
                <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3">
                  <div className="text-[11px] text-slate-300 font-bold">Variants (+ / ~ / -)</div>
                  <div className="text-sm font-extrabold text-white mt-1">
                    +{report.variantsToCreate} / ~{report.variantsToUpdate} / -{report.variantsDeleted}
                  </div>
                </div>
                <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3">
                  <div className="text-[11px] text-slate-300 font-bold">Images Synced</div>
                  <div className="text-xl font-extrabold text-white">{report.imagesSynced}</div>
                </div>
                <div
                  className={`border rounded-xl p-3 ${
                    report.errorCount > 0
                      ? 'bg-rose-500/10 border-rose-500/40'
                      : 'bg-slate-800/80 border-slate-700'
                  }`}
                >
                  <div className="text-[11px] text-slate-300 font-bold">Errors / Warnings</div>
                  <div className="text-xl font-extrabold text-white">
                    <span className={report.errorCount > 0 ? 'text-rose-400' : ''}>{report.errorCount}</span>
                    <span className="text-slate-500 text-sm mx-1">/</span>
                    <span className={report.warningCount > 0 ? 'text-amber-300' : 'text-slate-300'}>{report.warningCount}</span>
                  </div>
                </div>
              </div>

              {/* Errors Panel */}
              {report.errors.length > 0 && (
                <div className="bg-rose-950/30 border border-rose-500/40 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                      <AlertCircle size={14} /> {report.errors.length} Row Error(s)
                    </span>
                    <button
                      type="button"
                      onClick={handleDownloadErrors}
                      className="text-[11px] font-bold bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 px-2.5 py-1 rounded-lg cursor-pointer"
                    >
                      Download Errors CSV
                    </button>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 text-xs text-rose-200">
                    {report.errors.slice(0, 30).map((e, i) => (
                      <div key={i} className="bg-slate-950/60 rounded-lg px-2.5 py-1.5 border border-rose-500/20">
                        <strong>Row {e.rowNumber}</strong>
                        {e.sku ? ` [${e.sku}]` : ''}: {e.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Warnings Panel */}
              {report.warnings.length > 0 && (
                <div className="bg-amber-950/20 border border-amber-500/30 rounded-2xl p-3 space-y-1.5">
                  <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle size={14} /> {report.warnings.length} Warning(s)
                  </div>
                  <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-amber-200">
                    {report.warnings.slice(0, 20).map((w, i) => (
                      <div key={i}>Row {w.rowNumber}: {w.message}</div>
                    ))}
                  </div>
                </div>
              )}

              {/* Diff Preview Table */}
              {report.previews.length > 0 && (
                <div className="border border-slate-800 rounded-2xl overflow-hidden">
                  <div className="bg-slate-800/70 px-4 py-2 text-xs font-bold text-slate-200">
                    {report.dryRun ? 'Dry-Run Change Preview' : 'Completed Changes Summary'} (showing {report.previews.length} items)
                  </div>
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-800 bg-slate-950/50">
                    {report.previews.map((p, idx) => (
                      <div key={idx} className="px-4 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-extrabold mr-2 ${
                              String(p.action || '').startsWith('CREATE')
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-sky-500/20 text-sky-300'
                            }`}
                          >
                            {p.action}
                          </span>
                          <strong className="text-white">{p.title || '(Untitled)'}</strong>
                          {p.sku && <span className="text-slate-400 font-mono ml-2">[{p.sku}]</span>}
                          {p.variantCount > 0 && (
                            <span className="text-slate-400 ml-2">· {p.variantCount} variant(s)</span>
                          )}
                        </div>
                        {Array.isArray(p.diffs) && p.diffs.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 text-[11px]">
                            {p.diffs.slice(0, 4).map((d, dIdx) => (
                              <span key={dIdx} className="bg-slate-900 border border-slate-800 px-2 py-0.5 rounded text-slate-300">
                                <span className="text-slate-400">{d.field}:</span> {String(d.from)} <ArrowRight size={10} className="inline mx-0.5 text-emerald-400" /> <strong className="text-emerald-300">{String(d.to)}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-900/95 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            {phase === 'done'
              ? 'Catalog updated & synced. Re-validate if uploading a new revision.'
              : 'Recommended: run Dry-Run Validate first to inspect every diff before committing.'}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={isBusy}
              className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              Close
            </button>

            <button
              type="button"
              onClick={handleDryRun}
              disabled={!parsedCsv?.groups?.length || isBusy}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              data-reticle-target="admin-csv-validate-btn"
            >
              {phase === 'validating' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              Dry-Run Validate
            </button>

            <button
              type="button"
              onClick={handleCommitImport}
              disabled={!parsedCsv?.groups?.length || isBusy}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              data-reticle-target="admin-csv-import-btn"
            >
              {phase === 'importing' ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
              Run Bulk Import
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
