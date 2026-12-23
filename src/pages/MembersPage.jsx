import { useCallback, useEffect, useState } from 'react';
import { Building2, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import { LoadingSkeleton } from '../components/LoadingSkeleton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import {
  addTenantMemberByEmail,
  createTenantInviteCode,
  fetchTenantInviteCodes,
  fetchTenantMembers,
  removeTenantMember,
  revokeTenantInviteCode,
} from '../services/api.js';
import { formatDate } from '../utils/formatters.js';

export function MembersPage() {
  const { activeTenant, activeTenantId, isTenantAdmin, user } = useAuth();
  const { toast } = useToast();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [adding, setAdding] = useState(false);
  const [inviteCodes, setInviteCodes] = useState([]);
  const [inviteRole, setInviteRole] = useState('member');
  const [inviteExpiryHours, setInviteExpiryHours] = useState(168);
  const [inviteMaxUses, setInviteMaxUses] = useState(1);
  const [creatingInvite, setCreatingInvite] = useState(false);

  const loadMembers = useCallback(async () => {
    if (!activeTenantId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchTenantMembers(activeTenantId);
      setMembers(data);
      if (isTenantAdmin) {
        try {
          setInviteCodes(await fetchTenantInviteCodes(activeTenantId));
        } catch {
          setInviteCodes([]);
        }
      }
    } catch (err) {
      toast.error(err.message || 'Could not load members.');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, isTenantAdmin, toast]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setAdding(true);
    try {
      await addTenantMemberByEmail(activeTenantId, email.trim(), role);
      toast.success(`Added/updated ${email.trim()} as ${role}.`);
      setEmail('');
      loadMembers();
    } catch (err) {
      toast.error(err.message || 'Failed to add member.');
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (member) => {
    try {
      await removeTenantMember(member.id);
      toast.success('Member removed from workspace.');
      loadMembers();
    } catch (err) {
      toast.error(err.message || 'Failed to remove member.');
    }
  };

  const handleCreateInvite = async (e) => {
    e.preventDefault();
    setCreatingInvite(true);
    try {
      const result = await createTenantInviteCode(
        activeTenantId,
        inviteRole,
        Number(inviteExpiryHours),
        Number(inviteMaxUses),
      );
      toast.success(`Invite code created: ${result.code}`);
      await loadMembers();
    } catch (err) {
      toast.error(err.message || 'Failed to create invite code.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (invite) => {
    try {
      await revokeTenantInviteCode(invite.id);
      toast.success('Invite code revoked.');
      await loadMembers();
    } catch (err) {
      toast.error(err.message || 'Failed to revoke invite code.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Members & Department</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Role-based access control within <strong>{activeTenant?.name || 'your tenant'}</strong>.
        </p>
      </div>

      {activeTenant && (
        <div className="card p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-brand-500/15 text-brand-500 flex items-center justify-center shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{activeTenant.name}</h2>
              <span className="badge bg-brand-500/10 text-brand-500 capitalize">{activeTenant.type}</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{activeTenant.description}</p>
          </div>
        </div>
      )}

      {isTenantAdmin && (
        <form onSubmit={handleInvite} className="card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-brand-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Add Registered User to Tenant</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="registered.student@abes.ac.in"
              className="input-field md:col-span-2"
            />
            <select value={role} onChange={(e) => setRole(e.target.value)} className="input-field">
              <option value="member">Member</option>
              <option value="tenant_admin">Tenant Admin</option>
            </select>
            <button type="submit" disabled={adding} className="btn-primary">
              {adding ? 'Adding...' : 'Assign Role'}
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Only Tenant Admins and Super Admins can modify tenant membership (enforced via RLS & RPC).
          </p>
        </form>
      )}

      {isTenantAdmin && (
        <div className="card p-5 space-y-4">
          <form onSubmit={handleCreateInvite} className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Create Invite Code</h3>
              <p className="text-xs text-slate-500">Share a one-time or limited-use code with a registered user.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="input-field"
              >
                <option value="member">Member</option>
                <option value="tenant_admin">Tenant Admin</option>
              </select>
              <select
                value={inviteExpiryHours}
                onChange={(e) => setInviteExpiryHours(e.target.value)}
                className="input-field"
              >
                <option value={24}>24 hours</option>
                <option value={168}>7 days</option>
                <option value={720}>30 days</option>
              </select>
              <input
                type="number"
                min={1}
                max={1000}
                value={inviteMaxUses}
                onChange={(e) => setInviteMaxUses(e.target.value)}
                className="input-field"
                aria-label="Maximum invite uses"
              />
              <button type="submit" disabled={creatingInvite} className="btn-primary">
                {creatingInvite ? 'Creating...' : 'Create Code'}
              </button>
            </div>
          </form>

          {inviteCodes.length > 0 && (
            <div className="divide-y divide-slate-200 dark:divide-navy-700 border-t border-slate-200 dark:border-navy-700">
              {inviteCodes.map((invite) => (
                <div key={invite.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <code className="text-sm font-bold text-brand-500">{invite.code}</code>
                    <p className="text-xs text-slate-500">
                      {invite.role} · {invite.use_count}/{invite.max_uses} uses
                      {invite.revoked_at ? ' · Revoked' : ''}
                    </p>
                  </div>
                  {!invite.revoked_at && (
                    <button
                      type="button"
                      onClick={() => handleRevokeInvite(invite)}
                      className="text-xs text-red-500 hover:underline"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-navy-700 flex items-center gap-2">
            <Users className="w-4 h-4 text-brand-500" />
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              Authorized Members ({members.length})
            </span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-navy-700/70">
            {members.map((m) => (
              <div key={m.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {m.profile?.full_name || m.profile?.email || 'Member'}
                    </p>
                    <span
                      className={`badge ${
                        m.role === 'tenant_admin'
                          ? 'bg-indigo-500/15 text-indigo-400'
                          : 'bg-slate-200 dark:bg-navy-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {m.role === 'tenant_admin' && <Shield className="w-3 h-3" />}
                      {m.role === 'tenant_admin' ? 'Tenant Admin' : 'Member'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">
                    {m.profile?.email}
                    {m.profile?.roll_number ? ` · ${m.profile.roll_number}` : ''}
                    {m.profile?.section ? ` (${m.profile.section})` : ''} · Joined {formatDate(m.joined_at)}
                  </p>
                </div>
                {isTenantAdmin && m.user_id !== user?.id && (
                  <button
                    type="button"
                    onClick={() => handleRemove(m)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                    title="Remove member"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
