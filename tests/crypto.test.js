import { describe, expect, it } from 'vitest';
import { generateShareToken, sha256Hex } from '../src/utils/crypto.js';

describe('cryptographic share token helpers', () => {
  it('generates prefixed 256-bit hex tokens that are unique', () => {
    const t1 = generateShareToken();
    const t2 = generateShareToken();
    expect(t1).toMatch(/^cd_[a-f0-9]{64}$/);
    expect(t2).toMatch(/^cd_[a-f0-9]{64}$/);
    expect(t1).not.toBe(t2);
  });

  it('produces deterministic SHA-256 hex digests matching standard vector', async () => {
    const hash = await sha256Hex('abc');
    expect(hash).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('hashes raw share tokens so plaintext secrets need not be stored', async () => {
    const token = generateShareToken();
    const digest = await sha256Hex(token);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toBe(token);
  });
});
