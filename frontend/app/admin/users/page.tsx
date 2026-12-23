'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Copy,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { AdminTenant, AdminUser } from '@/lib/api';
import {
  adminCreateUser,
  adminCreateUserApiKey,
  adminListTenants,
  adminListUsers,
  adminRevokeUserApiKey,
  adminUpdateUser,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatRelativeDate } from '@/lib/format';
import { useToast } from '@/components/ui/ToastProvider';

export default function AdminUsersPage() {
  const { token, userId: currentUserId } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [tenants, setTenants] = useState<AdminTenant[]>([]);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [role, setRole] = useState<'member' | 'admin'>('member');
  const [creating, setCreating] = useState(false);

  const [revealedKey, setRevealedKey] = useState<{ email: string; key: string } | null>(null);
  const [query, setQuery] = useState('');
  const [filterTenant, setFilterTenant] = useState('all');

  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editTenantId, setEditTenantId] = useState('');
  const [editRole, setEditRole] = useState<'member' | 'admin'>('member');
  const [editStatus, setEditStatus] = useState<'active' | 'disabled'>('active');
  const [editPassword, setEditPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [uRes, tRes] = await Promise.all([adminListUsers(token), adminListTenants(token)]);
      setUsers(uRes.items);
      setTenants(tRes.items);
      if (!tenantId && tRes.items[0]) setTenantId(tRes.items[0].id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [token, tenantId, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !tenantId) return;
    setCreating(true);
    try {
      await adminCreateUser(token, {
        email: email.trim(),
        password,
        name: name.trim() || undefined,
        tenantId,
        role,
      });
      setEmail('');
      setPassword('');
      setName('');
      toast.success('User account created');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to create user');
    } finally {
      setCreating(false);
    }
  }

  async function toggleUserStatus(u: AdminUser) {
    if (!token) return;
    const next = u.status === 'active' ? 'disabled' : 'active';
    try {
      await adminUpdateUser(token, u.id, { status: next });
      toast.success(`${u.email} is now ${next}`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Update failed');
    }
  }

  async function toggleUserRole(u: AdminUser) {
    if (!token) return;
    const next = u.role === 'admin' ? 'member' : 'admin';
    try {
      await adminUpdateUser(token, u.id, { role: next });
      toast.success(`${u.email} role changed to ${next}`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Role change failed');
    }
  }

  async function issueKey(u: AdminUser) {
    if (!token) return;
    try {
      const res = await adminCreateUserApiKey(token, u.id);
      setRevealedKey({ email: u.email, key: res.apiKey });
      toast.success(`API key issued for ${u.email}`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to issue key');
    }
  }

  async function revokeKey(u: AdminUser) {
    if (!token) return;
    try {
      await adminRevokeUserApiKey(token, u.id);
      toast.success(`API key revoked for ${u.email}`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to revoke key');
    }
  }

  function openEdit(u: AdminUser) {
    setEditing(u);
    setEditName(u.name ?? '');
    setEditTenantId(u.tenantId);
    setEditRole(u.role);
    setEditStatus(u.status);
    setEditPassword('');
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !editing) return;
    setSavingEdit(true);
    try {
      const body: Parameters<typeof adminUpdateUser>[2] = {
        name: editName.trim(),
        tenantId: editTenantId,
      };
      if (editing.id !== currentUserId) {
        body.role = editRole;
        body.status = editStatus;
      }
      if (editPassword.trim()) {
        body.password = editPassword.trim();
      }
      await adminUpdateUser(token, editing.id, body);
      toast.success(`Updated ${editing.email}`);
      setEditing(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to update account');
    } finally {
      setSavingEdit(false);
    }
  }

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (filterTenant !== 'all' && u.tenantId !== filterTenant) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        (u.name && u.name.toLowerCase().includes(q)) ||
        (u.tenantName && u.tenantName.toLowerCase().includes(q))
      );
    });
  }, [users, query, filterTenant]);

  return (
    <div className="dashboard-page">
      <header className="page-header-row">
        <div>
          <h1>Users &amp; API keys</h1>
          <p className="muted">
            Provision user accounts under an organization and manage their <code className="inline-code">X-Api-Key</code> credentials.
          </p>
        </div>
        <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden />
          Refresh
        </button>
      </header>

      {revealedKey && (
        <div className="api-key-reveal">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="row" style={{ fontSize: '0.85rem', fontWeight: 600 }}>
              <ShieldAlert size={15} aria-hidden />
              New API key for {revealedKey.email} — copy now (shown once)
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRevealedKey(null)}>
              Dismiss
            </button>
          </div>
          <pre className="api-key-pre">{revealedKey.key}</pre>
          <div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                void navigator.clipboard.writeText(revealedKey.key);
                toast.success('API key copied');
              }}
            >
              <Copy size={13} aria-hidden />
              Copy key
            </button>
          </div>
        </div>
      )}

      <form className="panel dev-card" onSubmit={handleCreateUser}>
        <div className="dev-card-head">
          <div className="row">
            <UserPlus size={18} className="scope-folder-icon" aria-hidden />
            <h2>Create user account</h2>
          </div>
        </div>
        <div className="stats-grid">
          <div className="field-group">
            <label htmlFor="u-email">Email</label>
            <input
              id="u-email"
              type="email"
              placeholder="user@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field-group">
            <label htmlFor="u-pw">Password (min 8 chars)</label>
            <input
              id="u-pw"
              type="password"
              placeholder="••••••••"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="field-group">
            <label htmlFor="u-name">Name (optional)</label>
            <input
              id="u-name"
              type="text"
              placeholder="Jane Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="field-group">
            <label htmlFor="u-tenant">Organization (Tenant)</label>
            <select
              id="u-tenant"
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              required
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.status})
                </option>
              ))}
            </select>
          </div>
          <div className="field-group">
            <label htmlFor="u-role">Role</label>
            <select
              id="u-role"
              value={role}
              onChange={(e) => setRole(e.target.value as 'member' | 'admin')}
            >
              <option value="member">member</option>
              <option value="admin">admin</option>
            </select>
          </div>
        </div>
        <div>
          <button type="submit" className="btn btn-primary" disabled={creating || !tenantId}>
            <Plus size={15} aria-hidden />
            {creating ? 'Creating…' : 'Create user'}
          </button>
        </div>
      </form>

      <div className="explorer-toolbar panel">
        <div className="search-field">
          <Search size={15} className="search-icon" aria-hidden />
          <input
            type="search"
            placeholder="Search accounts by email, name, or tenant…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search accounts"
          />
        </div>
        <label className="select-wrap">
          <span className="muted" style={{ fontSize: '0.8rem' }}>Tenant</span>
          <select value={filterTenant} onChange={(e) => setFilterTenant(e.target.value)}>
            <option value="all">All tenants ({users.length})</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="panel table-wrap">
        <table className="files-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Tenant</th>
              <th>Role</th>
              <th>Status</th>
              <th>API Key</th>
              <th>Created</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map((u) => {
              const isSelf = u.id === currentUserId;
              return (
                <tr key={u.id}>
                  <td>
                    <strong>{u.email}</strong>
                    {u.name && <div className="muted" style={{ fontSize: '0.78rem' }}>{u.name}</div>}
                  </td>
                  <td className="muted">{u.tenantName ?? u.tenantId}</td>
                  <td>
                    <span className={`badge ${u.role === 'admin' ? 'status-ready' : ''}`}>{u.role}</span>
                  </td>
                  <td>
                    <span className={`badge ${u.status === 'active' ? 'status-ready' : 'status-failed'}`}>
                      {u.status}
                    </span>
                  </td>
                  <td>
                    {u.apiKeyActive ? (
                      <code className="inline-code">{u.apiKeyHint}</code>
                    ) : (
                      <span className="muted">None</span>
                    )}
                  </td>
                  <td className="muted">{formatRelativeDate(u.createdAt)}</td>
                  <td className="table-actions">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => openEdit(u)}
                      title="Edit account / reset password"
                    >
                      <Pencil size={13} aria-hidden />
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void issueKey(u)}
                      title={u.apiKeyActive ? 'Rotate API key' : 'Generate API key'}
                    >
                      <KeyRound size={13} aria-hidden />
                      {u.apiKeyActive ? 'Rotate key' : 'Issue key'}
                    </button>
                    {u.apiKeyActive && (
                      <button
                        type="button"
                        className="icon-btn danger-text"
                        title="Revoke API key"
                        onClick={() => void revokeKey(u)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                    {!isSelf && (
                      <>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void toggleUserRole(u)}
                        >
                          {u.role === 'admin' ? 'Make member' : 'Make admin'}
                        </button>
                        <button
                          type="button"
                          className={`btn btn-ghost btn-sm ${u.status === 'active' ? 'danger-text' : ''}`}
                          onClick={() => void toggleUserStatus(u)}
                        >
                          {u.status === 'active' ? 'Disable' : 'Enable'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal
          aria-label={`Edit ${editing.email}`}
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingEdit) setEditing(null);
          }}
        >
          <form
            className="confirm-dialog panel"
            style={{ width: 'min(480px, 100%)' }}
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dev-card-head" style={{ marginBottom: '0.85rem' }}>
              <h2>Edit account: {editing.email}</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditing(null)}
                disabled={savingEdit}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="stack">
              <div className="field-group">
                <label htmlFor="edit-name">Name</label>
                <input
                  id="edit-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Optional display name"
                />
              </div>
              <div className="field-group">
                <label htmlFor="edit-tenant">Organization (Tenant)</label>
                <select
                  id="edit-tenant"
                  value={editTenantId}
                  onChange={(e) => setEditTenantId(e.target.value)}
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.status})
                    </option>
                  ))}
                </select>
              </div>
              {editing.id !== currentUserId && (
                <div className="stats-grid">
                  <div className="field-group">
                    <label htmlFor="edit-role">Role</label>
                    <select
                      id="edit-role"
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value as 'member' | 'admin')}
                    >
                      <option value="member">member</option>
                      <option value="admin">admin</option>
                    </select>
                  </div>
                  <div className="field-group">
                    <label htmlFor="edit-status">Status</label>
                    <select
                      id="edit-status"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as 'active' | 'disabled')}
                    >
                      <option value="active">active</option>
                      <option value="disabled">disabled</option>
                    </select>
                  </div>
                </div>
              )}
              <div className="field-group">
                <label htmlFor="edit-pw">Reset password (leave blank to keep current)</label>
                <input
                  id="edit-pw"
                  type="password"
                  minLength={8}
                  placeholder="New password (min 8 chars)"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                />
              </div>
            </div>
            <div className="confirm-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setEditing(null)}
                disabled={savingEdit}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                {savingEdit ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
