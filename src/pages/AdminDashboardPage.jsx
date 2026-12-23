import { useCallback, useEffect, useState } from 'react';
import { Building2, Plus, Shield } from 'lucide-react';
import { QuotaBar } from '../components/QuotaBar.jsx';
import { LoadingSkeleton } from '../components/LoadingSkeleton.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { createNewTenant, fetchAdminOverview, updateTenantLimits } from '../services/api.js';
import { formatBytes } from '../utils/formatters.js';

export function AdminDashboardPage() {
  const { toast } = useToast();
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newTenant, setNewTenant] = useState({
    name: '',
    slug: '',
    type: 'club',
    description: '',
    quotaMb: 50,
    maxFileMb: 10,
    maxVersions: 10,
    is_variant_verified: false,
  });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminOverview();
      setTenants(data);
    } catch (err) {
      toast.error(err.message || 'Super Admin access required.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (Number(newTenant.maxFileMb) > Number(newTenant.quotaMb)) {
      toast.error('Max file size cannot exceed the tenant storage quota.');
      return;
    }
    try {
      await createNewTenant({
        name: newTenant.name,
        slug: newTenant.slug || newTenant.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        type: newTenant.type,
        description: newTenant.description,
        storage_quota_bytes: Number(newTenant.quotaMb) * 1024 * 1024,
        max_file_size_bytes: Number(newTenant.maxFileMb) * 1024 * 1024,
        max_versions_per_file: Number(newTenant.maxVersions),
        is_variant_verified: newTenant.is_variant_verified,
      });
      toast.success('New tenant workspace created!');
      setShowCreate(false);
      loadOverview();
    } catch (err) {
      toast.error(err.message || 'Could not create tenant.');
    }
  };

  const handleVerifyToggle = async (tenant) => {
    try {
      await updateTenantLimits(tenant.id, {
        storage_quota_bytes: tenant.storage_quota_bytes,
        max_file_size_bytes: tenant.max_file_size_bytes,
        max_versions_per_file: tenant.max_versions_per_file,
        is_variant_verified: !tenant.is_variant_verified,
      });
      toast.success('Updated variant verification status.');
      loadOverview();
    } catch (err) {
      toast.error(err.message || 'Failed to update tenant.');
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;

  const totalUsed = tenants.reduce((acc, t) => acc + Number(t.usage?.used_bytes || 0), 0);
  const totalQuota = tenants.reduce((acc, t) => acc + Number(t.storage_quota_bytes || 0), 0);
  const totalFiles = tenants.reduce((acc, t) => acc + Number(t.usage?.file_count || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-6 h-6 text-brand-500" />
            Super Admin Console
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage all ABES departments, student clubs, and official variant quotas.
          </p>
        </div>
        <button type="button" onClick={() => setShowCreate((v) => !v)} className="btn-primary">
          <Plus className="w-4 h-4" />
          New Tenant
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-5">
          <p className="text-xs text-slate-500">Total Tenants</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{tenants.length}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs text-slate-500">Total Files Across Campus</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{totalFiles}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs text-slate-500">Total Allocated / Used</p>
          <p className="mt-1 text-2xl font-bold text-brand-500">
            {formatBytes(totalUsed)} <span className="text-sm font-normal text-slate-400">/ {formatBytes(totalQuota)}</span>
          </p>
        </div>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="card p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Create Department or Club Tenant</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Tenant Name (e.g. ECE Dept)"
              value={newTenant.name}
              onChange={(e) => setNewTenant({ ...newTenant, name: e.target.value })}
              className="input-field"
            />
            <select
              value={newTenant.type}
              onChange={(e) => setNewTenant({ ...newTenant, type: e.target.value })}
              className="input-field"
            >
              <option value="department">Department</option>
              <option value="club">Club</option>
            </select>
            <input
              type="number"
              min={1}
              required
              placeholder="Quota (MB)"
              value={newTenant.quotaMb}
              onChange={(e) => setNewTenant({ ...newTenant, quotaMb: e.target.value })}
              className="input-field"
            />
            <input
              type="number"
              min={1}
              required
              placeholder="Max File Size (MB)"
              value={newTenant.maxFileMb}
              onChange={(e) => setNewTenant({ ...newTenant, maxFileMb: e.target.value })}
              className="input-field"
            />
          </div>
          <input
            type="text"
            placeholder="Short description of this department or club workspace"
            value={newTenant.description}
            onChange={(e) => setNewTenant({ ...newTenant, description: e.target.value })}
            className="input-field"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Create Tenant
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {tenants.map((t) => (
          <div key={t.id} className="card p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-500/15 text-brand-500 flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t.name}</h3>
                  <p className="text-xs text-slate-500 capitalize">
                    {t.type} · {t.usage?.file_count || 0} files · Max file {formatBytes(t.max_file_size_bytes)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleVerifyToggle(t)}
                className={`badge cursor-pointer ${
                  t.is_variant_verified
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'bg-amber-500/15 text-amber-500'
                }`}
              >
                {t.is_variant_verified ? 'Verified' : 'Placeholder'}
              </button>
            </div>
            <QuotaBar usedBytes={t.usage?.used_bytes || 0} quotaBytes={t.storage_quota_bytes} compact />
          </div>
        ))}
      </div>
    </div>
  );
}
