'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { getTotalFileCount } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useResourceScope } from '@/lib/resource-context';

export default function DashboardHomePage() {
  const { token, hydrated: authHydrated } = useAuth();
  const { resourceType, resourceId, hydrated: resourceHydrated } = useResourceScope();
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token || !authHydrated) return;
    setLoading(true);
    try {
      const n = await getTotalFileCount(token);
      setCount(n);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
      setCount(null);
    } finally {
      setLoading(false);
    }
  }, [token, authHydrated]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="dashboard-page">
      <header className="dashboard-page-header">
        <h1>Overview</h1>
        <p className="muted">Quick snapshot of files in your current resource scope.</p>
      </header>

      <div className="stats-grid">
        <div className="stat-card panel">
          <div className="stat-label muted">Total files</div>
          <div className="stat-value">
            {loading ? '…' : count === null ? '—' : count}
          </div>
          <p className="muted" style={{ margin: '0.5rem 0 0', fontSize: '0.8rem' }}>
            {resourceHydrated ? (
              <>
                Current scope (upload / default list): <code>{resourceType}</code> /{' '}
                <code className="resource-id">{resourceId}</code>
              </>
            ) : (
              'Loading scope…'
            )}
          </p>
        </div>
        <div className="stat-card panel">
          <div className="stat-label muted">Shortcuts</div>
          <ul className="shortcut-list">
            <li>
              <Link href="/dashboard/upload">Upload files →</Link>
            </li>
            <li>
              <Link href="/dashboard/files">Files by scope →</Link>
            </li>
            <li>
              <Link href="/dashboard/settings">Change resource scope →</Link>
            </li>
          </ul>
        </div>
      </div>

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
