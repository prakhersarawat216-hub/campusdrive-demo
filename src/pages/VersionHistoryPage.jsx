import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, History, RotateCcw } from 'lucide-react';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingSkeleton } from '../components/LoadingSkeleton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { createSignedDownloadUrl, fetchTenantVersions, restoreVersion } from '../services/api.js';
import { formatBytes, formatDateTime } from '../utils/formatters.js';

export function VersionHistoryPage() {
  const { activeTenantId } = useAuth();
  const { toast } = useToast();
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadVersions = useCallback(async () => {
    if (!activeTenantId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchTenantVersions(activeTenantId);
      setVersions(data);
    } catch (err) {
      toast.error(err.message || 'Failed to load version history.');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, toast]);

  useEffect(() => {
    loadVersions();
  }, [loadVersions]);

  const handleDownload = async (v) => {
    try {
      const url = await createSignedDownloadUrl(v.storage_path, `v${v.version_number}_${v.file?.name || 'file'}`);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(err.message || 'Download failed.');
    }
  };

  const handleRestore = async (v) => {
    try {
      await restoreVersion(v.file_id, v.id);
      toast.success(`Restored v${v.version_number} of ${v.file?.name || 'file'}.`);
      loadVersions();
    } catch (err) {
      toast.error(err.message || 'Restore failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Version History</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Every revision uploaded in this workspace is preserved immutably — never silently overwritten.
        </p>
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : versions.length === 0 ? (
        <EmptyState
          icon={History}
          title="No file versions recorded yet"
          description="Upload files and revisions to track immutable version history here."
          action={
            <Link to="/upload" className="btn-primary">
              Upload File
            </Link>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-navy-800/70 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-navy-700">
                <tr>
                  <th className="px-4 py-3">File</th>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Change Note</th>
                  <th className="px-4 py-3">Uploader</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Uploaded</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-navy-700/70">
                {versions.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-navy-800/40">
                    <td className="px-4 py-3 font-medium">
                      <Link to={`/files/${v.file_id}`} className="text-slate-900 dark:text-white hover:text-brand-500">
                        {v.file?.name || 'File'}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      <span className="badge bg-indigo-500/15 text-indigo-400">v{v.version_number}</span>
                      {v.reuses_storage && (
                        <span className="ml-1.5 badge bg-slate-200 dark:bg-navy-700 text-slate-600 dark:text-slate-300">
                          restored
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-[240px] truncate">
                      {v.change_note}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{v.uploader?.full_name || 'Member'}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatBytes(v.size_bytes)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(v.created_at)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDownload(v)}
                          className="p-2 rounded-lg text-slate-500 hover:text-emerald-500 hover:bg-emerald-500/10"
                          title="Download this version"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRestore(v)}
                          className="p-2 rounded-lg text-slate-500 hover:text-indigo-500 hover:bg-indigo-500/10"
                          title="Restore this version as latest"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
