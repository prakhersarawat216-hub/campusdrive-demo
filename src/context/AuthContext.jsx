import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [activeTenantId, setActiveTenantId] = useState(null);
  const [recoverySessionActive, setRecoverySessionActive] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadUserData = useCallback(async (authUser) => {
    if (!authUser || !supabase) {
      setProfile(null);
      setMemberships([]);
      setActiveTenantId(null);
      return;
    }

    const [{ data: profileData }, { data: membershipData }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', authUser.id).maybeSingle(),
      supabase
        .from('tenant_members')
        .select('id, tenant_id, role, joined_at, tenant:tenants(*)')
        .eq('user_id', authUser.id)
        .order('joined_at', { ascending: true }),
    ]);

    setProfile(profileData || null);
    const list = (membershipData || []).filter((m) => m.tenant);
    setMemberships(list);
    setActiveTenantId((prev) => {
      if (prev && list.some((m) => m.tenant_id === prev)) return prev;
      return list[0]?.tenant_id || null;
    });
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user || null);
      await loadUserData(data.session?.user || null);
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (!mounted) return;
      setRecoverySessionActive(event === 'PASSWORD_RECOVERY');
      setSession(newSession);
      setUser(newSession?.user || null);
      await loadUserData(newSession?.user || null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, [loadUserData]);

  const activeMembership = memberships.find((m) => m.tenant_id === activeTenantId) || memberships[0] || null;
  const activeTenant = activeMembership?.tenant || null;
  const isSuperAdmin = Boolean(profile?.is_super_admin);
  const isTenantAdmin = isSuperAdmin || activeMembership?.role === 'tenant_admin';

  // Only allow switching among tenants the user is ACTUALLY authorized in via tenant_members
  const selectAuthorizedTenant = (tenantId) => {
    if (memberships.some((m) => m.tenant_id === tenantId)) {
      setActiveTenantId(tenantId);
    }
  };

  const refreshAccount = async () => {
    if (user) await loadUserData(user);
  };

  const signIn = async (email, password) => {
    if (!supabase) throw new Error('Supabase is not configured. Add credentials to .env first.');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  };

  const signUp = async ({ email, password, fullName, rollNumber, section }) => {
    if (!supabase) throw new Error('Supabase is not configured. Add credentials to .env first.');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, roll_number: rollNumber, section },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    if (error) throw error;
    return data;
  };

  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setRecoverySessionActive(false);
    setProfile(null);
    setMemberships([]);
    setActiveTenantId(null);
  };

  const sendPasswordReset = async (email) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
  };

  const updatePassword = async (password) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { data, error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    return data;
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        memberships,
        activeMembership,
        activeTenant,
        activeTenantId: activeTenant?.id || null,
        recoverySessionActive,
        isSuperAdmin,
        isTenantAdmin,
        loading,
        isConfigured: isSupabaseConfigured,
        selectAuthorizedTenant,
        refreshAccount,
        signIn,
        signUp,
        signOut,
        sendPasswordReset,
        updatePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
