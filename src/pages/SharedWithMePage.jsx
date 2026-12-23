import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, Clock, ExternalLink, Link2, ShieldCheck } from 'lucide-react';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingSkeleton } from '../components/LoadingSkeleton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fetchShareLinks, revokeShareLink } from '../services/api.js';
import { formatDateTime, getShareLinkStatus } from '../utils/formatters.js';

export function SharedWithMePage() {
  const { activeTenantId } = useAuth();
  const { toast } = useToast();
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadLinks = useCallback(async () => {
    if (!activeTenantId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchShareLinks({ tenantId: activeTenantId });
      setLinks(data);
    } catch (err) {
      toast.error(err.message || 'Failed to load share links.');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, toast]);

  useEffect(() => {
    loadLinks();
  }, [loadLinks]);

  const handleRevoke = async (link) => {
    try {
      await revokeShareLink(link.id, activeTenantId);
      toast.success('Share link revoked immediately.');
      loadLinks();
    } catch (err) {
      toast.error(err.message || 'Could not revoke link.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Shared Files & Expiring Links</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          All share links generated within this workspace. Raw tokens are never stored — only SHA-256 hashes.
        </p>
      </div>

      <div className="rounded-xl border border-brand-500/25 bg-brand-500/5 p-3.5 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-brand-500 shrink-0 mt-0.5" />
        <span>
          When a recipient opens <code className="font-mono">/share/:token</code>, our Edge Function hashes the token, checks expiration & revocation in PostgreSQL, and mints a short-lived signed download URL.
        </span>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : links.length === 0 ? (
        <EmptyState
          icon={Link2}
          title="No share links yet"
          description="Open any file from My Files to generate a secure, expiring share link."
          action={
            <Link to="/files" className="btn-primary">
              Go to My Files
            </Link>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-navy-800/70 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-navy-700">
                <tr>
                  <th className="px-4 py-3">File / Label</th>
                  <th className="px-4 py-3">Token Prefix</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Views</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-navy-700/70">
                {links.map((link) => {
                  const status = getShareLinkStatus(link);
                  const tone =
                    status.tone === 'emerald'
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : status.tone === 'red'
                        ? 'bg-red-500/15 text-red-500'
                        : 'bg-amber-500/15 text-amber-500';
                  return (
                    <tr key={link.id} className="hover:bg-slate-50 dark:hover:bg-navy-800/40">
                      <td className="px-4 py-3.5">
                        <Link to={`/files/${link.file_id}`} className="font-medium text-slate-900 dark:text-white hover:text-brand-500">
                          {link.file?.name || 'File'}
                        </Link>
                        <p className="text-xs text-slate-500">{link.label || `Shared by ${link.creator?.full_name || 'Member'}`}</p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {link.token_prefix}…
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`badge ${tone}`}>{status.label}</span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                        {link.access_count}{link.max_accesses ? ` / ${link.max_accesses}` : ''}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {formatDateTime(link.expires_at)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/files/${link.file_id}`}
                            className="p-2 rounded-lg text-slate-500 hover:text-brand-500 hover:bg-brand-500/10"
                            title="Open file details"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </Link>
                          {status.label === 'Active' && (
                            <button
                              type="button"
                              onClick={() => handleRevoke(link)}
                              className="p-2 rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-500/10"
                              title="Revoke link"
                            >
                              <Ban className="w-4 h-4" />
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
    </div>
  );
}
