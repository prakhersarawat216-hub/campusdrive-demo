import { useState } from 'react';
import { Activity, CheckCircle2, Moon, Save, Sun, User } from 'lucide-react';
import { STUDENT_INFO, VARIANT_CONFIG } from '../config/variantConfig.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { checkHealthEndpoint, updateUserProfile } from '../services/api.js';

export function SettingsPage() {
  const { user, profile, activeTenant, refreshAccount } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const [form, setForm] = useState({
    full_name: profile?.full_name || '',
    roll_number: profile?.roll_number || '',
    section: profile?.section || '',
  });
  const [saving, setSaving] = useState(false);
  const [healthResult, setHealthResult] = useState(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await updateUserProfile(user.id, form);
      await refreshAccount();
      toast.success('Profile updated!');
    } catch (err) {
      toast.error(err.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleHealthCheck = async () => {
    setCheckingHealth(true);
    const res = await checkHealthEndpoint();
    setHealthResult(res);
    setCheckingHealth(false);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your profile, appearance, personal variant status, and live health check.
        </p>
      </div>

      {/* Profile */}
      <form onSubmit={handleSave} className="card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-brand-500" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Profile Information</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Email (read-only)</label>
            <input type="text" readOnly value={user?.email || ''} className="input-field opacity-70" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Full name</label>
            <input
              type="text"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Roll number</label>
            <input
              type="text"
              value={form.roll_number}
              onChange={(e) => setForm({ ...form, roll_number: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Section</label>
            <input
              type="text"
              value={form.section}
              onChange={(e) => setForm({ ...form, section: e.target.value })}
              className="input-field"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary">
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>

      {/* Theme */}
      <div className="card p-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Appearance</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Switch between professional Dark Navy and clean Light theme.
          </p>
        </div>
        <button type="button" onClick={toggleTheme} className="btn-secondary">
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
        </button>
      </div>

      {/* Assessment & Variant Info */}
      <div className="card p-6 space-y-3 text-xs">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Assessment & Variant Metadata</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-600 dark:text-slate-300">
          <p><strong>Student:</strong> {STUDENT_INFO.fullName}</p>
          <p><strong>Roll Number:</strong> {STUDENT_INFO.rollNumber} (last two: <strong>{STUDENT_INFO.lastTwoDigits}</strong>)</p>
          <p><strong>Section:</strong> {STUDENT_INFO.section}</p>
          <p><strong>Subject:</strong> {STUDENT_INFO.subject}</p>
          <p><strong>Active Tenant:</strong> {activeTenant?.name || 'None assigned'}</p>
          <p>
            <strong>Variant Verified:</strong>{' '}
            {activeTenant?.is_variant_verified || VARIANT_CONFIG.isVerified ? (
              <span className="text-emerald-500 font-semibold">Yes</span>
            ) : (
              <span className="text-amber-500 font-semibold">Pending official PDF formula</span>
            )}
          </p>
        </div>
      </div>

      {/* Live Health Check Probe */}
      <div className="card p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">REST Health Endpoint Check</h2>
          </div>
          <button type="button" onClick={handleHealthCheck} disabled={checkingHealth} className="btn-secondary">
            {checkingHealth ? 'Checking...' : 'Ping /health'}
          </button>
        </div>
        {healthResult && (
          <pre className="rounded-xl bg-slate-900 text-slate-100 p-4 text-xs overflow-x-auto">
            {JSON.stringify(healthResult, null, 2)}
          </pre>
        )}
        {healthResult?.ok && (
          <p className="text-xs text-emerald-500 inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            Public /health endpoint returned HTTP 200 in {healthResult.latencyMs} ms.
          </p>
        )}
      </div>
    </div>
  );
}
