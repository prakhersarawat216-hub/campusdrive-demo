export function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Generates a cryptographically strong random share token (256 bits of entropy).
 * Only its SHA-256 hash is stored in PostgreSQL — the raw token is shown ONCE.
 */
export function generateShareToken(cryptoApi = globalThis.crypto) {
  const bytes = new Uint8Array(32);
  cryptoApi.getRandomValues(bytes);
  return `cd_${bytesToHex(bytes)}`;
}

export async function sha256Hex(input, cryptoApi = globalThis.crypto) {
  const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const digest = await cryptoApi.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function computeFileSha256(file) {
  if (!file || typeof file.arrayBuffer !== 'function' || !globalThis.crypto?.subtle) {
    return null;
  }
  const buffer = await file.arrayBuffer();
  return sha256Hex(buffer);
}
