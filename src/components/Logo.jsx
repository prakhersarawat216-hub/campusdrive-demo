export function Logo({ size = 'md', showTagline = false }) {
  const iconSize = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconSize} rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 flex items-center justify-center shadow-lg shadow-brand-600/25 shrink-0`}
      >
        <svg viewBox="0 0 64 64" fill="none" className="w-6 h-6">
          <path
            d="M14 40c0-5.5 4.4-10 9.9-10 .66 0 1.3.07 1.92.19C27.28 24.98 32.04 21.2 37.7 21.2c6.8 0 12.3 5.5 12.3 12.3 0 .59-.04 1.18-.13 1.75C52.7 36.5 54.6 39.3 54.6 42.6 54.6 46.9 51.1 50.4 46.8 50.4H20.1C16.7 50.4 14 47.7 14 44.3V40z"
            fill="white"
            fillOpacity="0.96"
          />
          <rect x="28" y="34" width="11" height="9.5" rx="2.2" fill="#1e3a8a" />
          <path d="M30.8 34v-2.2a2.7 2.7 0 0 1 5.4 0V34" stroke="#1e3a8a" strokeWidth="2.3" strokeLinecap="round" />
        </svg>
      </div>
      <div className="leading-tight">
        <span className={`${textSize} font-bold tracking-tight text-slate-900 dark:text-white`}>
          Campus<span className="text-brand-500">Drive</span>
        </span>
        {showTagline && (
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            ABES Multi-Tenant Vault
          </p>
        )}
      </div>
    </div>
  );
}
