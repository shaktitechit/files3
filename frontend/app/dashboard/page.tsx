'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Folder, FolderKanban, KeyRound, Settings, UploadCloud } from 'lucide-react';
import type { ScopeSummary } from '@/lib/api';
import { getTotalFileCount, listScopes } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useResourceScope } from '@/lib/resource-context';
import { shortId } from '@/lib/format';

export default function DashboardHomePage() {
  const { token, hydrated: authHydrated } = useAuth();
  const { resourceType, resourceId, hydrated: resourceHydrated } = useResourceScope();
  const [count, setCount] = useState<number | null>(null);
  const [scopes, setScopes] = useState<ScopeSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token || !authHydrated) return;
    setLoading(true);
    try {
      const [n, sc] = await Promise.all([getTotalFileCount(token), listScopes(token)]);
      setCount(n);
      setScopes(sc.items);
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
      <header className="page-header-row">
        <div>
          <h1>Overview</h1>
          <p className="muted">Your workspace files, active resource scopes, and quick actions.</p>
        </div>
        <div className="row">
          <Link href="/dashboard/files" className="btn">
            <FolderKanban size={15} aria-hidden />
            Browse files
          </Link>
          <Link href="/dashboard/upload" className="btn btn-primary">
            <UploadCloud size={15} aria-hidden />
            Upload files
          </Link>
        </div>
      </header>

      <div className="stats-grid">
        <div className="stat-card panel">
          <div className="stat-label muted">Total files</div>
          <div className="stat-value">
            {loading ? <span className="skeleton skeleton-stat" /> : count === null ? '—' : count}
          </div>
          <p className="muted stat-foot">Across {scopes.length} resource scope{scopes.length === 1 ? '' : 's'}</p>
        </div>

        <div className="stat-card panel">
          <div className="stat-label muted">Default upload scope</div>
          <div className="stat-scope">
            {resourceHydrated ? (
              <>
                <code className="inline-code">{resourceType}</code>
                <span className="muted">/</span>
                <code className="inline-code">{shortId(resourceId, 10, 6)}</code>
              </>
            ) : (
              'Loading…'
            )}
          </div>
          <p className="muted stat-foot">
            <Link href="/dashboard/settings" className="linkish">
              Change default scope →
            </Link>
          </p>
        </div>

        <div className="stat-card panel">
          <div className="stat-label muted">Quick actions</div>
          <div className="quick-actions-list">
            <Link href="/dashboard/upload" className="quick-action-link">
              <UploadCloud size={15} />
              <span>Upload new files</span>
              <ArrowRight size={14} className="muted" />
            </Link>
            <Link href="/dashboard/api" className="quick-action-link">
              <KeyRound size={15} />
              <span>Manage API keys</span>
              <ArrowRight size={14} className="muted" />
            </Link>
            <Link href="/dashboard/settings" className="quick-action-link">
              <Settings size={15} />
              <span>Scope &amp; account settings</span>
              <ArrowRight size={14} className="muted" />
            </Link>
          </div>
        </div>
      </div>

      {scopes.length > 0 && (
        <section className="stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Active scopes</h2>
            <Link href="/dashboard/files" className="linkish" style={{ fontSize: '0.85rem' }}>
              View all →
            </Link>
          </div>
          <div className="recent-scopes-grid">
            {scopes.slice(0, 6).map((s) => (
              <Link
                key={`${s.resourceType}:${s.resourceId}`}
                href={`/dashboard/files/scope/${encodeURIComponent(s.resourceType)}/${encodeURIComponent(s.resourceId)}`}
                className="panel recent-scope-row"
              >
                <span className="row" style={{ minWidth: 0 }}>
                  <Folder size={16} className="scope-folder-icon" aria-hidden />
                  <span className="recent-scope-label">
                    <strong>{s.resourceType}</strong>
                    <span className="muted"> / {shortId(s.resourceId, 8, 5)}</span>
                  </span>
                </span>
                <span className="badge">
                  {s.fileCount} file{s.fileCount === 1 ? '' : 's'}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
