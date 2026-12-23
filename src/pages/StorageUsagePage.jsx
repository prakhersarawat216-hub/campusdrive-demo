import { useEffect, useState } from 'react';
import { HardDrive, Layers, ShieldAlert, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { QuotaBar } from '../components/QuotaBar.jsx';
import { LoadingSkeleton } from '../components/LoadingSkeleton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchStorageUsage, fetchTenantFiles } from '../services/api.js';
import { formatBytes } from '../utils/formatters.js';
import { calculateQuotaMetrics } from '../utils/validation.js';

export function StorageUsagePage() {
  const { activeTenant, activeTenantId } = useAuth();
  const [usage, setUsage] = useState(null);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeTenantId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([fetchStorageUsage(activeTenantId), fetchTenantFiles(activeTenantId)])
      .then(([u, f]) => {
        setUsage(u);
        setFiles(f);
      })
      .finally(() => setLoading(false));
  }, [activeTenantId]);

  if (loading) return <LoadingSkeleton rows={4} />;

  const quotaBytes = Number(activeTenant?.storage_quota_bytes || 0);
  const usedBytes = Number(usage?.used_bytes || 0);
  const maxFileBytes = Number(activeTenant?.max_file_size_bytes || 0);
  const metrics = calculateQuotaMetrics(usedBytes, quotaBytes);

  // Breakdown by category
  const categoryMap = new Map();
  files.forEach((f) => {
    categoryMap.set(f.category, (categoryMap.get(f.category) || 0) + Number(f.total_size_bytes || 0));
  });
  const breakdown = Array.from(categoryMap.entries()).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Storage Usage & Quota</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Authoritative server-side quota accounting for {activeTenant?.name || 'your workspace'}.
          </p>
        </div>
        <Link to="/upload" className="btn-primary">
          <Upload className="w-4 h-4" />
          Upload File
        </Link>
      </div>

      {activeTenant && !activeTenant.is_variant_verified && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
          <ShieldAlert className="w-5 h-5 shrink-0 text-amber-500" />
          <div>
            <p className="font-semibold">Personal Variant Notice (Roll ending 38)</p>
            <p className="mt-0.5">
              These quota limits are currently placeholder values stored in PostgreSQL. Update <code className="font-mono">tenants.storage_quota_bytes</code> and <code className="font-mono">tenants.max_file_size_bytes</code> once you confirm the exact formula from your official 25VA302 PDF.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-5">
          <p className="text-xs text-slate-500">Allocated Quota</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{formatBytes(quotaBytes)}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs text-slate-500">Used Storage</p>
          <p className="mt-1 text-2xl font-bold text-brand-500">{formatBytes(usedBytes)}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs text-slate-500">Remaining</p>
          <p className="mt-1 text-2xl font-bold text-emerald-500">{formatBytes(metrics.remainingBytes)}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs text-slate-500">Max Single File Size</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{formatBytes(maxFileBytes)}</p>
        </div>
      </div>

      <div className="card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <HardDrive className="w-5 h-5 text-brand-500" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Quota Consumption</h2>
        </div>
        <QuotaBar usedBytes={usedBytes} quotaBytes={quotaBytes} />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Every upload & version executes inside a PostgreSQL transaction locking this tenant&apos;s <code className="font-mono">storage_usage</code> row via <code className="font-mono">SELECT ... FOR UPDATE</code>. Two simultaneous uploads can never race past the allocated quota.
        </p>
      </div>

      <div className="card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-sky-500" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Breakdown by Category (incl. versions)</h2>
        </div>
        {breakdown.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">No files stored yet.</p>
        ) : (
          <div className="space-y-3">
            {breakdown.map(([cat, bytes]) => {
              const pct = quotaBytes > 0 ? Math.min(100, ((bytes / quotaBytes) * 100).toFixed(1)) : 0;
              return (
                <div key={cat}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{cat}</span>
                    <span className="text-slate-500">
                      {formatBytes(bytes)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-navy-800 overflow-hidden">
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(Number(pct) > 0 ? 2 : 0, Number(pct))}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
