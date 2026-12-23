import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, FileUp, ShieldCheck, UploadCloud, X } from 'lucide-react';
import { QuotaBar } from '../components/QuotaBar.jsx';
import { FILE_CATEGORIES } from '../config/variantConfig.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fetchStorageUsage, uploadNewFile } from '../services/api.js';
import { formatBytes } from '../utils/formatters.js';
import { validateFileUpload } from '../utils/validation.js';

export function FileUploadPage() {
  const { activeTenant, activeTenantId, isConfigured } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [usage, setUsage] = useState({ used_bytes: 0 });
  const [selectedFile, setSelectedFile] = useState(null);
  const [customName, setCustomName] = useState('');
  const [category, setCategory] = useState('Lecture Notes');
  const [folderPath, setFolderPath] = useState('/');
  const [description, setDescription] = useState('');
  const [changeNote, setChangeNote] = useState('Initial upload');
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [validationErrors, setValidationErrors] = useState([]);

  useEffect(() => {
    if (isConfigured && activeTenantId) {
      fetchStorageUsage(activeTenantId).then(setUsage).catch(() => {});
    }
  }, [activeTenantId, isConfigured]);

  const handleSelectFile = (file) => {
    if (!file) return;
    setSelectedFile(file);
    setCustomName(file.name);
    const check = validateFileUpload({
      file,
      quotaBytes: Number(activeTenant?.storage_quota_bytes || 0),
      usedBytes: Number(usage?.used_bytes || 0),
      maxFileSizeBytes: Number(activeTenant?.max_file_size_bytes || 0),
      allowedMimeTypes: activeTenant?.allowed_mime_types,
    });
    setValidationErrors(check.errors);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleSelectFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile || !activeTenantId) return;

    const check = validateFileUpload({
      file: selectedFile,
      quotaBytes: Number(activeTenant?.storage_quota_bytes || 0),
      usedBytes: Number(usage?.used_bytes || 0),
      maxFileSizeBytes: Number(activeTenant?.max_file_size_bytes || 0),
      allowedMimeTypes: activeTenant?.allowed_mime_types,
    });
    if (!check.valid) {
      setValidationErrors(check.errors);
      toast.error(check.errors[0]);
      return;
    }

    setUploading(true);
    setUploadProgress({ percent: 5, stage: 'Preparing secure upload...' });
    try {
      const res = await uploadNewFile({
        tenantId: activeTenantId,
        file: selectedFile,
        name: customName,
        description,
        category,
        folderPath,
        changeNote,
        onProgress: setUploadProgress,
      });
      toast.success('File uploaded securely to private cloud storage!');
      navigate(`/files/${res.file_id}`);
    } catch (err) {
      toast.error(err.message || 'Upload rejected by server.');
      setValidationErrors([err.message || 'Upload failed.']);
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const quotaBytes = Number(activeTenant?.storage_quota_bytes || 0);
  const maxFileSizeBytes = Number(activeTenant?.max_file_size_bytes || 0);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Upload File</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Objects are uploaded to your tenant&apos;s private folder with SHA-256 checksum & atomic quota lock.
        </p>
      </div>

      {activeTenant && (
        <div className="card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-900 dark:text-white">{activeTenant.name} Quota</span>
            <span className="text-slate-500 dark:text-slate-400">
              Max single file: <strong className="text-slate-800 dark:text-slate-200">{formatBytes(maxFileSizeBytes)}</strong>
            </span>
          </div>
          <QuotaBar usedBytes={usage?.used_bytes || 0} quotaBytes={quotaBytes} />
        </div>
      )}

      <form onSubmit={handleSubmit} className="card p-6 space-y-5">
        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
            dragOver
              ? 'border-brand-500 bg-brand-500/10'
              : 'border-slate-300 dark:border-navy-600 hover:border-brand-400'
          }`}
        >
          {selectedFile ? (
            <div className="flex items-center justify-between gap-4 text-left bg-slate-100 dark:bg-navy-800 rounded-xl p-4">
              <div className="flex items-center gap-3 min-w-0">
                <FileUp className="w-6 h-6 text-brand-500 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{selectedFile.name}</p>
                  <p className="text-xs text-slate-500">
                    {formatBytes(selectedFile.size)} · {selectedFile.type || 'unknown MIME'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  setValidationErrors([]);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-500"
                aria-label="Remove selected file"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <label className="cursor-pointer block space-y-2.5">
              <UploadCloud className="w-10 h-10 text-brand-500 mx-auto" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                Drag and drop a file here, or <span className="text-brand-500 underline">browse computer</span>
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Supports PDF, Office docs, TXT/CSV/MD, images (PNG/JPG/WebP), and ZIP archives.
              </p>
              <input
                type="file"
                className="sr-only"
                onChange={(e) => handleSelectFile(e.target.files?.[0])}
              />
            </label>
          )}
        </div>

        {validationErrors.length > 0 && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 space-y-1">
            {validationErrors.map((err, i) => (
              <p key={i} className="text-xs text-red-600 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {err}
              </p>
            ))}
          </div>
        )}

        {selectedFile && validationErrors.length === 0 && (
          <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Passed client pre-check. Final validation runs atomically in PostgreSQL.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Display name</label>
            <input
              type="text"
              required
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g. Unit-1-Cloud-Computing.pdf"
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="input-field">
              {FILE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Virtual folder</label>
            <input
              type="text"
              value={folderPath}
              onChange={(e) => setFolderPath(e.target.value)}
              placeholder="/semester-3/notes"
              className="input-field font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Version note</label>
            <input
              type="text"
              value={changeNote}
              onChange={(e) => setChangeNote(e.target.value)}
              placeholder="Initial upload"
              className="input-field"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Description (optional)</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief note about what this file contains..."
            className="input-field resize-none"
          />
        </div>

        {uploadProgress && (
          <div className="rounded-xl border border-brand-500/30 bg-brand-500/10 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-brand-700 dark:text-brand-200">
              <span>{uploadProgress.stage}</span>
              <span>{uploadProgress.percent}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-navy-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-brand-500 transition-all duration-300"
                style={{ width: `${uploadProgress.percent}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            Private bucket · Signed URL access only
          </span>
          <button
            type="submit"
            disabled={!selectedFile || uploading || validationErrors.length > 0 || !activeTenantId}
            className="btn-primary px-6"
          >
            {uploading ? 'Uploading & Locking Quota...' : 'Upload to Vault'}
          </button>
        </div>
      </form>
    </div>
  );
}
