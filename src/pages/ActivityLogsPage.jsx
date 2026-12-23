import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { EmptyState } from '../components/EmptyState.jsx';
import { LoadingSkeleton } from '../components/LoadingSkeleton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchActivityLogs } from '../services/api.js';
import { formatDateTime, getFriendlyActionLabel } from '../utils/formatters.js';

export function ActivityLogsPage() {
  const { activeTenantId } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeTenantId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchActivityLogs(activeTenantId, 100)
      .then(setLogs)
      .finally(() => setLoading(false));
  }, [activeTenantId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Activity & Audit Logs</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Immutable, tenant-isolated log of uploads, versions, share links, deletions, and role updates.
        </p>
      </div>

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No activity recorded yet"
          description="Actions performed inside this tenant workspace will appear here automatically."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-navy-800/70 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-navy-700">
                <tr>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Details</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-navy-700/70">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-navy-800/40">
                    <td className="px-4 py-3">
                      <span className="badge bg-brand-500/10 text-brand-500">{getFriendlyActionLabel(log.action)}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {log.actor?.full_name || log.actor?.email || 'External / Public Share'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 font-mono max-w-xs truncate">
                      {log.details?.file_name || log.details?.email || JSON.stringify(log.details)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(log.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
