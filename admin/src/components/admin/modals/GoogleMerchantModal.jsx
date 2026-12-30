import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  ShieldCheck,
  Send,
  Settings,
  ExternalLink,
  Upload,
  Eye
} from 'lucide-react';

export default function GoogleMerchantModal({
  showGoogleMerchantModal,
  setShowGoogleMerchantModal,
  adminFetch,
  showToast
}) {
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [statusData, setStatusData] = useState(null);
  const [registering, setRegistering] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [showConfigPanel, setShowConfigPanel] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  // Sync progress & report
  const [syncPhase, setSyncPhase] = useState('idle'); // idle | dry_running | syncing | done
  const [syncProgress, setSyncProgress] = useState({
    doneProducts: 0,
    totalProducts: 0,
    syncedItems: 0,
    failedItems: 0,
    skippedCount: 0
  });
  const [syncReport, setSyncReport] = useState(null);
  const [syncError, setSyncError] = useState('');

  // Settings form state (never receives privateKey back from server)
  const [form, setForm] = useState({
    accountId: '',
    dataSourceId: '',
    developerEmail: '',
    storefrontUrl: 'https://valuelifeessentials.com',
    assetBaseUrl: 'https://backend.valuelifeessentials.com',
    autoSyncEnabled: true,
    serviceAccountJson: ''
  });

  const applyStatusToForm = (data) => {
    if (!data) return;
    setForm((prev) => ({
      ...prev,
      accountId: data.accountId || prev.accountId || '',
      dataSourceId: data.dataSourceId || prev.dataSourceId || '',
      developerEmail: data.developerEmail || prev.developerEmail || '',
      storefrontUrl: data.storefrontUrl || prev.storefrontUrl || 'https://valuelifeessentials.com',
      assetBaseUrl: data.assetBaseUrl || prev.assetBaseUrl || 'https://backend.valuelifeessentials.com',
      autoSyncEnabled: data.autoSyncEnabled !== undefined ? Boolean(data.autoSyncEnabled) : true
    }));
  };

  const fetchStatus = useCallback(async (probe = true) => {
    if (!adminFetch) return;
    setLoadingStatus(true);
    setSyncError('');
    try {
      const res = await adminFetch(`/api/admin/merchant/status${probe ? '?probe=1' : ''}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to load GMC status (HTTP ${res.status})`);
      }
      setStatusData(data);
      applyStatusToForm(data);
      if (!data.configured) setShowConfigPanel(true);
    } catch (err) {
      setSyncError(err.message || 'Could not reach Merchant Center status endpoint.');
    } finally {
      setLoadingStatus(false);
    }
  }, [adminFetch]);

  useEffect(() => {
    if (showGoogleMerchantModal) {
      fetchStatus(true);
    }
  }, [showGoogleMerchantModal, fetchStatus]);

  if (!showGoogleMerchantModal) return null;

  const handleCopy = async (key, text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2000);
      if (showToast) showToast('success', 'Copied', 'Copied to clipboard.');
    } catch {
      if (showToast) showToast('warning', 'Copy Failed', 'Please select and copy manually.');
    }
  };

  const handleRegisterAndTest = async () => {
    if (!adminFetch) return;
    setRegistering(true);
    setSyncError('');
    try {
      const res = await adminFetch('/api/admin/merchant/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ developerEmail: form.developerEmail })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        if (data.probe) setStatusData(data.probe);
        const msg = data.error || 'GCP registration / permission check failed.';
        setSyncError(msg);
        if (showToast) showToast('warning', 'Merchant Access Needed', msg);
        await fetchStatus(true);
        return;
      }
      if (showToast) showToast('success', 'Merchant Connected', 'GCP project registered with Google Merchant Center!');
      await fetchStatus(true);
    } catch (err) {
      setSyncError(err.message || 'Registration failed.');
    } finally {
      setRegistering(false);
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!adminFetch) return;
    setSavingConfig(true);
    setSyncError('');
    try {
      const payload = {
        accountId: form.accountId.trim(),
        dataSourceId: form.dataSourceId.trim(),
        developerEmail: form.developerEmail.trim(),
        storefrontUrl: form.storefrontUrl.trim(),
        assetBaseUrl: form.assetBaseUrl.trim(),
        autoSyncEnabled: form.autoSyncEnabled
      };
      if (form.serviceAccountJson.trim()) {
        payload.serviceAccountJson = form.serviceAccountJson.trim();
      }

      const res = await adminFetch('/api/admin/merchant/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save configuration');
      }
      setForm((prev) => ({ ...prev, serviceAccountJson: '' }));
      if (showToast) showToast('success', 'Saved', 'Google Merchant Center configuration updated.');
      await fetchStatus(true);
    } catch (err) {
      setSyncError(err.message || 'Failed to save configuration.');
      if (showToast) showToast('error', 'Save Failed', err.message || 'Could not save config');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleJsonFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({ ...prev, serviceAccountJson: String(reader.result || '') }));
    };
    reader.readAsText(file);
  };

  const runChunkedSync = async (dryRun = false) => {
    if (!adminFetch) return;
    setSyncPhase(dryRun ? 'dry_running' : 'syncing');
    setSyncError('');
    setSyncReport(null);

    const chunkLimit = dryRun ? 15 : 25;
    let offset = 0;
    let keepGoing = true;

    const aggregated = {
      dryRun,
      totalProducts: 0,
      doneProducts: 0,
      totalPreparedItems: 0,
      syncedItems: 0,
      failedItems: 0,
      skippedCount: 0,
      skippedSample: [],
      errors: [],
      sampleInputs: []
    };

    try {
      while (keepGoing) {
        const res = await adminFetch('/api/admin/merchant/sync-all', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ offset, limit: chunkLimit, dryRun })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Sync failed (HTTP ${res.status})`);
        }

        aggregated.totalProducts = data.totalProducts || aggregated.totalProducts;
        aggregated.doneProducts = Math.min(aggregated.totalProducts || data.nextOffset, data.nextOffset || offset + (data.processedProducts || 0));
        aggregated.totalPreparedItems += data.totalPreparedItems || 0;
        aggregated.syncedItems += data.syncedItems || 0;
        aggregated.failedItems += data.failedItems || 0;
        aggregated.skippedCount += data.skippedCount || 0;

        if (Array.isArray(data.skippedSample) && aggregated.skippedSample.length < 15) {
          aggregated.skippedSample.push(...data.skippedSample.slice(0, 15 - aggregated.skippedSample.length));
        }
        if (Array.isArray(data.errors) && aggregated.errors.length < 30) {
          aggregated.errors.push(...data.errors.slice(0, 30 - aggregated.errors.length));
        }
        if (Array.isArray(data.sampleInputs) && aggregated.sampleInputs.length < 5) {
          aggregated.sampleInputs.push(...data.sampleInputs.slice(0, 5 - aggregated.sampleInputs.length));
        }

        setSyncProgress({
          doneProducts: aggregated.doneProducts,
          totalProducts: aggregated.totalProducts,
          syncedItems: aggregated.syncedItems,
          failedItems: aggregated.failedItems,
          skippedCount: aggregated.skippedCount
        });

        if (dryRun || data.done || !data.processedProducts) {
          keepGoing = false;
        } else {
          offset = data.nextOffset;
        }
      }

      setSyncReport(aggregated);
      setSyncPhase('done');

      if (!dryRun) {
        if (showToast) {
          showToast(
            aggregated.failedItems > 0 ? 'warning' : 'success',
            'Merchant Sync Complete',
            `Synced ${aggregated.syncedItems} offers (${aggregated.failedItems} failed, ${aggregated.skippedCount} skipped).`
          );
        }
        await fetchStatus(false);
      }
    } catch (err) {
      setSyncError(err.message || 'Merchant sync failed.');
      setSyncPhase('idle');
      if (showToast) showToast('error', 'Sync Failed', err.message || 'Merchant sync failed');
    }
  };

  const feedXmlUrl = `${statusData?.assetBaseUrl || form.assetBaseUrl || 'https://backend.valuelifeessentials.com'}/api/products/google-feed.xml`;
  const progressPct = syncProgress.totalProducts > 0
    ? Math.min(100, Math.round((syncProgress.doneProducts / syncProgress.totalProducts) * 100))
    : 0;
  const isBusy = syncPhase === 'dry_running' || syncPhase === 'syncing' || registering;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      data-reticle-target="google-merchant-modal"
    >
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-950 border-b border-slate-800">
          <div>
            <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
              <ShieldCheck size={20} className="text-emerald-400" />
              Google Merchant Center Direct Sync
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Merchant ID: <span className="text-slate-200 font-mono">{statusData?.accountId || form.accountId || 'Not set'}</span>
              {' · '}
              Data Source ID: <span className="text-slate-200 font-mono">{statusData?.dataSourceId || form.dataSourceId || 'Not set'}</span>
              {' · '}
              API: <span className="text-emerald-400 font-mono">Merchant API v1</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchStatus(true)}
              disabled={loadingStatus}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              data-reticle-target="gmc-refresh-status-btn"
            >
              <RefreshCw size={13} className={loadingStatus ? 'animate-spin' : ''} />
              Refresh Status
            </button>
            <button
              type="button"
              onClick={() => setShowGoogleMerchantModal(false)}
              className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              aria-label="Close Google Merchant modal"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Status Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Service Account', ok: Boolean(statusData?.configured && statusData?.hasPrivateKey) },
              { label: 'OAuth2 Token', ok: Boolean(statusData?.authOk) },
              { label: 'Merchant Account', ok: Boolean(statusData?.accountOk) },
              { label: 'Data Source Ready', ok: Boolean(statusData?.dataSourceOk) }
            ].map((item) => (
              <div
                key={item.label}
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
                  loadingStatus
                    ? 'bg-slate-800/40 border-slate-700 text-slate-300'
                    : item.ok
                      ? 'bg-emerald-950/30 border-emerald-700/50 text-emerald-300'
                      : 'bg-amber-950/30 border-amber-700/50 text-amber-300'
                }`}
              >
                <span>{item.label}</span>
                {loadingStatus ? (
                  <Loader2 size={15} className="animate-spin text-slate-400" />
                ) : item.ok ? (
                  <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle size={16} className="text-amber-400 shrink-0" />
                )}
              </div>
            ))}
          </div>

          {/* Action Required Guidance (when permission missing) */}
          {!loadingStatus && statusData && !statusData.ready && (
            <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-700/50 space-y-3" data-reticle-target="gmc-permission-banner">
              <div className="flex items-start gap-2.5">
                <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-amber-200">
                    {statusData.issueCode === 'PERMISSION_DENIED_ACCOUNTS'
                      ? 'Action Required in Google Merchant Center (1-Time Setup)'
                      : 'Merchant Connection Needs Attention'}
                  </p>
                  <p className="text-amber-100/80">{statusData.error}</p>
                </div>
              </div>

              {statusData.clientEmail && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Service Account Email to Add as Admin:</span>
                    <span className="text-xs font-mono text-emerald-300 select-all">{statusData.clientEmail}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('sa_email', statusData.clientEmail)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'sa_email' ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                    Copy Email
                  </button>
                </div>
              )}

              {Array.isArray(statusData.fixSteps) && statusData.fixSteps.length > 0 && (
                <ol className="list-decimal list-inside space-y-1 text-xs text-slate-300 pl-1">
                  {statusData.fixSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              )}
            </div>
          )}

          {/* Connected Summary */}
          {!loadingStatus && statusData?.ready && (
            <div className="p-4 rounded-xl bg-emerald-950/25 border border-emerald-700/40 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 size={15} />
                  Connected to {statusData.accountName || 'Merchant Center'} ({statusData.dataSource?.displayName || statusData.dataSourceId})
                </p>
                <p className="text-[11px] text-slate-300">
                  Auto-sync on Product Create / Update / Stock Change / Delete / CSV Import:{' '}
                  <span className="font-bold text-white">{statusData.autoSyncEnabled ? 'ENABLED' : 'PAUSED'}</span>
                  {statusData.lastSyncAt && (
                    <> · Last full sync: <span className="font-mono text-slate-200">{new Date(statusData.lastSyncAt).toLocaleString()}</span></>
                  )}
                </p>
              </div>
              <a
                href={`https://merchants.google.com/mc/products/sources/api/edit?a=${statusData.accountId}&datasourceId=${statusData.dataSourceId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5"
              >
                Open Merchant Center <ExternalLink size={13} />
              </a>
            </div>
          )}

          {syncError && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-700/50 text-rose-200 text-xs flex items-start gap-2">
              <AlertCircle size={16} className="text-rose-400 shrink-0 mt-0.5" />
              <span>{syncError}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleRegisterAndTest}
              disabled={isBusy || !statusData?.configured}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
              data-reticle-target="gmc-register-btn"
            >
              {registering ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
              Test & Register GCP
            </button>

            <button
              type="button"
              onClick={() => runChunkedSync(true)}
              disabled={isBusy}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
              data-reticle-target="gmc-dry-run-btn"
            >
              {syncPhase === 'dry_running' ? <Loader2 size={15} className="animate-spin" /> : <Eye size={15} />}
              Preview Sample Payloads (Dry-Run)
            </button>

            <button
              type="button"
              onClick={() => runChunkedSync(false)}
              disabled={isBusy || !statusData?.ready}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
              data-reticle-target="gmc-sync-all-btn"
            >
              {syncPhase === 'syncing' ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              Sync All Active Products Now
            </button>

            <button
              type="button"
              onClick={() => setShowConfigPanel((v) => !v)}
              className="ml-auto px-3.5 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              data-reticle-target="gmc-toggle-config-btn"
            >
              <Settings size={14} />
              {showConfigPanel ? 'Hide Credentials' : 'Credentials & Settings'}
            </button>
          </div>

          {/* Live Chunk Progress */}
          {(syncPhase === 'syncing' || syncPhase === 'done') && syncProgress.totalProducts > 0 && (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5" data-reticle-target="gmc-sync-progress">
              <div className="flex justify-between text-xs font-semibold text-slate-300">
                <span>
                  {syncReport?.dryRun ? 'Dry-Run Preview' : 'Merchant API Sync'}: {syncProgress.doneProducts} / {syncProgress.totalProducts} products ({progressPct}%)
                </span>
                <span className="font-mono text-emerald-400">
                  {syncProgress.syncedItems} offers {syncReport?.dryRun ? 'validated' : 'synced'}
                  {syncProgress.failedItems > 0 ? ` · ${syncProgress.failedItems} failed` : ''}
                  {syncProgress.skippedCount > 0 ? ` · ${syncProgress.skippedCount} skipped` : ''}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${syncProgress.failedItems > 0 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Dry-Run Preview / Errors */}
          {syncReport?.sampleInputs?.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Sanitized Merchant API v1 Sample Offers ({syncReport.sampleInputs.length} shown)
              </h4>
              <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2 px-3">Offer ID</th>
                      <th className="py-2 px-3">Title (&le;150)</th>
                      <th className="py-2 px-3">Price (INR)</th>
                      <th className="py-2 px-3">Identifier</th>
                      <th className="py-2 px-3">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-slate-200">
                    {syncReport.sampleInputs.map((item) => {
                      const attr = item.productAttributes || {};
                      const regInr = attr.price?.amountMicros ? (Number(attr.price.amountMicros) / 1e6).toFixed(0) : '-';
                      const saleInr = attr.salePrice?.amountMicros ? (Number(attr.salePrice.amountMicros) / 1e6).toFixed(0) : null;
                      return (
                        <tr key={item.offerId}>
                          <td className="py-2 px-3 font-mono text-emerald-300">{item.offerId}</td>
                          <td className="py-2 px-3 max-w-xs truncate">{attr.title}</td>
                          <td className="py-2 px-3 font-mono">
                            {saleInr ? `₹${saleInr} (MRP ₹${regInr})` : `₹${regInr}`}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-300">
                            {attr.gtins?.length ? `GTIN ${attr.gtins[0]}` : 'identifierExists: false (Custom/ASIN)'}
                          </td>
                          <td className="py-2 px-3">{attr.availability}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {syncReport?.errors?.length > 0 && (
            <div className="p-3.5 rounded-xl bg-rose-950/25 border border-rose-800/50 space-y-2">
              <h4 className="text-xs font-bold text-rose-300">
                Sample Sync Errors ({syncReport.errors.length})
              </h4>
              <div className="max-h-40 overflow-y-auto space-y-1 text-xs font-mono text-rose-200">
                {syncReport.errors.map((err, i) => (
                  <div key={i} className="bg-slate-950/60 px-2.5 py-1.5 rounded">
                    [{err.offerId}] {err.message}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Complimentary Backup RSS Feed Box */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              <span className="text-slate-400 font-semibold block">Complimentary Backup XML Feed (RSS 2.0):</span>
              <a
                href={feedXmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-400 hover:text-sky-300 font-mono break-all"
              >
                {feedXmlUrl}
              </a>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('feed_url', feedXmlUrl)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
            >
              {copiedKey === 'feed_url' ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              Copy Feed URL
            </button>
          </div>

          {/* Credentials Form */}
          {showConfigPanel && (
            <form onSubmit={handleSaveConfig} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Merchant Center & Service Account Settings
                </h4>
                {statusData?.hasPrivateKey && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-700/40">
                    Private key saved securely on server
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Merchant Center Account ID</label>
                  <input
                    type="text"
                    value={form.accountId}
                    onChange={(e) => setForm({ ...form, accountId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                    placeholder="5949492143"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">API Data Source ID</label>
                  <input
                    type="text"
                    value={form.dataSourceId}
                    onChange={(e) => setForm({ ...form, dataSourceId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                    placeholder="10808421605"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Developer Registration Email</label>
                  <input
                    type="email"
                    value={form.developerEmail}
                    onChange={(e) => setForm({ ...form, developerEmail: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                    placeholder="valuelifesupport@gmail.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Storefront Base URL</label>
                  <input
                    type="url"
                    value={form.storefrontUrl}
                    onChange={(e) => setForm({ ...form, storefrontUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Backend / Image Base URL</label>
                  <input
                    type="url"
                    value={form.assetBaseUrl}
                    onChange={(e) => setForm({ ...form, assetBaseUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-400">
                    Replace / Upload Service Account JSON Key (leave blank to keep existing key)
                  </label>
                  <label className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer flex items-center gap-1">
                    <Upload size={12} /> Load .json File
                    <input type="file" accept=".json,application/json" onChange={handleJsonFileUpload} className="hidden" />
                  </label>
                </div>
                <textarea
                  rows={3}
                  value={form.serviceAccountJson}
                  onChange={(e) => setForm({ ...form, serviceAccountJson: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 font-mono"
                  placeholder='{"type":"service_account","project_id":"...","client_email":"...","private_key":"..."}'
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.autoSyncEnabled}
                    onChange={(e) => setForm({ ...form, autoSyncEnabled: e.target.checked })}
                    className="rounded border-slate-600 bg-slate-900 text-emerald-500"
                  />
                  Automatically sync products on Admin Create, Edit, Stock Update, Delete & CSV Import
                </label>

                <button
                  type="submit"
                  disabled={savingConfig}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  data-reticle-target="gmc-save-config-btn"
                >
                  {savingConfig && <Loader2 size={14} className="animate-spin" />}
                  Save Configuration
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
