export function formatBytes(bytes) {
  const num = Number(bytes || 0);
  if (num === 0) return '0 B';
  if (num < 0) return '0 B';
  const k = 1024;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(num) / Math.log(k)), units.length - 1);
  const value = num / Math.pow(k, i);
  return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[i]}`;
}

export function formatDate(dateString) {
  if (!dateString) return '—';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateString) {
  if (!dateString) return '—';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(dateString) {
  if (!dateString) return '—';
  const d = new Date(dateString);
  const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

  if (abs < 60) return rtf.format(diffSec, 'second');
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
  return rtf.format(Math.round(diffSec / 86400), 'day');
}

export function getFileExtension(fileName = '') {
  const parts = String(fileName).split('.');
  return parts.length > 1 ? parts.pop().toUpperCase().slice(0, 6) : 'FILE';
}

export function getShareLinkStatus(link) {
  if (!link) return { label: 'Unknown', tone: 'slate' };
  if (link.revoked_at) return { label: 'Revoked', tone: 'red' };
  if (new Date(link.expires_at).getTime() <= Date.now()) return { label: 'Expired', tone: 'amber' };
  if (link.max_accesses !== null && link.max_accesses !== undefined && link.access_count >= link.max_accesses) {
    return { label: 'Limit reached', tone: 'amber' };
  }
  return { label: 'Active', tone: 'emerald' };
}

export function getFriendlyActionLabel(action = '') {
  const map = {
    'file.uploaded': 'Uploaded file',
    'file.renamed': 'Renamed file',
    'file.deleted': 'Deleted file',
    'file.version_uploaded': 'Uploaded new version',
    'file.version_restored': 'Restored version',
    'file.downloaded': 'Downloaded file',
    'share.created': 'Created share link',
    'share.revoked': 'Revoked share link',
    'share.accessed': 'Accessed via share link',
    'member.joined': 'Joined workspace',
    'member.role_updated': 'Updated member role',
    'member.removed': 'Removed member',
  };
  return map[action] || action.replace(/\./g, ' ');
}
