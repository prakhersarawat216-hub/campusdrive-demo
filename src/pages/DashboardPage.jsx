import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  FileText,
  FolderOpen,
  HardDrive,
  History,
  Link2,
  Upload,
} from 'lucide-react';
import { QuotaBar } from '../components/QuotaBar.jsx';
import { CardSkeleton, LoadingSkeleton } from '../components/LoadingSkeleton.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import {
  assignInitialTenant,
  fetchActivityLogs,
  fetchShareLinks,
  fetchStorageUsage,
  fetchTenantFiles,
  listPublicTenants,
} from '../services/api.js';
import { formatBytes, formatRelativeTime, getFriendlyActionLabel, getShareLinkStatus } from '../utils/formatters.js';
import { useToast } from '../context/ToastContext.jsx';

export function DashboardPage() {
  const { activeTenant, activeTenantId, profile, isConfigured, refreshAccount } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ files: [], usage: null, shares: [], logs: [] });
  const [publicTenants, setPublicTenants] = useState([]);
  const [selectedJoinId, setSelectedJoinId] = useState('');
  const [joining, setJoining] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!isConfigured || !activeTenantId) {
      setLoading(false);
      if (isConfigured && !activeTenantId) {
        listPublicTenants()
          .then((list) => {
            setPublicTenants(list);
            if (list[0]) setSelectedJoinId(list[0].id);
          })
          .catch(() => {});
      }
      return;
    }

    setLoading(true);
    try {
      const [files, usage, shares, logs] = await Promise.all([
        fetchTenantFiles(activeTenantId),
        fetchStorageUsage(activeTenantId),
        fetchShareLinks({ tenantId: activeTenantId }),
        fetchActivityLogs(activeTenantId, 6),
      ]);
      setStats({ files, usage, shares, logs });
    } catch (err) {
      toast.error(err.message || 'Could not load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, isConfigured, toast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleJoinTenant = async () => {
    if (!selectedJoinId) return;
    setJoining(true);
    try {
      await assignInitialTenant(selectedJoinId);
      await refreshAccount();
      toast.success('Workspace assigned! Welcome to CampusDrive.');
    } catch (err) {
      toast.error(err.message || 'Could not assign workspace.');
    } finally {
      setJoining(false);
    }
  };

  if (!activeTenant) {
    return (
      <div className="max-w-lg mx-auto py-8">
        <div className="card p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-brand-500/15 text-brand-500 flex items-center justify-center mx-auto">
            <Building2 className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Select Your Department or Club</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Your account isn&apos;t assigned to a tenant yet. Choose your initial ABES workspace below (can only be set once without admin approval).
          </p>
          {publicTenants.length > 0 ? (
            <div className="space-y-3 pt-2">
              <select
                value={selectedJoinId}
                onChange={(e) => setSelectedJoinId(e.target.value)}
                className="input-field"
              >
                {publicTenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.type})
                  </option>
                ))}
              </select>
              <button type="button" onClick={handleJoinTenant} disabled={joining} className="btn-primary w-full">
                {joining ? 'Joining...' : 'Join Workspace'}
              </button>
            </div>
          ) : (
            <p className="text-xs text-amber-500">Connect Supabase and run seed.sql to populate departments and clubs.</p>
          )}
        </div>
      </div>
    );
  }

  const activeShareCount = stats.shares.filter((s) => getShareLinkStatus(s).label === 'Active').length;
  const quotaBytes = Number(activeTenant.storage_quota_bytes || 0);
  const usedBytes = Number(stats.usage?.used_bytes || 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Welcome, {profile?.full_name || 'Student'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {activeTenant.name} · Isolated multi-tenant file vault
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link to="/files" className="btn-secondary">
            <FolderOpen className="w-4 h-4" />
            Browse Files
          </Link>
          <Link to="/upload" className="btn-primary">
            <Upload className="w-4 h-4" />
            Upload File
          </Link>
        </div>
      </div>

      {loading ? (
        <CardSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Total Files</span>
              <FileText className="w-4 h-4 text-brand-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {stats.usage?.file_count ?? stats.files.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">Active workspace objects</p>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Storage Used</span>
              <HardDrive className="w-4 h-4 text-sky-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{formatBytes(usedBytes)}</p>
            <p className="mt-1 text-xs text-slate-500">of {formatBytes(quotaBytes)} quota</p>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>File Versions</span>
              <History className="w-4 h-4 text-indigo-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {stats.usage?.version_count ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">Preserved revisions</p>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Active Share Links</span>
              <Link2 className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{activeShareCount}</p>
            <p className="mt-1 text-xs text-slate-500">{stats.shares.length} total created</p>
          </div>
        </div>
      )}

      {/* Storage Quota Overview Card */}
      <div className="card p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Workspace Storage Quota</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enforced atomically in PostgreSQL with row-level locks to prevent concurrent over-uploads.
            </p>
          </div>
          <Link to="/storage" className="text-xs font-medium text-brand-500 hover:underline inline-flex items-center gap-1">
            Details <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <QuotaBar usedBytes={usedBytes} quotaBytes={quotaBytes} />
      </div>

      {/* Recent Files & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Recent Files</h2>
            <Link to="/files" className="text-xs font-medium text-brand-500 hover:underline">
              View all
            </Link>
          </div>

          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : stats.files.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title="No files in this workspace yet"
              description="Upload your first lecture note, dataset, report, or club asset into the private cloud vault."
              action={
                <Link to="/upload" className="btn-primary">
                  <Upload className="w-4 h-4" />
                  Upload First File
                </Link>
              }
            />
          ) : (
            <div className="card divide-y divide-slate-200 dark:divide-navy-700/70">
              {stats.files.slice(0, 6).map((file) => (
                <Link
                  key={file.id}
                  to={`/files/${file.id}`}
                  className="flex items-center justify-between gap-4 p-4 hover:bg-slate-50 dark:hover:bg-navy-800/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-brand-500/10 text-brand-500 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{file.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {file.category} · v{file.current_version_number} · {formatRelativeTime(file.updated_at)}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-slate-500 shrink-0">
                    {formatBytes(file.latest_size_bytes)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Recent Activity</h2>
            <Link to="/activity" className="text-xs font-medium text-brand-500 hover:underline">
              Audit Log
            </Link>
          </div>
          <div className="card p-4 space-y-3">
            {stats.logs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">No recent events recorded.</p>
            ) : (
              stats.logs.map((log) => (
                <div key={log.id} className="flex items-start gap-2.5 text-xs">
                  <Activity className="w-3.5 h-3.5 text-brand-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-slate-800 dark:text-slate-200 font-medium">
                      {getFriendlyActionLabel(log.action)}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 truncate">
                      {log.details?.file_name || log.actor?.full_name || 'System'} · {formatRelativeTime(log.created_at)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
