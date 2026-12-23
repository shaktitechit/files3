'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, Plus, RefreshCw } from 'lucide-react';
import type { AdminTenant } from '@/lib/api';
import { adminCreateTenant, adminListTenants, adminUpdateTenant } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatBytes, formatRelativeDate } from '@/lib/format';
import { useToast } from '@/components/ui/ToastProvider';

export default function AdminTenantsPage() {
  const { token } = useAuth();
  const toast = useToast();

  const [items, setItems] = useState<AdminTenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await adminListTenants(token);
      setItems(data.items);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load tenants');
    } finally {
      setLoading(false);
    }
  }, [token, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !name.trim()) return;
    setCreating(true);
    try {
      await adminCreateTenant(token, { name: name.trim() });
      setName('');
      toast.success('Organization created');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to create organization');
    } finally {
      setCreating(false);
    }
  }

  async function toggleStatus(t: AdminTenant) {
    if (!token) return;
    const next = t.status === 'active' ? 'suspended' : 'active';
    try {
      await adminUpdateTenant(token, t.id, { status: next });
      toast.success(`${t.name} is now ${next}`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Update failed');
    }
  }

  return (
    <div className="dashboard-page">
      <header className="page-header-row">
        <div>
          <h1>Tenants (Organizations)</h1>
          <p className="muted">Create organizations and control tenant-level access.</p>
        </div>
        <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden />
          Refresh
        </button>
      </header>

      <form className="panel explorer-toolbar" onSubmit={handleCreate}>
        <div className="search-field" style={{ maxWidth: 420 }}>
          <Building2 size={15} className="search-icon" aria-hidden />
          <input
            type="text"
            placeholder="New organization name (e.g. Acme Corp)…"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={creating || !name.trim()}>
          <Plus size={15} aria-hidden />
          {creating ? 'Creating…' : 'Create tenant'}
        </button>
      </form>

      <div className="panel table-wrap">
        <table className="files-table">
          <thead>
            <tr>
              <th>Organization</th>
              <th>Status</th>
              <th>Users</th>
              <th>Files</th>
              <th>Storage</th>
              <th>Created</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((t) => (
              <tr key={t.id}>
                <td>
                  <strong>{t.name}</strong>
                  <div className="muted" style={{ fontSize: '0.75rem' }}>
                    <code className="inline-code">{t.id}</code>
                  </div>
                </td>
                <td>
                  <span className={`badge ${t.status === 'active' ? 'status-ready' : 'status-failed'}`}>
                    {t.status}
                  </span>
                </td>
                <td className="muted">{t.userCount}</td>
                <td className="muted">{t.fileCount}</td>
                <td className="muted">{formatBytes(t.totalBytes)}</td>
                <td className="muted">{formatRelativeDate(t.createdAt)}</td>
                <td className="table-actions">
                  <button
                    type="button"
                    className={`btn btn-sm ${t.status === 'active' ? 'btn-ghost danger-text' : ''}`}
                    onClick={() => void toggleStatus(t)}
                  >
                    {t.status === 'active' ? 'Suspend' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={7} className="muted" style={{ textAlign: 'center', padding: '2rem' }}>
                  No tenants found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
