import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Building2, Lock, Mail, User } from 'lucide-react';
import { Logo } from '../components/Logo.jsx';
import { ConfigBanner } from '../components/ConfigBanner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { assignInitialTenant, consumeTenantInviteCode, listPublicTenants } from '../services/api.js';
import { isStrongEnoughPassword, isValidEmail } from '../utils/validation.js';

export function RegisterPage() {
  const { signUp, refreshAccount, isConfigured } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [tenants, setTenants] = useState([]);
  const [form, setForm] = useState({
    fullName: '',
    rollNumber: '',
    section: '',
    email: '',
    password: '',
    tenantId: '',
    inviteCode: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [tenantError, setTenantError] = useState('');
  const [confirmationSent, setConfirmationSent] = useState(false);

  useEffect(() => {
    if (!isConfigured) return;
    let active = true;

    listPublicTenants()
      .then((list) => {
        if (!active) return;
        setTenants(list);
        setTenantError('');
        if (list.length > 0) setForm((prev) => ({ ...prev, tenantId: prev.tenantId || list[0].id }));
      })
      .catch((err) => {
        if (active) setTenantError(err.message || 'Could not load available workspaces.');
      });

    return () => {
      active = false;
    };
  }, [isConfigured]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!isValidEmail(form.email)) return setError('Please enter a valid email address.');
    if (!isStrongEnoughPassword(form.password)) return setError('Password must be at least 8 characters long.');

    setSubmitting(true);
    try {
      const result = await signUp({
        email: form.email.trim(),
        password: form.password,
        fullName: form.fullName.trim(),
        rollNumber: form.rollNumber.trim(),
        section: form.section.trim(),
      });

      if (result.session && form.tenantId) {
        if (form.inviteCode.trim()) {
          await consumeTenantInviteCode(form.inviteCode);
        } else {
          await assignInitialTenant(form.tenantId);
        }
        await refreshAccount();
        toast.success(form.inviteCode.trim() ? 'Account created and invite code applied!' : 'Account created and workspace assigned!');
        navigate('/dashboard');
      } else {
        if (form.inviteCode.trim()) {
          sessionStorage.setItem('campusdrive_pending_invite_code', form.inviteCode.trim());
        }
        setConfirmationSent(true);
        toast.success('Account created! Check your email to confirm before signing in.');
      }
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-navy-950">
      <div className="w-full max-w-lg">
        <div className="text-center mb-6">
          <Link to="/" className="inline-block">
            <Logo size="lg" showTagline />
          </Link>
        </div>

        <ConfigBanner />

        <div className="card p-6 sm:p-8">
          {confirmationSent ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
                <Mail className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Confirm your email</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                We sent a verification link to <strong>{form.email}</strong>. Once verified, sign in to select your authorized workspace.
              </p>
              <Link to="/login" className="btn-primary inline-flex">
                Go to Sign In
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">Create your CampusDrive account</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Join your authorized department or club workspace (enforced by PostgreSQL RLS).
              </p>

              {tenantError && (
                <div role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300">
                  {tenantError}
                </div>
              )}

              {error && (
                <div role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Full name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="Prakher Sarawat"
                      className="input-field pl-10"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Roll number</label>
                    <input
                      type="text"
                      value={form.rollNumber}
                      onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
                      placeholder="2500320100838"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Section</label>
                    <input
                      type="text"
                      value={form.section}
                      onChange={(e) => setForm({ ...form, section: e.target.value })}
                      placeholder="CSE25"
                      className="input-field"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Email address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="you@abes.ac.in"
                      className="input-field pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      placeholder="Minimum 8 characters"
                      className="input-field pl-10"
                    />
                  </div>
                </div>

                {tenants.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Initial Department / Club
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-brand-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <select
                        value={form.tenantId}
                        onChange={(e) => setForm({ ...form, tenantId: e.target.value })}
                        className="input-field pl-10"
                      >
                        {tenants.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.type})
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      You cannot switch tenants later without admin approval (enforced server-side).
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Invite code (optional)
                  </label>
                  <input
                    type="text"
                    value={form.inviteCode}
                    onChange={(e) => setForm({ ...form, inviteCode: e.target.value.trim().toUpperCase() })}
                    placeholder="Enter workspace invite code"
                    className="input-field"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    If supplied, the code determines the workspace and role instead of initial tenant selection.
                  </p>
                </div>

                <button type="submit" disabled={submitting || !isConfigured} className="btn-primary w-full py-2.5">
                  {submitting ? 'Creating account...' : 'Create Account'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Already have an account?{' '}
                <Link to="/login" className="text-brand-500 font-semibold hover:underline">
                  Sign in
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
