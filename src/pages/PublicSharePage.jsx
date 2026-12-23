import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, Clock, Download, FileText, ShieldCheck } from 'lucide-react';
import { Logo } from '../components/Logo.jsx';
import { resolvePublicShareToken } from '../services/api.js';
import { formatBytes, formatDateTime } from '../utils/formatters.js';

export function PublicSharePage() {
  const { token } = useParams();
  const [state, setState] = useState({ loading: true, data: null, error: null, status: null });

  useEffect(() => {
    let active = true;
    resolvePublicShareToken(token)
      .then((data) => {
        if (active) setState({ loading: false, data, error: null, status: 200 });
      })
      .catch((err) => {
        if (active) setState({ loading: false, data: null, error: err.message, status: err.status || 400 });
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-slate-50 dark:bg-navy-950">
      <div className="mb-6">
        <Link to="/">
          <Logo size="lg" showTagline />
        </Link>
      </div>

      <div className="card w-full max-w-lg p-6 sm:p-8">
        {state.loading ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-8 h-8 rounded-full border-2 border-brand-500 border-t-transparent animate-spin mx-auto" />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Validating cryptographic share token & expiration server-side...
            </p>
          </div>
        ) : state.error ? (
          <div className="text-center space-y-4 py-4">
            <div className="w-12 h-12 rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              {state.status === 410 ? 'Share Link Expired or Revoked' : 'Link Unavailable'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{state.error}</p>
            <Link to="/" className="btn-secondary inline-flex">
              Return to CampusDrive
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              <ShieldCheck className="w-4 h-4" />
              Verified expiring share link (private object signed on demand)
            </div>

            <div className="rounded-xl bg-slate-100 dark:bg-navy-800/80 p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-brand-500/15 text-brand-500 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {state.data.file.name}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {state.data.file.category} · v{state.data.file.version_number} · {formatBytes(state.data.file.size_bytes)}
                </p>
              </div>
            </div>

            {state.data.share.label && (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Note: <span className="italic">{state.data.share.label}</span>
              </p>
            )}

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Clock className="w-3.5 h-3.5" />
              Expires on {formatDateTime(state.data.share.expires_at)}
            </div>

            {state.data.signed_url ? (
              <a href={state.data.signed_url} className="btn-primary w-full py-3" rel="noreferrer">
                <Download className="w-4 h-4" />
                Download File (temporary URL valid {state.data.signed_url_expires_in_seconds}s)
              </a>
            ) : (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                Downloads are disabled for this share link.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
