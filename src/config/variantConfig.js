/**
 * CampusDrive Student & Personal Variant Metadata
 * =====================================================================
 * Student details verified from user input.
 * Personal variant formulas depend on the official 25VA302 PDF table
 * for roll number ending in `38` — update numeric limits once verified!
 */

export const STUDENT_INFO = {
  fullName: 'Prakher Sarawat',
  rollNumber: '2500320100838',
  lastTwoDigits: 38,
  section: 'CSE25',
  institution: 'ABES Engineering College',
  subject: 'Fundamental Cloud Computing (25VA302)',
  problemStatement: 'Problem Statement 3 — CampusDrive (Multi-Tenant SaaS File Vault)',
};

const parsePositiveNumber = (raw) => {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : null;
};

export const VARIANT_CONFIG = {
  variantId: import.meta.env.VITE_VARIANT_ID || 'ROLL_ENDING_38_PENDING_PDF_FORMULA',
  defaultQuotaMb: parsePositiveNumber(import.meta.env.VITE_DEFAULT_QUOTA_MB),
  maxFileSizeMb: parsePositiveNumber(import.meta.env.VITE_MAX_FILE_SIZE_MB),
  maxTenants: parsePositiveNumber(import.meta.env.VITE_MAX_TENANTS),
  maxVersionsPerFile: parsePositiveNumber(import.meta.env.VITE_MAX_VERSIONS_PER_FILE),
  defaultShareExpiryHours: parsePositiveNumber(import.meta.env.VITE_DEFAULT_SHARE_EXPIRY_HOURS) ?? 24,
  isVerified:
    Boolean(import.meta.env.VITE_VARIANT_ID) &&
    !String(import.meta.env.VITE_VARIANT_ID).includes('PENDING') &&
    !String(import.meta.env.VITE_VARIANT_ID).includes('UNVERIFIED') &&
    parsePositiveNumber(import.meta.env.VITE_DEFAULT_QUOTA_MB) !== null &&
    parsePositiveNumber(import.meta.env.VITE_MAX_FILE_SIZE_MB) !== null,
};

export const STORAGE_BUCKET = 'campusdrive-files';

export const FILE_CATEGORIES = [
  'General',
  'Lecture Notes',
  'Lab Manuals',
  'Assignments',
  'Presentations',
  'Datasets',
  'Images',
  'Reports',
  'Code Archives',
  'Club Assets',
];

export const DEFAULT_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/zip',
];

export const SHARE_EXPIRY_OPTIONS = [
  { label: '1 hour', hours: 1 },
  { label: '6 hours', hours: 6 },
  { label: '24 hours (1 day)', hours: 24 },
  { label: '72 hours (3 days)', hours: 72 },
  { label: '168 hours (7 days)', hours: 168 },
  { label: '720 hours (30 days)', hours: 720 },
];
