'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2, Files, HardDrive, Users } from 'lucide-react';
import type { AdminOverview } from '@/lib/api';
import { adminGetOverview } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatBytes } from '@/lib/format';

export default function AdminOverviewPage() {
  const { token } = useAuth();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    adminGetOverview(token)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load overview'));
  }, [token]);

  return (
    <div className="dashboard-page">
      <header className="page-header-row">
        <div>
          <h1>Admin overview</h1>
          <p className="muted">Manage organizations, user accounts, and third-party API keys.</p>
        </div>
        <div className="row">
          <Link href="/admin/tenants" className="btn">
            <Building2 size={15} aria-hidden />
            Tenants
          </Link>
          <Link href="/admin/users" className="btn btn-primary">
            <Users size={15} aria-hidden />
            Users &amp; API keys
          </Link>
        </div>
      </header>

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}

      <div className="stats-grid">
        <div className="stat-card panel">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="stat-label muted">Organizations (Tenants)</span>
            <Building2 size={16} className="muted" aria-hidden />
          </div>
          <div className="stat-value">{data ? data.tenants : '—'}</div>
          <p className="muted stat-foot">
            <Link href="/admin/tenants" className="linkish">
              Manage tenants →
            </Link>
          </p>
        </div>

        <div className="stat-card panel">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="stat-label muted">User accounts</span>
            <Users size={16} className="muted" aria-hidden />
          </div>
          <div className="stat-value">{data ? data.users : '—'}</div>
          <p className="muted stat-foot">
            <Link href="/admin/users" className="linkish">
              Manage users &amp; keys →
            </Link>
          </p>
        </div>

        <div className="stat-card panel">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="stat-label muted">Total active files</span>
            <Files size={16} className="muted" aria-hidden />
          </div>
          <div className="stat-value">{data ? data.files : '—'}</div>
          <p className="muted stat-foot">Across all tenants</p>
        </div>

        <div className="stat-card panel">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="stat-label muted">Total storage</span>
            <HardDrive size={16} className="muted" aria-hidden />
          </div>
          <div className="stat-value">{data ? formatBytes(data.totalBytes) : '—'}</div>
          <p className="muted stat-foot">S3 / MinIO object usage</p>
        </div>
      </div>
    </div>
  );
}
