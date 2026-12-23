import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Eye, FileText, Filter, FolderOpen, Search, Share2, Trash2, Upload } from 'lucide-react';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingSkeleton } from '../components/LoadingSkeleton.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { ShareModal } from '../components/ShareModal.jsx';
import { FILE_CATEGORIES } from '../config/variantConfig.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import {
  createSignedDownloadUrl,
  deleteFileWithStorage,
  fetchFileVersions,
  fetchTenantFiles,
} from '../services/api.js';
import { formatBytes, formatDate, getFileExtension } from '../utils/formatters.js';

export function MyFilesPage() {
  const { activeTenantId, user, isTenantAdmin } = useAuth();
  const { toast } = useToast();
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [shareTarget, setShareTarget] = useState(null);

  const loadFiles = useCallback(async () => {
    if (!activeTenantId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchTenantFiles(activeTenantId, { category, search });
      setFiles(data);
    } catch (err) {
      toast.error(err.message || 'Failed to load files.');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, category, search, toast]);

  useEffect(() => {
    const timer = setTimeout(loadFiles, 180);
    return () => clearTimeout(timer);
  }, [loadFiles]);

  const handleDownload = async (file) => {
    try {
      const versions = await fetchFileVersions(file.id);
      const current = versions.find((v) => v.id === file.current_version_id) || versions[0];
      if (!current?.storage_path) throw new Error('File storage path not found.');
      const signedUrl = await createSignedDownloadUrl(current.storage_path, file.name);
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
      toast.success('Temporary signed download URL generated (valid 120s).');
    } catch (err) {
      toast.error(err.message || 'Download failed.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deleteFileWithStorage(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.name}" and reclaimed ${formatBytes(res?.reclaimed_bytes || 0)}.`);
      setDeleteTarget(null);
      loadFiles();
    } catch (err) {
      toast.error(err.message || 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">My Workspace Files</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Search, filter, download via signed URLs, share, and manage versions.
          </p>
        </div>
        <Link to="/upload" className="btn-primary">
          <Upload className="w-4 h-4" />
          Upload File
        </Link>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search files by name..."
            className="input-field pl-10"
          />
        </div>
        <div className="relative sm:w-56">
          <Filter className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="input-field pl-10">
            <option value="All">All categories</option>
            {FILE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Files Table */}
      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : files.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No matching files found"
          description={search || category !== 'All' ? 'Try clearing your search or category filter.' : 'Upload files to populate this tenant workspace.'}
          action={
            <Link to="/upload" className="btn-primary">
              <Upload className="w-4 h-4" />
              Upload File
            </Link>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-navy-800/70 text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-navy-700">
                <tr>
                  <th className="px-4 py-3 font-semibold">File</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Version</th>
                  <th className="px-4 py-3 font-semibold">Latest Size</th>
                  <th className="px-4 py-3 font-semibold">Updated</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-navy-700/70">
                {files.map((file) => {
                  const canDelete = isTenantAdmin || file.owner_id === user?.id;
                  return (
                    <tr key={file.id} className="hover:bg-slate-50 dark:hover:bg-navy-800/50 transition-colors">
                      <td className="px-4 py-3.5">
                        <Link to={`/files/${file.id}`} className="flex items-center gap-3 min-w-0 group">
                          <div className="w-9 h-9 rounded-xl bg-brand-500/10 text-brand-500 flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white group-hover:text-brand-500 truncate max-w-[260px]">
                              {file.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {getFileExtension(file.name)} · {file.owner?.full_name || 'Member'}
                            </p>
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="badge bg-slate-100 dark:bg-navy-800 text-slate-700 dark:text-slate-300">
                          {file.category}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                        v{file.current_version_number}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatBytes(file.latest_size_bytes)}
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDate(file.updated_at)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/files/${file.id}`}
                            className="p-2 rounded-lg text-slate-500 hover:text-brand-500 hover:bg-brand-500/10"
                            title="View details & versions"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDownload(file)}
                            className="p-2 rounded-lg text-slate-500 hover:text-emerald-500 hover:bg-emerald-500/10"
                            title="Download (signed URL)"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setShareTarget(file)}
                            className="p-2 rounded-lg text-slate-500 hover:text-sky-500 hover:bg-sky-500/10"
                            title="Create expiring share link"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(file)}
                              className="p-2 rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-500/10"
                              title="Delete file"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        loading={deleting}
        title="Delete file and all versions?"
        message={`This will permanently remove "${deleteTarget?.name}", all preserved version records, active share links, and reclaim ${formatBytes(deleteTarget?.total_size_bytes || 0)} back to your tenant quota.`}
        confirmLabel="Delete Permanently"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ShareModal open={Boolean(shareTarget)} file={shareTarget} onClose={() => setShareTarget(null)} />
    </div>
  );
}
