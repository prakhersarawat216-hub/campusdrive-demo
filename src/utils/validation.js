import { DEFAULT_ALLOWED_MIME_TYPES } from '../config/variantConfig.js';

export function sanitizeFileName(name) {
  const cleaned = String(name || '')
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'untitled_file').slice(0, 180);
}

/**
 * Validates file upload BEFORE hitting network (fast UX).
 * IMPORTANT: The exact same rules are ALWAYS re-enforced server-side inside
 * PostgreSQL RPCs (`commit_new_file` / `commit_file_version`) with row locks.
 */
export function validateFileUpload({
  file,
  quotaBytes,
  usedBytes,
  maxFileSizeBytes,
  allowedMimeTypes = DEFAULT_ALLOWED_MIME_TYPES,
}) {
  const errors = [];

  if (!file) {
    return { valid: false, errors: ['Please select a file to upload.'] };
  }

  if (file.size <= 0) {
    errors.push('Empty (0-byte) files are not allowed.');
  }

  const mimeType = file.type || 'application/octet-stream';
  if (Array.isArray(allowedMimeTypes) && allowedMimeTypes.length > 0 && !allowedMimeTypes.includes(mimeType)) {
    errors.push(`File type "${mimeType}" is not permitted in this workspace.`);
  }

  if (typeof maxFileSizeBytes === 'number' && maxFileSizeBytes > 0 && file.size > maxFileSizeBytes) {
    errors.push(`File exceeds the maximum allowed file size for this workspace.`);
  }

  if (typeof quotaBytes === 'number' && quotaBytes > 0 && typeof usedBytes === 'number') {
    const remaining = Math.max(0, quotaBytes - usedBytes);
    if (file.size > remaining) {
      errors.push('Upload rejected: insufficient remaining storage quota.');
    }
  }

  return { valid: errors.length === 0, errors };
}

export function calculateQuotaMetrics(usedBytes = 0, quotaBytes = 0) {
  const safeUsed = Math.max(0, Number(usedBytes || 0));
  const safeQuota = Math.max(0, Number(quotaBytes || 0));
  const remainingBytes = Math.max(0, safeQuota - safeUsed);
  const usagePercent = safeQuota > 0 ? Math.min(100, Number(((safeUsed / safeQuota) * 100).toFixed(1))) : 0;
  const status = usagePercent >= 90 ? 'critical' : usagePercent >= 75 ? 'warning' : 'healthy';

  return { usedBytes: safeUsed, quotaBytes: safeQuota, remainingBytes, usagePercent, status };
}

export function isValidEmail(email = '') {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
}

export function isStrongEnoughPassword(password = '') {
  return typeof password === 'string' && password.length >= 8;
}

export function isShareLinkUsable(link, nowMs = Date.now()) {
  if (!link) return { usable: false, reason: 'NOT_FOUND' };
  if (link.revoked_at) return { usable: false, reason: 'REVOKED' };
  if (new Date(link.expires_at).getTime() <= nowMs) return { usable: false, reason: 'EXPIRED' };
  if (link.max_accesses !== null && link.max_accesses !== undefined && link.access_count >= link.max_accesses) {
    return { usable: false, reason: 'LIMIT_REACHED' };
  }
  return { usable: true, reason: 'ACTIVE' };
}
