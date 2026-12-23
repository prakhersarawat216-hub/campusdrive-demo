import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  stateSetters: [],
}));

vi.mock('react', () => ({
  createContext: () => ({ Provider: () => null }),
  useCallback: (callback) => callback,
  useContext: vi.fn(),
  useEffect: vi.fn(),
  useState: (initialValue) => {
    const setter = vi.fn();
    mocks.stateSetters.push(setter);
    return [initialValue, setter];
  },
}));

vi.mock('../src/lib/supabase.js', () => ({
  isSupabaseConfigured: false,
  supabase: { auth: { signOut: mocks.signOut } },
}));

import { AuthProvider } from '../src/context/AuthContext.jsx';

describe('AuthContext sign out', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.stateSetters.length = 0;
  });

  it('does not clear local auth state when Supabase sign out fails', async () => {
    const provider = AuthProvider({ children: null });
    const error = new Error('network unavailable');
    mocks.signOut.mockResolvedValue({ error });

    await expect(provider.props.value.signOut()).rejects.toBe(error);
    expect(mocks.stateSetters[2]).not.toHaveBeenCalled();
    expect(mocks.stateSetters[3]).not.toHaveBeenCalled();
    expect(mocks.stateSetters[4]).not.toHaveBeenCalled();
  });
});
