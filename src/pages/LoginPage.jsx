import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { Logo } from '../components/Logo.jsx';
import { ConfigBanner } from '../components/ConfigBanner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { supabase } from '../lib/supabase.js';
import { readAuthCallback } from '../utils/authCallback.js';
import { consumeTenantInviteCode } from '../services/api.js';

export function LoginPage() {
  const { signIn, isConfigured, refreshAccount } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmationStatus, setConfirmationStatus] = useState('');

  useEffect(() => {
    let mounted = true;

    const handleAuthCallback = async () => {
      const callback = readAuthCallback({
        search: window.location.search,
        hash: window.location.hash,
      });

      if (callback.errorCode || callback.errorDescription) {
        if (mounted) {
          setConfirmationStatus('');
          setError(callback.errorDescription || 'Email confirmation failed.');
        }
        return;
      }

      if (!callback.code && !window.location.hash.includes('access_token') && !window.location.search) {
        return;
      }

      if (!supabase) {
        if (mounted) setError('Supabase is not configured.');
        return;
      }

      if (callback.code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(callback.code);
        if (!mounted) return;
        if (exchangeError) {
          setConfirmationStatus('');
          setError(exchangeError.message || 'Email confirmation failed.');
          return;
        }
      }

      const { data, error: sessionError } = await supabase.auth.getSession();
      if (!mounted) return;
      if (sessionError) {
        setError(sessionError.message || 'Could not verify the confirmation session.');
        return;
      }
      if (data.session) {
        const pendingInviteCode = sessionStorage.getItem('campusdrive_pending_invite_code');
        if (pendingInviteCode) {
          try {
            await consumeTenantInviteCode(pendingInviteCode);
            sessionStorage.removeItem('campusdrive_pending_invite_code');
            await refreshAccount();
          } catch (inviteError) {
            setError(inviteError.message || 'Email confirmed, but the invite code could not be applied.');
            return;
          }
        }
        setConfirmationStatus('Email confirmed. Your account is now signed in.');
        window.history.replaceState({}, document.title, '/login');
      } else if (callback.code || window.location.hash.includes('access_token')) {
        setConfirmationStatus('Email confirmed. Sign in to continue.');
        window.history.replaceState({}, document.title, '/login');
      }
    };

    handleAuthCallback();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
      const pendingInviteCode = sessionStorage.getItem('campusdrive_pending_invite_code');
      if (pendingInviteCode) {
        await consumeTenantInviteCode(pendingInviteCode);
        sessionStorage.removeItem('campusdrive_pending_invite_code');
        await refreshAccount();
      }
      toast.success('Welcome back to CampusDrive!');
      navigate(location.state?.from || '/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-navy-950">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <Link to="/" className="inline-block">
            <Logo size="lg" showTagline />
          </Link>
        </div>

        <ConfigBanner />

        <div className="card p-6 sm:p-8">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Sign in to your vault</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Access your authorized ABES department or club workspace.
          </p>

          {error && (
            <div role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          )}
          {confirmationStatus && (
            <div role="status" className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              {confirmationStatus}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Email address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@abes.ac.in"
                  className="input-field pl-10"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Password</label>
                <Link to="/forgot-password" className="text-xs text-brand-500 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="input-field pl-10 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={submitting || !isConfigured} className="btn-primary w-full py-2.5">
              {submitting ? 'Signing in...' : 'Sign In'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
            New to CampusDrive?{' '}
            <Link to="/register" className="text-brand-500 font-semibold hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
