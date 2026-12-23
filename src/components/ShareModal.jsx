import { useState } from 'react';
import { Check, Copy, Link2, ShieldCheck, X } from 'lucide-react';
import { SHARE_EXPIRY_OPTIONS } from '../config/variantConfig.js';
import { createShareLink } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';

export function ShareModal({ open, file, versionId = null, onClose, onCreated }) {
  const { toast } = useToast();
  const [label, setLabel] = useState('');
  const [expiresInHours, setExpiresInHours] = useState(24);
  const [allowDownload, setAllowDownload] = useState(true);
  const [maxAccesses, setMaxAccesses] = useState('');
  const [creating, setCreating] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);
  const [copied, setCopied] = useState(false);

  if (!open || !file) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const result = await createShareLink({
        file,
        versionId,
        label,
        expiresInHours,
        allowDownload,
        maxAccesses: maxAccesses ? Number(maxAccesses) : null,
      });
      setCreatedResult(result);
      toast.success('Secure expiring share link generated!');
      onCreated?.(result.link);
    } catch (err) {
      toast.error(err.message || 'Failed to generate share link.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!createdResult?.shareUrl) return;
    await navigator.clipboard.writeText(createdResult.shareUrl);
    setCopied(true);
    toast.success('Share link copied to clipboard.');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClose = () => {
    setCreatedResult(null);
    setLabel('');
    setMaxAccesses('');
    setCopied(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="card w-full max-w-lg p-6 relative">
        <button
          type="button"
          onClick={handleClose}
          className="absolute right-4 top-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-brand-500/15 text-brand-500 flex items-center justify-center">
            <Link2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Create Expiring Share Link</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs">{file.name}</p>
          </div>
        </div>

        {createdResult ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-200 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
              <div>
                <strong>Copy this link now — it is shown only once.</strong>
                <p className="mt-0.5 opacity-90">
                  For security, CampusDrive stores only the SHA-256 hash of this token in PostgreSQL, never the raw secret token.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1.5">Share URL</label>
              <div className="flex gap-2">
                <input type="text" readOnly value={createdResult.shareUrl} className="input-field font-mono text-xs" />
                <button type="button" onClick={handleCopy} className="btn-primary shrink-0">
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button type="button" onClick={handleClose} className="btn-secondary">
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Label (optional)</label>
              <input
                type="text"
                placeholder="e.g. For CSE25 Viva Submission"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="input-field"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Expiration time</label>
                <select
                  value={expiresInHours}
                  onChange={(e) => setExpiresInHours(Number(e.target.value))}
                  className="input-field"
                >
                  {SHARE_EXPIRY_OPTIONS.map((opt) => (
                    <option key={opt.hours} value={opt.hours}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Max accesses (optional)</label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  placeholder="Unlimited"
                  value={maxAccesses}
                  onChange={(e) => setMaxAccesses(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={allowDownload}
                onChange={(e) => setAllowDownload(e.target.checked)}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Allow downloading via short-lived signed URL
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button type="button" onClick={handleClose} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={creating} className="btn-primary">
                {creating ? 'Generating...' : 'Generate Link'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
