import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Building2,
  FolderOpen,
  HardDrive,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Share2,
  Shield,
  Sun,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo.jsx';
import { ConfigBanner } from '../components/ConfigBanner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export function AppLayout() {
  const { profile, user, memberships, activeTenant, activeMembership, isSuperAdmin, selectAuthorizedTenant, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/files', label: 'My Files', icon: FolderOpen },
    { to: '/upload', label: 'Upload File', icon: Upload },
    { to: '/shared', label: 'Shared Links', icon: Share2 },
    { to: '/versions', label: 'Version History', icon: History },
    { to: '/storage', label: 'Storage Usage', icon: HardDrive },
    { to: '/members', label: 'Members & Dept', icon: Users },
    { to: '/activity', label: 'Activity Logs', icon: Activity },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  if (isSuperAdmin) {
    navItems.push({ to: '/admin', label: 'Admin Panel', icon: Shield });
  }

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.info('Signed out securely.');
      navigate('/login');
    } catch (err) {
      toast.error(err.message || 'Could not sign out. Please try again.');
    }
  };

  const roleBadge = isSuperAdmin
    ? 'Super Admin'
    : activeMembership?.role === 'tenant_admin'
      ? 'Tenant Admin'
      : 'Member';

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-5 flex items-center justify-between">
        <Link to="/dashboard" onClick={() => setSidebarOpen(false)}>
          <Logo size="sm" showTagline />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden text-slate-400 hover:text-slate-600 dark:hover:text-white"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Authorized Tenant Selector (shows ONLY memberships granted by DB) */}
      <div className="px-4 mb-4">
        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 px-1">
          Authorized Workspace
        </label>
        {memberships.length > 0 ? (
          <div className="relative">
            <Building2 className="w-4 h-4 text-brand-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={activeTenant?.id || ''}
              onChange={(e) => selectAuthorizedTenant(e.target.value)}
              disabled={memberships.length === 1}
              className="w-full rounded-xl bg-slate-100 dark:bg-navy-800 border border-slate-200 dark:border-navy-600 pl-9 pr-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-90"
            >
              {memberships.map((m) => (
                <option key={m.tenant_id} value={m.tenant_id}>
                  {m.tenant.name} ({m.tenant.type})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-700 dark:text-amber-300">
            No workspace assigned yet.
          </div>
        )}
      </div>

      <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/30'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800 hover:text-slate-900 dark:hover:text-white'
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-slate-200 dark:border-navy-700/80 space-y-3">
        <div className="flex items-center gap-2.5 px-1">
          <div className="w-8 h-8 rounded-full bg-brand-600/20 text-brand-500 font-semibold text-xs flex items-center justify-center shrink-0">
            {(profile?.full_name || user?.email || 'U').slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {profile?.full_name || user?.email}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{roleBadge}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="w-full btn-secondary py-2 text-xs"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-navy-950">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-white dark:bg-navy-900 border-r border-slate-200 dark:border-navy-700/80 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[82vw] bg-white dark:bg-navy-900 h-full shadow-2xl z-10">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 flex items-center justify-between gap-4 bg-white/85 dark:bg-navy-900/85 backdrop-blur-md border-b border-slate-200 dark:border-navy-700/80">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {activeTenant ? `${activeTenant.name} · Isolated Tenant Vault` : 'CampusDrive'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex badge bg-brand-500/10 text-brand-600 dark:text-brand-300 border border-brand-500/20">
              {roleBadge}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-navy-700 bg-slate-100 dark:bg-navy-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link to="/upload" className="btn-primary py-2 px-3 text-xs hidden sm:inline-flex">
              <Upload className="w-3.5 h-3.5" />
              Upload
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <ConfigBanner />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
