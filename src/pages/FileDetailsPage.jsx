import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  Check,
  Download,
  Edit3,
  FileText,
  History,
  Link2,
  RotateCcw,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { ShareModal } from '../components/ShareModal.jsx';
import { LoadingSkeleton } from '../components/LoadingSkeleton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import {
  createSignedDownloadUrl,
  deleteFileWithStorage,
  fetchFileDetails,
  fetchFileVersions,
  fetchShareLinks,
  restoreVersion,
  revokeShareLink,
  updateFileMetadata,
  uploadFileVersion,
} from '../services/api.js';
import { formatBytes, formatDateTime, getShareLinkStatus } from '../utils/formatters.js';

export function FileDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isTenantAdmin } = useAuth();
  const { toast } = useToast();

  const [file, setFile] = useState(null);
  const [versions, setVersions] = useState([]);
  const [shares, setShares] = useState([]);
  const [loading, setLoading] = useState(true);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [versionFile, setVersionFile] = useState(null);
  const [changeNote, setChangeNote] = useState('');
  const [uploadingVersion, setUploadingVersion] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const f = await fetchFileDetails(id);
      const [v, s] = await Promise.all([
        fetchFileVersions(id),
        fetchShareLinks({ tenantId: f.tenant_id, fileId: id }),
      ]);
      setFile(f);
      setNewName(f.name);
      setVersions(v);
      setShares(s);
    } catch (err) {
      toast.error(err.message || 'File not found or cross-tenant access blocked.');
      navigate('/files');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleDownloadVersion = async (version) => {
    try {
      const signed = await createSignedDownloadUrl(version.storage_path, `v${version.version_number}_${file.name}`);
      window.open(signed, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(err.message || 'Failed to generate download URL.');
    }
  };

  const handleRename = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const updated = await updateFileMetadata(file.id, file.tenant_id, { name: newName.trim() });
      setFile((prev) => ({ ...prev, name: updated.name }));
      setRenaming(false);
      toast.success('File renamed.');
    } catch (err) {
      toast.error(err.message || 'Rename failed.');
    }
  };

  const handleUploadNewVersion = async (e) => {
    e.preventDefault();
    if (!versionFile) return;
    setUploadingVersion(true);
    try {
      await uploadFileVersion({ fileRecord: file, file: versionFile, changeNote });
      toast.success('New version uploaded! Previous versions are preserved.');
      setVersionFile(null);
      setChangeNote('');
      loadAll();
    } catch (err) {
      toast.error(err.message || 'Version upload failed.');
    } finally {
      setUploadingVersion(false);
    }
  };

  const handleRestore = async (version) => {
    try {
      await restoreVersion(file.id, version.id);
      toast.success(`Restored v${version.version_number} as the latest active version.`);
      loadAll();
    } catch (err) {
      toast.error(err.message || 'Restore failed.');
    }
  };

  const handleRevokeShare = async (link) => {
    try {
      await revokeShareLink(link.id, file.tenant_id);
      toast.success('Share link revoked immediately.');
      loadAll();
    } catch (err) {
      toast.error(err.message || 'Failed to revoke link.');
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteFileWithStorage(file.id);
      toast.success('File permanently deleted and quota reclaimed.');
      navigate('/files');
    } catch (err) {
      toast.error(err.message || 'Delete failed.');
      setDeleting(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;
  if (!file) return null;

  const canModify = isTenantAdmin || file.owner_id === user?.id;
  const currentVersion = versions.find((v) => v.id === file.current_version_id) || versions[0];

  return (
    <div className="space-y-6">
      <Link to="/files" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-brand-500">
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to My Files
      </Link>

      {/* Header Card */}
      <div className="card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-brand-500/15 text-brand-500 flex items-center justify-center shrink-0">
            <FileText className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            {renaming ? (
              <form onSubmit={handleRename} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="input-field py-1.5 text-sm"
                  autoFocus
                />
                <button type="submit" className="btn-primary py-1.5 px-3">
                  <Check className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 dark:text-white truncate">{file.name}</h1>
                {canModify && (
                  <button
                    type="button"
                    onClick={() => setRenaming(true)}
                    className="text-slate-400 hover:text-brand-500"
                    title="Rename file"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {file.category} · Folder <code className="font-mono">{file.folder_path}</code> · Current v{file.current_version_number} ·{' '}
              Latest {formatBytes(file.latest_size_bytes)} · All versions {formatBytes(file.total_size_bytes)}
            </p>
            {file.description && <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">{file.description}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentVersion && (
            <button type="button" onClick={() => handleDownloadVersion(currentVersion)} className="btn-primary">
              <Download className="w-4 h-4" />
              Download Latest
            </button>
          )}
          <button type="button" onClick={() => setShowShareModal(true)} className="btn-secondary">
            <Share2 className="w-4 h-4" />
            Share Link
          </button>
          {canModify && (
            <button type="button" onClick={() => setConfirmDelete(true)} className="btn-danger">
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
        </div>
      </div>

      {/* Upload New Version */}
      <form onSubmit={handleUploadNewVersion} className="card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Upload className="w-4 h-4 text-brand-500" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Upload New Version (v{file.current_version_number + 1})
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="file"
            required
            onChange={(e) => setVersionFile(e.target.files?.[0] || null)}
            className="input-field text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-brand-500/15 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-brand-500"
          />
          <input
            type="text"
            value={changeNote}
            onChange={(e) => setChangeNote(e.target.value)}
            placeholder="Change note (e.g. Fixed diagrams)"
            className="input-field"
          />
          <button type="submit" disabled={!versionFile || uploadingVersion} className="btn-primary">
            {uploadingVersion ? 'Uploading...' : 'Save New Version'}
          </button>
        </div>
      </form>

      {/* Version History & Share Links */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Version History ({versions.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-navy-700/70">
            {versions.map((v) => {
              const isCurrent = v.id === file.current_version_id;
              return (
                <div key={v.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                        v{v.version_number}
                      </span>
                      {isCurrent && (
                        <span className="badge bg-emerald-500/15 text-emerald-500">Current</span>
                      )}
                      {v.restored_from_version && (
                        <span className="badge bg-indigo-500/15 text-indigo-400">
                          from v{v.restored_from_version}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">{v.change_note}</p>
                    <p className="text-[11px] text-slate-500">
                      {v.uploader?.full_name || 'Member'} · {formatBytes(v.size_bytes)} · {formatDateTime(v.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDownloadVersion(v)}
                      className="p-2 rounded-lg text-slate-500 hover:text-emerald-500 hover:bg-emerald-500/10"
                      title="Download this version"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => handleRestore(v)}
                        className="p-2 rounded-lg text-slate-500 hover:text-indigo-500 hover:bg-indigo-500/10"
                        title="Restore this version"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-sky-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Share Links ({shares.length})
              </h2>
            </div>
            <button type="button" onClick={() => setShowShareModal(true)} className="text-xs font-medium text-brand-500 hover:underline">
              + New Link
            </button>
          </div>
          {shares.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              No share links created for this file yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-navy-700/70">
              {shares.map((link) => {
                const status = getShareLinkStatus(link);
                const toneClass =
                  status.tone === 'emerald'
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : status.tone === 'red'
                      ? 'bg-red-500/15 text-red-500'
                      : 'bg-amber-500/15 text-amber-500';
                return (
                  <div key={link.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <code className="text-xs font-mono text-slate-700 dark:text-slate-200">{link.token_prefix}…</code>
                        <span className={`badge ${toneClass}`}>{status.label}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {link.label || 'Untitled link'} · {link.access_count} views · Expires {formatDateTime(link.expires_at)}
                      </p>
                    </div>
                    {status.label === 'Active' && (
                      <button
                        type="button"
                        onClick={() => handleRevokeShare(link)}
                        className="p-2 rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-500/10"
                        title="Revoke share link"
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ShareModal
        open={showShareModal}
        file={file}
        onClose={() => setShowShareModal(false)}
        onCreated={() => loadAll()}
      />

      <ConfirmDialog
        open={confirmDelete}
        danger
        loading={deleting}
        title="Delete file permanently?"
        message={`All ${versions.length} version(s) and share links for "${file.name}" will be removed and quota reclaimed.`}
        confirmLabel="Delete File"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
