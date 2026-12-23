'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { listScopes } from '@/lib/api';
import { ScopeGallery } from '@/components/files/ScopeGallery';
import { useAuth } from '@/lib/auth-context';

export default function FilesGalleryPage() {
  const { token } = useAuth();
  const [scopes, setScopes] = useState<Awaited<ReturnType<typeof listScopes>>['items']>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await listScopes(token);
      setScopes(data.items);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load scopes');
      setScopes([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="dashboard-page">
      <header className="dashboard-page-header">
        <h1>Files by scope</h1>
        <p className="muted">
          Each card is a <strong>resource scope</strong> (<code className="inline-code">resource_type</code> +{' '}
          <code className="inline-code">resource_id</code>). Preview shows up to three recent files in an
          overlapping gallery. Click a card to open all files for that scope.
        </p>
      </header>

      <div className="files-toolbar row">
        <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
        <Link href="/dashboard/upload" className="btn btn-primary">
          Upload
        </Link>
        <Link href="/dashboard/settings" className="btn btn-ghost">
          Scope settings
        </Link>
      </div>

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}

      {loading && <p className="muted">Loading scopes…</p>}

      {!loading && scopes.length === 0 && !error && (
        <div className="panel empty-state">
          <p>No file scopes yet.</p>
          <p className="muted">
            Upload files from <Link href="/dashboard/upload">Upload</Link> — each upload is tied to a resource
            scope. You can change the default scope in <Link href="/dashboard/settings">Settings</Link>.
          </p>
        </div>
      )}

      {!loading && scopes.length > 0 && <ScopeGallery scopes={scopes} />}
    </div>
  );
}
