import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Database, ShieldAlert, WifiOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { hasAccidentalServiceRoleKey, verifySupabaseConnection } from '../lib/supabase.js';

export function ConfigBanner() {
  const { isConfigured, activeTenant } = useAuth();
  const [connCheck, setConnCheck] = useState(null);

  useEffect(() => {
    if (!isConfigured || hasAccidentalServiceRoleKey) return;
    let active = true;
    verifySupabaseConnection().then((res) => {
      if (active) setConnCheck(res);
    });
    return () => {
      active = false;
    };
  }, [isConfigured]);

  if (hasAccidentalServiceRoleKey) {
    return (
      <div className="mb-5 rounded-xl border border-red-500/50 bg-red-500/15 p-3.5 flex items-start gap-3 text-sm text-red-700 dark:text-red-200">
        <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-red-500" />
        <div className="flex-1">
          <p className="font-semibold">Unsafe key blocked: service_role key detected in frontend</p>
          <p className="text-xs mt-0.5 opacity-90">
            CampusDrive refused to initialize the browser client with a privileged key. Replace{' '}
            <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> with your <strong>public anon / publishable key</strong> and rotate the exposed key in Supabase.
          </p>
        </div>
      </div>
    );
  }

  if (!isConfigured) {
    return (
      <div className="mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 flex items-start gap-3 text-sm text-amber-800 dark:text-amber-200">
        <Database className="w-5 h-5 shrink-0 mt-0.5 text-amber-500" />
        <div className="flex-1">
          <p className="font-semibold">Supabase backend not connected yet</p>
          <p className="text-xs mt-0.5 opacity-90">
            Copy <code className="font-mono">.env.example</code> to <code className="font-mono">.env</code> and add your free-tier{' '}
            <code className="font-mono">VITE_SUPABASE_URL</code> and <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>.
            Authentication and storage are never faked with localStorage.
          </p>
        </div>
      </div>
    );
  }

  if (connCheck && !connCheck.connected) {
    return (
      <div className="mb-5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 flex items-start gap-3 text-sm text-red-700 dark:text-red-200">
        <WifiOff className="w-5 h-5 shrink-0 mt-0.5 text-red-500" />
        <div className="flex-1">
          <p className="font-semibold">Supabase connection check failed</p>
          <p className="text-xs mt-0.5 opacity-90">{connCheck.message}</p>
        </div>
      </div>
    );
  }

  if (activeTenant && !activeTenant.is_variant_verified) {
    return (
      <div className="mb-5 rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 flex items-center justify-between gap-3 text-xs text-blue-800 dark:text-blue-200">
        <div className="flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 text-brand-500" />
          <span>
            <strong>Personal Variant Pending:</strong> Quota and max file-size values for roll ending <strong>38</strong> are currently placeholder DB values. Update them in Admin / SQL after verifying your official 25VA302 PDF.
          </span>
        </div>
        <Link to="/settings" className="shrink-0 font-semibold underline hover:opacity-80">
          View
        </Link>
      </div>
    );
  }

  return null;
}
