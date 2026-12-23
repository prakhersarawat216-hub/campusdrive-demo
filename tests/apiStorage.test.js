import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  getSession: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock('../src/lib/supabase.js', () => ({
  functionsBaseUrl: 'https://campusdrive.test/functions/v1',
  isSupabaseConfigured: true,
  supabase: {
    rpc: mocks.rpc,
    auth: { getSession: mocks.getSession },
    storage: {
      from: () => ({ upload: mocks.upload, remove: mocks.remove }),
    },
  },
}));

vi.mock('../src/utils/crypto.js', () => ({
  computeFileSha256: vi.fn().mockResolvedValue('sha256'),
  generateShareToken: vi.fn(),
  sha256Hex: vi.fn(),
}));

import { deleteFileWithStorage, uploadNewFile } from '../src/services/api.js';

describe('storage cleanup failures', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({
      data: { session: { access_token: 'test-session-token' } },
      error: null,
    });
    vi.stubGlobal('fetch', mocks.fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('deletes through the authenticated API and returns the accounting result', async () => {
    const deleted = { deleted_file_id: 'file-id', reclaimed_bytes: 42 };
    mocks.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ deleted }),
    });

    await expect(deleteFileWithStorage('file-id')).resolves.toEqual(deleted);
    expect(mocks.fetch).toHaveBeenCalledWith(
      'https://campusdrive.test/functions/v1/api/files/file-id',
      {
        method: 'DELETE',
        headers: { Authorization: 'Bearer test-session-token' },
      },
    );
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it('reports failed cleanup after the file metadata was deleted', async () => {
    mocks.fetch.mockResolvedValue({
      ok: false,
      status: 500,
      json: vi.fn().mockResolvedValue({
        error: {
          code: 'STORAGE_CLEANUP_FAILED',
          message: 'File metadata was deleted, but storage cleanup failed.',
        },
      }),
    });

    await expect(deleteFileWithStorage('file-id')).rejects.toMatchObject({
      code: 'STORAGE_CLEANUP_FAILED',
      message: expect.stringContaining('File metadata was deleted'),
    });
  });

  it('requires a live session before requesting file deletion', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });

    await expect(deleteFileWithStorage('file-id')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('reports failed rollback when metadata commit fails after upload', async () => {
    mocks.upload.mockResolvedValue({ error: null });
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('quota exceeded') });
    mocks.remove.mockResolvedValue({ error: new Error('storage unavailable') });

    await expect(
      uploadNewFile({
        tenantId: 'tenant-id',
        file: { name: 'report.txt', type: 'text/plain', size: 10 },
      }),
    ).rejects.toMatchObject({
      code: 'STORAGE_CLEANUP_FAILED',
      message: expect.stringContaining('quota exceeded'),
    });
  });
});
