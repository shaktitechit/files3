'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { FileItem } from '@/lib/api';
import { deleteFile, getDownloadUrl, getViewUrl, listFiles } from '@/lib/api';
import { isLikelyImage } from '@/lib/mime';
import { FilePreviewModal } from '@/components/files/FilePreviewModal';
import { useAuth } from '@/lib/auth-context';

type Props = {
  resourceType: string;
  resourceId: string;
  /** e.g. back to scope gallery */
  backHref?: string;
  backLabel?: string;
};

export function FilesScopeList({ resourceType, resourceId, backHref, backLabel }: Props) {
  const { token } = useAuth();
  const [items, setItems] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [preview, setPreview] = useState<FileItem | null>(null);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await listFiles(token, {
        resource_type: resourceType,
        resource_id: resourceId,
        limit: 100,
      });
      setItems(data.items);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to list files');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [token, resourceType, resourceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((f) => f.originalName.toLowerCase().includes(q));
  }, [items, query]);

  const fileIdsKey = useMemo(() => filtered.map((f) => f.id).join(','), [filtered]);

  useEffect(() => {
    if (!token || layout !== 'grid') return;
    const images = filtered
      .filter((f) => isLikelyImage(f) && f.status === 'ready')
      .slice(0, 24);
    let cancelled = false;
    (async () => {
      for (const f of images) {
        if (cancelled) break;
        try {
          const { url } = await getViewUrl(token, f.id);
          if (!cancelled) {
            setThumbUrls((prev) => (prev[f.id] ? prev : { ...prev, [f.id]: url }));
          }
        } catch {
          /* skip */
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, layout, fileIdsKey]);

  async function handleDownload(f: FileItem) {
    const { url } = await getDownloadUrl(token!, f.id);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function handleDelete(f: FileItem) {
    if (!confirm(`Move "${f.originalName}" to trash (soft delete)?`)) return;
    try {
      await deleteFile(token!, f.id);
      await load();
      setPreview(null);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Delete failed');
    }
  }

  const shortId = resourceId.length > 10 ? `${resourceId.slice(0, 6)}…${resourceId.slice(-4)}` : resourceId;

  return (
    <div className="dashboard-page">
      <header className="dashboard-page-header">
        {backHref && (
          <p className="muted" style={{ marginBottom: '0.5rem' }}>
            <Link href={backHref} className="linkish">
              ← {backLabel ?? 'All scopes'}
            </Link>
          </p>
        )}
        <h1>Files</h1>
        <p className="muted">
          Scope <code className="inline-code">{resourceType}</code> ·{' '}
          <code className="inline-code resource-id">{shortId}</code>
          <span className="muted" style={{ marginLeft: '0.35rem', fontSize: '0.85rem' }}>
            ({resourceId})
          </span>
        </p>
      </header>

      <div className="files-toolbar row">
        <input
          type="search"
          className="search-input"
          placeholder="Search by filename…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="segmented">
          <button
            type="button"
            className={layout === 'grid' ? 'active' : ''}
            onClick={() => setLayout('grid')}
          >
            Grid
          </button>
          <button
            type="button"
            className={layout === 'list' ? 'active' : ''}
            onClick={() => setLayout('list')}
          >
            List
          </button>
        </div>
        <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
      </div>

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}

      {loading && <p className="muted">Loading…</p>}

      {!loading && filtered.length === 0 && (
        <div className="panel empty-state">
          <p>No files in this scope yet.</p>
          <p className="muted">
            Go to <Link href="/dashboard/upload">Upload</Link> or choose another scope from{' '}
            <Link href="/dashboard/files">Files</Link>.
          </p>
        </div>
      )}

      {!loading && layout === 'grid' && filtered.length > 0 && (
        <div className="file-grid">
          {filtered.map((f) => (
            <div key={f.id} className="file-card panel">
              <button type="button" className="file-card-open" onClick={() => setPreview(f)}>
                <div className="file-card-thumb">
                  {isLikelyImage(f) && thumbUrls[f.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumbUrls[f.id]} alt="" />
                  ) : (
                    <span className="file-card-icon">{iconForMime(f.mimeType, f.originalName)}</span>
                  )}
                </div>
                <div className="file-card-meta">
                  <div className="file-card-name" title={f.originalName}>
                    {f.originalName}
                  </div>
                  <div className="muted file-card-sub">
                    {(f.sizeBytes / 1024).toFixed(1)} KB · <StatusBadge f={f} />
                  </div>
                </div>
              </button>
              <div className="file-card-actions">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDownload(f);
                  }}
                >
                  Download
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger-outline"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDelete(f);
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && layout === 'list' && filtered.length > 0 && (
        <div className="panel file-table-wrap">
          <table className="file-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Size</th>
                <th>Status</th>
                <th>Scan</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((f) => (
                <tr key={f.id}>
                  <td>
                    <button type="button" className="linkish" onClick={() => setPreview(f)}>
                      {f.originalName}
                    </button>
                  </td>
                  <td className="muted">{(f.sizeBytes / 1024).toFixed(1)} KB</td>
                  <td>
                    <StatusBadge f={f} />
                  </td>
                  <td className="muted">{f.scanStatus}</td>
                  <td className="file-row-actions">
                    <button type="button" className="btn btn-sm" onClick={() => void handleDownload(f)}>
                      Download
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger-outline"
                      onClick={() => void handleDelete(f)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {preview && token && (
        <FilePreviewModal token={token} file={preview} onClose={() => setPreview(null)} />
      )}
    </div>
  );
}

function iconForMime(mime: string, originalName: string) {
  if (mime.startsWith('image/') || isLikelyImage({ mimeType: mime, originalName })) return '🖼';
  if (mime === 'application/pdf') return '📄';
  if (mime.startsWith('audio/')) return '🎵';
  if (mime.startsWith('video/')) return '🎬';
  return '📎';
}

function StatusBadge({ f }: { f: FileItem }) {
  if (f.status === 'ready') return <span className="badge ok">ready</span>;
  if (f.status === 'processing') return <span className="badge warn">processing</span>;
  if (f.status === 'deleted') return <span className="badge">deleted</span>;
  return <span className="badge">{f.status}</span>;
}
