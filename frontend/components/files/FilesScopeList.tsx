'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FolderOpen,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  Square,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import type { FileItem } from '@/lib/api';
import {
  completeUpload,
  deleteFile,
  getDownloadUrl,
  getFile,
  getFileCountForScope,
  initiateUpload,
  listFiles,
} from '@/lib/api';
import { inferMimeType, isLikelyImage } from '@/lib/mime';
import { formatBytes, formatRelativeDate, getFileKind, shortId } from '@/lib/format';
import { getCachedViewUrl, getCachedViewUrlSync, invalidateViewUrl } from '@/lib/view-url-cache';
import { FilePreviewModal } from '@/components/files/FilePreviewModal';
import { FileInspector } from '@/components/files/FileInspector';
import { FileIcon } from '@/components/ui/FileIcon';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/ToastProvider';
import { useAuth } from '@/lib/auth-context';

type Props = {
  resourceType: string;
  resourceId: string;
  backHref?: string;
  backLabel?: string;
};

type TypeFilter = 'all' | 'image' | 'pdf' | 'media' | 'other';
type SortKey = 'newest' | 'oldest' | 'name' | 'size';

type InlineUpload = {
  id: string;
  name: string;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
};

const LAYOUT_KEY = 'fs-explorer-layout';

export function FilesScopeList({ resourceType, resourceId, backHref, backLabel }: Props) {
  const { token } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<FileItem[]>([]);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [pageSize, setPageSize] = useState<number>(24);
  const [cursorStack, setCursorStack] = useState<(string | undefined)[]>([undefined]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [preview, setPreview] = useState<FileItem | null>(null);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});

  const [confirmTargets, setConfirmTargets] = useState<FileItem[] | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [dragOver, setDragOver] = useState(false);
  const [uploads, setUploads] = useState<InlineUpload[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LAYOUT_KEY);
      if (saved === 'grid' || saved === 'list') setLayout(saved);
    } catch {
      /* ignore */
    }
  }, []);

  const changeLayout = (next: 'grid' | 'list') => {
    setLayout(next);
    try {
      localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      /* ignore */
    }
  };

  const currentCursor = cursorStack[cursorStack.length - 1];
  const pageNumber = cursorStack.length;

  const load = useCallback(
    async (cursorOverride?: string | null) => {
      if (!token) return;
      setLoading(true);
      const cursorToUse = cursorOverride === null ? undefined : (cursorOverride ?? currentCursor);
      try {
        const [data, count] = await Promise.all([
          listFiles(token, {
            resource_type: resourceType,
            resource_id: resourceId,
            limit: pageSize,
            cursor: cursorToUse,
          }),
          getFileCountForScope(token, resourceType, resourceId).catch(() => null),
        ]);
        setItems(data.items);
        setNextCursor(data.nextCursor);
        if (count !== null) setTotalCount(count);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to list files');
        setItems([]);
        setNextCursor(null);
      } finally {
        setLoading(false);
      }
    },
    [token, resourceType, resourceId, pageSize, currentCursor],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const resetToFirstPage = useCallback(() => {
    setCursorStack([undefined]);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((f) => {
      if (q && !f.originalName.toLowerCase().includes(q)) return false;
      if (typeFilter === 'all') return true;
      const kind = getFileKind(f.mimeType, f.originalName);
      if (typeFilter === 'image') return kind === 'image';
      if (typeFilter === 'pdf') return kind === 'pdf';
      if (typeFilter === 'media') return kind === 'video' || kind === 'audio';
      return kind !== 'image' && kind !== 'pdf' && kind !== 'video' && kind !== 'audio';
    });

    list.sort((a, b) => {
      if (sortBy === 'name') return a.originalName.localeCompare(b.originalName);
      if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return sortBy === 'oldest' ? ta - tb : tb - ta;
    });

    return list;
  }, [items, query, typeFilter, sortBy]);

  const fileIdsKey = useMemo(() => filtered.map((f) => f.id).join(','), [filtered]);

  useEffect(() => {
    if (!token) return;
    const images = filtered.filter((f) => isLikelyImage(f) && f.status === 'ready').slice(0, 48);
    if (images.length === 0) return;

    let cancelled = false;
    const immediate: Record<string, string> = {};
    const toFetch: FileItem[] = [];
    for (const f of images) {
      const cached = getCachedViewUrlSync(f.id);
      if (cached) immediate[f.id] = cached;
      else toFetch.push(f);
    }
    if (Object.keys(immediate).length > 0) {
      setThumbUrls((prev) => ({ ...prev, ...immediate }));
    }

    Promise.all(
      toFetch.map(async (f) => {
        try {
          const url = await getCachedViewUrl(token, f.id);
          if (!cancelled) {
            setThumbUrls((prev) => (prev[f.id] ? prev : { ...prev, [f.id]: url }));
          }
        } catch {
          /* skip */
        }
      }),
    );

    return () => {
      cancelled = true;
    };
  }, [token, fileIdsKey, filtered]);

  const activeFile = useMemo(
    () => filtered.find((f) => f.id === activeId) ?? null,
    [filtered, activeId],
  );

  // Keyboard navigation when not typing in an input or inside preview modal
  useEffect(() => {
    if (preview || confirmTargets) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (filtered.length === 0) return;

      if (e.key === 'Escape') {
        setActiveId(null);
        setSelectedIds(new Set());
        return;
      }
      if (e.key === 'Enter' && activeFile) {
        e.preventDefault();
        setPreview(activeFile);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        const idx = activeId ? filtered.findIndex((f) => f.id === activeId) : -1;
        const next = filtered[Math.min(filtered.length - 1, idx + 1)];
        if (next) setActiveId(next.id);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const idx = activeId ? filtered.findIndex((f) => f.id === activeId) : 0;
        const prev = filtered[Math.max(0, idx - 1)];
        if (prev) setActiveId(prev.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filtered, activeId, activeFile, preview, confirmTargets]);

  async function handleDownload(f: FileItem) {
    try {
      const { url } = await getDownloadUrl(token!, f.id);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Download failed');
    }
  }

  async function handleBulkDownload() {
    const targets = filtered.filter((f) => selectedIds.has(f.id));
    for (const f of targets) {
      await handleDownload(f);
    }
  }

  async function confirmDelete() {
    if (!confirmTargets || !token) return;
    setDeleting(true);
    let ok = 0;
    for (const f of confirmTargets) {
      try {
        await deleteFile(token, f.id);
        invalidateViewUrl(f.id);
        ok += 1;
      } catch (e) {
        toast.error(`Failed to delete ${f.originalName}: ${e instanceof Error ? e.message : 'error'}`);
      }
    }
    setDeleting(false);
    setConfirmTargets(null);
    setSelectedIds(new Set());
    if (activeId && confirmTargets.some((f) => f.id === activeId)) setActiveId(null);
    if (ok > 0) {
      toast.success(`Deleted ${ok} file${ok === 1 ? '' : 's'}`);
      resetToFirstPage();
      await load(null);
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedIds.size === filtered.length && filtered.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((f) => f.id)));
    }
  }

  const uploadDroppedFiles = useCallback(
    async (fileList: FileList | File[]) => {
      if (!token) return;
      const files = Array.from(fileList);
      if (files.length === 0) return;

      let anySucceeded = false;
      await Promise.all(
        files.map(async (file) => {
          const uid = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
          setUploads((prev) => [...prev, { id: uid, name: file.name, progress: 0, status: 'uploading' }]);
          try {
            const mimeType = inferMimeType(file.name, file.type);
            const session = await initiateUpload(token, {
              originalName: file.name,
              sizeBytes: file.size,
              mimeType,
              resourceType,
              resourceId,
            });
            if (session.uploadMode !== 'single' || !session.presignedUrl) {
              throw new Error('File exceeds single-part upload limit');
            }
            await new Promise<void>((resolve, reject) => {
              const xhr = new XMLHttpRequest();
              xhr.open('PUT', session.presignedUrl!);
              xhr.setRequestHeader('Content-Type', mimeType);
              xhr.upload.onprogress = (ev) => {
                if (!ev.lengthComputable) return;
                const pct = Math.round((ev.loaded / ev.total) * 100);
                setUploads((prev) => prev.map((u) => (u.id === uid ? { ...u, progress: pct } : u)));
              };
              xhr.onload = () =>
                xhr.status >= 200 && xhr.status < 300
                  ? resolve()
                  : reject(new Error(`Upload HTTP ${xhr.status}`));
              xhr.onerror = () => reject(new Error('Network error during upload'));
              xhr.send(file);
            });
            await completeUpload(token, { fileId: session.fileId });
            for (let i = 0; i < 20; i++) {
              const info = await getFile(token, session.fileId);
              if (info.status === 'ready') break;
              await new Promise((r) => setTimeout(r, 400));
            }
            setUploads((prev) =>
              prev.map((u) => (u.id === uid ? { ...u, progress: 100, status: 'done' } : u)),
            );
            anySucceeded = true;
          } catch (e) {
            const msg = e instanceof Error ? e.message : 'Upload failed';
            setUploads((prev) =>
              prev.map((u) => (u.id === uid ? { ...u, status: 'error', error: msg } : u)),
            );
            toast.error(`${file.name}: ${msg}`);
          }
        }),
      );

      if (anySucceeded) {
        toast.success(`Uploaded ${files.length} file${files.length === 1 ? '' : 's'}`);
        resetToFirstPage();
        await load(null);
      }
    },
    [token, resourceType, resourceId, load, resetToFirstPage, toast],
  );

  const totalSize = useMemo(
    () => items.reduce((sum, f) => sum + (f.sizeBytes || 0), 0),
    [items],
  );

  return (
    <div
      className="dashboard-page explorer-drop-root"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) {
          void uploadDroppedFiles(e.dataTransfer.files);
        }
      }}
    >
      {dragOver && (
        <div className="drop-overlay" aria-hidden>
          <div className="drop-overlay-card panel">
            <UploadCloud size={36} />
            <h3>Drop files to upload</h3>
            <p className="muted">
              Adding directly to <code>{resourceType}</code> / <code>{shortId(resourceId)}</code>
            </p>
          </div>
        </div>
      )}

      <header className="page-header-row">
        <div>
          {backHref && (
            <Link href={backHref} className="back-link muted">
              <ArrowLeft size={14} aria-hidden />
              {backLabel ?? 'All scopes'}
            </Link>
          )}
          <h1>
            {resourceType}{' '}
            <span className="muted" style={{ fontWeight: 500, fontSize: '1.1rem' }}>
              / {shortId(resourceId, 8, 6)}
            </span>
          </h1>
          <p className="muted" style={{ fontSize: '0.85rem' }}>
            {totalCount !== null ? totalCount : items.length} file
            {(totalCount ?? items.length) === 1 ? '' : 's'} · {formatBytes(totalSize)} on page · Drag
            &amp; drop anywhere to upload
          </p>
        </div>
        <div className="row">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="sr-only"
            onChange={(e) => {
              if (e.target.files?.length) void uploadDroppedFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn"
            onClick={() => {
              resetToFirstPage();
              void load(null);
            }}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => fileInputRef.current?.click()}
          >
            <UploadCloud size={14} aria-hidden />
            Upload here
          </button>
        </div>
      </header>

      <div className="explorer-toolbar panel">
        <div className="search-field">
          <Search size={15} className="search-icon" aria-hidden />
          <input
            type="search"
            placeholder="Filter files by name…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filter files"
          />
        </div>

        <div className="filter-pills" role="group" aria-label="Filter by type">
          {(
            [
              ['all', 'All'],
              ['image', 'Images'],
              ['pdf', 'PDFs'],
              ['media', 'Media'],
              ['other', 'Docs & Other'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`pill ${typeFilter === key ? 'active' : ''}`}
              onClick={() => setTypeFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="row">
          <label className="select-wrap">
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)}>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="name">Name A–Z</option>
              <option value="size">Largest</option>
            </select>
          </label>
          <div className="segmented">
            <button
              type="button"
              className={layout === 'grid' ? 'active' : ''}
              onClick={() => changeLayout('grid')}
              title="Grid view"
              aria-label="Grid view"
            >
              <LayoutGrid size={15} />
            </button>
            <button
              type="button"
              className={layout === 'list' ? 'active' : ''}
              onClick={() => changeLayout('list')}
              title="List view"
              aria-label="List view"
            >
              <List size={15} />
            </button>
          </div>
        </div>
      </div>

      {selectedIds.size > 0 && (
        <div className="bulk-bar panel">
          <span className="bulk-count">
            {selectedIds.size} selected
          </span>
          <div className="row">
            <button type="button" className="btn btn-sm" onClick={() => void handleBulkDownload()}>
              <Download size={14} aria-hidden />
              Download
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => setConfirmTargets(filtered.filter((f) => selectedIds.has(f.id)))}
            >
              <Trash2 size={14} aria-hidden />
              Delete
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSelectedIds(new Set())}
              aria-label="Clear selection"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}

      <div className={`explorer-split ${activeFile ? 'with-inspector' : ''}`}>
        <div className="explorer-content">
          {loading && (
            <div className="files-grid">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="file-card panel skeleton-card">
                  <div className="skeleton skeleton-thumb" />
                  <div className="skeleton skeleton-line" style={{ width: '75%' }} />
                  <div className="skeleton skeleton-line" style={{ width: '45%' }} />
                </div>
              ))}
            </div>
          )}

          {!loading && filtered.length === 0 && !error && (
            <div className="panel empty-state">
              <FolderOpen size={36} className="muted" aria-hidden />
              <h3>{items.length === 0 ? 'This scope is empty' : 'No matching files'}</h3>
              <p className="muted">
                {items.length === 0
                  ? 'Drag and drop files anywhere here, or click Upload here.'
                  : 'Try clearing your search or type filter.'}
              </p>
            </div>
          )}

          {!loading && filtered.length > 0 && layout === 'grid' && (
            <div className="files-grid">
              {filtered.map((f) => {
                const showImg = isLikelyImage(f) && f.status === 'ready' && thumbUrls[f.id];
                const isSelected = selectedIds.has(f.id);
                const isActive = activeId === f.id;
                return (
                  <article
                    key={f.id}
                    className={`file-card panel ${isActive ? 'active' : ''} ${isSelected ? 'selected' : ''}`}
                    onClick={() => setActiveId(f.id)}
                    onDoubleClick={() => setPreview(f)}
                  >
                    <button
                      type="button"
                      className={`card-check ${isSelected ? 'checked' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelect(f.id);
                      }}
                      aria-label={`Select ${f.originalName}`}
                    >
                      {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                    </button>

                    <div className="file-card-thumb">
                      {showImg ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={thumbUrls[f.id]} alt={f.originalName} loading="lazy" />
                      ) : (
                        <FileIcon mimeType={f.mimeType} name={f.originalName} size={34} />
                      )}
                    </div>

                    <div className="file-card-body">
                      <div className="file-card-name" title={f.originalName}>
                        {f.originalName}
                      </div>
                      <div className="file-card-meta muted">
                        <span>{formatBytes(f.sizeBytes)}</span>
                        <span>{formatRelativeDate(f.createdAt)}</span>
                      </div>
                    </div>

                    <div className="file-card-hover-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        title="Preview"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreview(f);
                        }}
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Download"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDownload(f);
                        }}
                      >
                        <Download size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger-text"
                        title="Delete"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmTargets([f]);
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {!loading && filtered.length > 0 && layout === 'list' && (
            <div className="panel table-wrap">
              <table className="files-table">
                <thead>
                  <tr>
                    <th style={{ width: 36 }}>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={toggleSelectAll}
                        aria-label="Select all"
                      >
                        {selectedIds.size === filtered.length && filtered.length > 0 ? (
                          <CheckSquare size={15} />
                        ) : (
                          <Square size={15} />
                        )}
                      </button>
                    </th>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Size</th>
                    <th>Uploaded</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((f) => {
                    const isSelected = selectedIds.has(f.id);
                    const isActive = activeId === f.id;
                    return (
                      <tr
                        key={f.id}
                        className={`${isActive ? 'active' : ''} ${isSelected ? 'selected' : ''}`}
                        onClick={() => setActiveId(f.id)}
                        onDoubleClick={() => setPreview(f)}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => toggleSelect(f.id)}
                            aria-label={`Select ${f.originalName}`}
                          >
                            {isSelected ? <CheckSquare size={15} /> : <Square size={15} />}
                          </button>
                        </td>
                        <td>
                          <div className="table-name-cell">
                            <FileIcon mimeType={f.mimeType} name={f.originalName} size={17} />
                            <button
                              type="button"
                              className="linkish table-filename"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPreview(f);
                              }}
                            >
                              {f.originalName}
                            </button>
                          </div>
                        </td>
                        <td className="muted">{f.mimeType}</td>
                        <td className="muted">{formatBytes(f.sizeBytes)}</td>
                        <td className="muted">{formatRelativeDate(f.createdAt)}</td>
                        <td>
                          <span className={`badge status-${f.status}`}>{f.status}</span>
                        </td>
                        <td className="table-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Preview"
                            onClick={() => setPreview(f)}
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Download"
                            onClick={() => void handleDownload(f)}
                          >
                            <Download size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger-text"
                            title="Delete"
                            onClick={() => setConfirmTargets([f])}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {activeFile && (
          <FileInspector
            file={activeFile}
            thumbUrl={thumbUrls[activeFile.id]}
            onPreview={() => setPreview(activeFile)}
            onDownload={() => void handleDownload(activeFile)}
            onDelete={() => setConfirmTargets([activeFile])}
            onClose={() => setActiveId(null)}
          />
        )}
      </div>

      {!loading && (items.length > 0 || pageNumber > 1) && (
        <div className="pagination-bar panel">
          <div className="row">
            <span className="muted" style={{ fontSize: '0.82rem' }}>
              Page <strong>{pageNumber}</strong>
              {totalCount !== null && (
                <> · {totalCount} total file{totalCount === 1 ? '' : 's'}</>
              )}
            </span>
            <label className="select-wrap" style={{ marginLeft: '0.5rem' }}>
              <span className="muted" style={{ fontSize: '0.8rem' }}>Per page</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCursorStack([undefined]);
                }}
              >
                <option value={24}>24</option>
                <option value={48}>48</option>
                <option value={96}>96</option>
              </select>
            </label>
          </div>
          <div className="row">
            <button
              type="button"
              className="btn btn-sm"
              disabled={pageNumber <= 1 || loading}
              onClick={() => setCursorStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev))}
            >
              <ChevronLeft size={14} aria-hidden />
              Previous
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!nextCursor || loading}
              onClick={() => {
                if (nextCursor) setCursorStack((prev) => [...prev, nextCursor]);
              }}
            >
              Next
              <ChevronRight size={14} aria-hidden />
            </button>
          </div>
        </div>
      )}

      {uploads.length > 0 && (
        <div className="floating-uploads panel">
          <div className="floating-uploads-head">
            <span>Uploads ({uploads.filter((u) => u.status === 'done').length}/{uploads.length})</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setUploads([])}
              aria-label="Dismiss upload list"
            >
              <X size={14} />
            </button>
          </div>
          <ul className="floating-uploads-list">
            {uploads.map((u) => (
              <li key={u.id}>
                <div className="floating-upload-row">
                  <span className="floating-upload-name" title={u.name}>{u.name}</span>
                  <span className="muted" style={{ fontSize: '0.75rem' }}>
                    {u.status === 'error' ? 'Failed' : u.status === 'done' ? 'Done' : `${u.progress}%`}
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className={`progress-fill ${u.status === 'error' ? 'error' : ''}`}
                    style={{ width: `${u.status === 'done' ? 100 : u.progress}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {preview && token && (
        <FilePreviewModal
          token={token}
          file={preview}
          files={filtered}
          onSelectFile={(next) => {
            setPreview(next);
            setActiveId(next.id);
          }}
          onClose={() => setPreview(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirmTargets)}
        danger
        busy={deleting}
        title={
          confirmTargets && confirmTargets.length > 1
            ? `Delete ${confirmTargets.length} files?`
            : `Delete "${confirmTargets?.[0]?.originalName ?? ''}"?`
        }
        description="Files will be soft-deleted and moved to trash."
        confirmLabel="Delete"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setConfirmTargets(null)}
      />
    </div>
  );
}
