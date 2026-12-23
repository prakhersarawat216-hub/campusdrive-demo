import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  Cloud,
  Database,
  HardDrive,
  History,
  Link2,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { Logo } from '../components/Logo.jsx';
import { STUDENT_INFO } from '../config/variantConfig.js';
import { useTheme } from '../context/ThemeContext.jsx';
import { checkHealthEndpoint } from '../services/api.js';

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const [health, setHealth] = useState(null);

  useEffect(() => {
    checkHealthEndpoint().then(setHealth);
  }, []);

  const features = [
    {
      icon: Building2,
      title: 'Strict Multi-Tenancy',
      desc: 'Each ABES department and student club lives in an isolated PostgreSQL workspace enforced via Row Level Security (RLS).',
    },
    {
      icon: Cloud,
      title: 'Private Object Storage',
      desc: 'Files are stored in a private Supabase Storage bucket organized by tenant ID, accessed exclusively via short-lived signed URLs.',
    },
    {
      icon: HardDrive,
      title: 'Atomic Storage Quotas',
      desc: 'Row-locked PostgreSQL transactions (SELECT ... FOR UPDATE) prevent concurrent uploads from exceeding allocated storage quotas.',
    },
    {
      icon: History,
      title: 'Immutable Version History',
      desc: 'Upload new revisions without overwriting older files. Download or restore any earlier version with accurate storage accounting.',
    },
    {
      icon: Link2,
      title: 'Expiring Share Links',
      desc: '256-bit CSPRNG tokens hashed with SHA-256 in the database. Supports custom expiration, access limits, and instant revocation.',
    },
    {
      icon: Lock,
      title: 'Stateless REST API',
      desc: 'Supabase Edge Functions expose validated REST endpoints and a public /health check with zero server-side session state.',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-navy-950 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-navy-800 bg-white/80 dark:bg-navy-950/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Logo showTagline />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-navy-700 hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link to="/login" className="btn-secondary py-2 hidden sm:inline-flex">
              Sign In
            </Link>
            <Link to="/register" className="btn-primary py-2">
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(59,130,246,0.18),_transparent_60%)] pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-16 pb-20 lg:pt-24 lg:pb-24 relative">
          <div className="max-w-3xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-3.5 py-1 text-xs font-medium text-brand-600 dark:text-brand-300 mb-6">
              <ShieldCheck className="w-3.5 h-3.5" />
              {STUDENT_INFO.institution} · {STUDENT_INFO.subject}
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1] text-slate-900 dark:text-white">
              Secure Cloud File Vault for{' '}
              <span className="bg-gradient-to-r from-brand-500 to-sky-400 bg-clip-text text-transparent">
                Departments & Clubs
              </span>
            </h1>

            <p className="mt-6 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl mx-auto">
              CampusDrive is a production-grade, multi-tenant SaaS file-sharing platform engineered with React, Supabase Auth, PostgreSQL Row Level Security, private Object Storage, atomic quotas, version history, and expiring share links.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <Link to="/register" className="btn-primary px-6 py-3 text-base w-full sm:w-auto">
                Open Workspace Vault
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/login" className="btn-secondary px-6 py-3 text-base w-full sm:w-auto">
                Sign In to Existing Tenant
              </Link>
            </div>

            {/* Live Health Status Pill */}
            <div className="mt-8 inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Activity className="w-3.5 h-3.5" />
              <span>API Health Status:</span>
              {health?.ok ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-500">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Healthy ({health.latencyMs} ms)
                </span>
              ) : (
                <span className="font-medium text-amber-500">
                  {health?.data?.status === 'unconfigured' ? 'Awaiting Supabase .env config' : 'Not reachable yet'}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Architecture Highlight */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
        <div className="card p-6 sm:p-8 bg-gradient-to-br from-white to-slate-50 dark:from-navy-900 dark:to-navy-800/60">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-5 text-center">
            Cloud-Native Multi-Tenant Architecture
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-center text-center text-xs">
            {[
              { label: 'React + Vite UI', sub: 'Hosted on Vercel', icon: Cloud },
              { label: 'Supabase Auth', sub: 'JWT Session & RBAC', icon: Lock },
              { label: 'Edge Functions', sub: 'Stateless REST + /health', icon: Activity },
              { label: 'PostgreSQL + RLS', sub: 'Tenant Isolation & Quotas', icon: Database },
              { label: 'Object Storage', sub: 'Private Bucket + Signed URLs', icon: HardDrive },
            ].map((node) => (
              <div key={node.label} className="rounded-xl border border-slate-200 dark:border-navy-600 bg-white dark:bg-navy-900 p-4">
                <node.icon className="w-5 h-5 text-brand-500 mx-auto mb-2" />
                <p className="font-semibold text-slate-900 dark:text-white">{node.label}</p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">{node.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="text-center mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Built Around Real Cloud Concepts
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Zero-cost free-tier stack demonstrating SaaS, multi-tenancy, object storage, and cloud security.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="card p-6 hover:border-brand-500/40 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-brand-500/10 text-brand-500 flex items-center justify-center mb-4">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-navy-800 mt-14 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p>
            <strong className="text-slate-700 dark:text-slate-200">CampusDrive</strong> · {STUDENT_INFO.fullName} ({STUDENT_INFO.rollNumber}, {STUDENT_INFO.section})
          </p>
          <p>Problem Statement 3 · {STUDENT_INFO.subject} · {STUDENT_INFO.institution}</p>
        </div>
      </footer>
    </div>
  );
}
