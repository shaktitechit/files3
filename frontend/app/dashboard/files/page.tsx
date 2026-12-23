'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  RefreshCw,
  Search,
  Settings,
  UploadCloud,
} from 'lucide-react';
import { listScopes } from '@/lib/api';
import { ScopeGallery } from '@/components/files/ScopeGallery';
import { useAuth } from '@/lib/auth-context';

export default function FilesGalleryPage() {
  const { token } = useAuth();
  const [scopes, setScopes] = useState<Awaited<ReturnType<typeof listScopes>>['items']>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'count' | 'name'>('count');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? scopes.filter(
          (s) =>
            s.resourceType.toLowerCase().includes(q) || s.resourceId.toLowerCase().includes(q),
        )
      : [...scopes];

    list.sort((a, b) => {
      if (sort === 'count') return b.fileCount - a.fileCount;
      return `${a.resourceType}:${a.resourceId}`.localeCompare(`${b.resourceType}:${b.resourceId}`);
    });
    return list;
  }, [scopes, query, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedScopes = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  return (
    <div className="dashboard-page">
      <header className="page-header-row">
        <div>
          <h1>Files by scope</h1>
          <p className="muted">
            Each folder represents a <code className="inline-code">resource_type</code> +{' '}
            <code className="inline-code">resource_id</code> scope. Open any scope to browse,
            preview, or drop new files.
          </p>
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden />
            Refresh
          </button>
          <Link href="/dashboard/settings" className="btn btn-ghost">
            <Settings size={14} aria-hidden />
            Scope settings
          </Link>
          <Link href="/dashboard/upload" className="btn btn-primary">
            <UploadCloud size={14} aria-hidden />
            Upload
          </Link>
        </div>
      </header>

      <div className="explorer-toolbar panel">
        <div className="search-field">
          <Search size={15} className="search-icon" aria-hidden />
          <input
            type="search"
            placeholder="Filter scopes by type or ID…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            aria-label="Filter scopes"
          />
        </div>
        <div className="row">
          <label className="select-wrap">
            <span className="muted" style={{ fontSize: '0.8rem' }}>Sort</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as 'count' | 'name')}>
              <option value="count">Most files</option>
              <option value="name">Name A–Z</option>
            </select>
          </label>
        </div>
      </div>

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}

      {loading && (
        <div className="scope-gallery-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="scope-gallery-card panel skeleton-card">
              <div className="skeleton skeleton-thumb" />
              <div className="skeleton skeleton-line" style={{ width: '60%' }} />
              <div className="skeleton skeleton-line" style={{ width: '40%' }} />
            </div>
          ))}
        </div>
      )}

      {!loading && scopes.length === 0 && !error && (
        <div className="panel empty-state">
          <FolderPlus size={36} className="muted" aria-hidden />
          <h3>No file scopes yet</h3>
          <p className="muted">
            Upload your first file to create a scope automatically, or configure your default scope
            in Settings.
          </p>
          <div className="row" style={{ justifyContent: 'center', marginTop: '0.75rem' }}>
            <Link href="/dashboard/upload" className="btn btn-primary">
              <UploadCloud size={15} aria-hidden />
              Upload files
            </Link>
            <Link href="/dashboard/settings" className="btn btn-ghost">
              Scope settings
            </Link>
          </div>
        </div>
      )}

      {!loading && scopes.length > 0 && filtered.length === 0 && (
        <div className="panel empty-state">
          <p className="muted">No scopes match &ldquo;{query}&rdquo;.</p>
        </div>
      )}

      {!loading && pagedScopes.length > 0 && (
        <>
          <ScopeGallery scopes={pagedScopes} />
          {filtered.length > pageSize && (
            <div className="pagination-bar panel">
              <div className="row">
                <span className="muted" style={{ fontSize: '0.82rem' }}>
                  Page <strong>{safePage}</strong> of <strong>{totalPages}</strong> ·{' '}
                  {filtered.length} scopes
                </span>
                <label className="select-wrap" style={{ marginLeft: '0.5rem' }}>
                  <span className="muted" style={{ fontSize: '0.8rem' }}>Per page</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                  >
                    <option value={12}>12</option>
                    <option value={24}>24</option>
                    <option value={48}>48</option>
                  </select>
                </label>
              </div>
              <div className="row">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} aria-hidden />
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight size={14} aria-hidden />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
