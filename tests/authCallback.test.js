import { describe, expect, it } from 'vitest';
import { readAuthCallback } from '../src/utils/authCallback.js';

describe('authentication callback parsing', () => {
  it('reads a PKCE confirmation code', () => {
    expect(readAuthCallback({ search: '?code=confirmation-code', hash: '' })).toMatchObject({
      errorCode: '',
      errorDescription: '',
      code: 'confirmation-code',
    });
  });

  it('reads an error returned by Supabase', () => {
    expect(readAuthCallback({
      search: '?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid',
      hash: '',
    })).toMatchObject({
      errorCode: 'otp_expired',
      errorDescription: 'Email link is invalid',
      code: '',
    });
  });

  it('reads an error from URL fragment parameters', () => {
    expect(readAuthCallback({
      search: '',
      hash: '#error=access_denied&error_description=Token+expired',
    })).toMatchObject({
      errorCode: '',
      errorDescription: 'Token expired',
      code: '',
    });
  });
});
