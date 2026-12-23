import { formatBytes } from '../utils/formatters.js';
import { calculateQuotaMetrics } from '../utils/validation.js';

export function QuotaBar({ usedBytes = 0, quotaBytes = 0, showDetails = true, compact = false }) {
  const { remainingBytes, usagePercent, status } = calculateQuotaMetrics(usedBytes, quotaBytes);

  const barColor =
    status === 'critical'
      ? 'bg-red-500'
      : status === 'warning'
        ? 'bg-amber-500'
        : 'bg-gradient-to-r from-brand-500 to-sky-400';

  return (
    <div className="w-full">
      {showDetails && (
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {formatBytes(usedBytes)} <span className="text-slate-400">/ {formatBytes(quotaBytes)}</span>
          </span>
          <span
            className={`font-semibold ${
              status === 'critical'
                ? 'text-red-500'
                : status === 'warning'
                  ? 'text-amber-500'
                  : 'text-brand-500'
            }`}
          >
            {usagePercent}%
          </span>
        </div>
      )}
      <div className={`w-full rounded-full bg-slate-200 dark:bg-navy-800 overflow-hidden ${compact ? 'h-1.5' : 'h-2.5'}`}>
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${Math.max(usagePercent > 0 ? 2 : 0, usagePercent)}%` }}
        />
      </div>
      {showDetails && (
        <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          {formatBytes(remainingBytes)} remaining in workspace quota
        </p>
      )}
    </div>
  );
}
