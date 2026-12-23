'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Maximize2, Minimize2, X } from 'lucide-react';
import type { FileItem } from '@/lib/api';
import { getDownloadUrl } from '@/lib/api';
import { getCachedViewUrl } from '@/lib/view-url-cache';
import { formatBytes, formatFullDate, getFileKind } from '@/lib/format';
import { FileIcon } from '@/components/ui/FileIcon';
import { useToast } from '@/components/ui/ToastProvider';

type Props = {
  token: string;
  file: FileItem | null;
  files?: FileItem[];
  onSelectFile?: (file: FileItem) => void;
  onClose: () => void;
};

export function FilePreviewModal({ token, file, files = [], onSelectFile, onClose }: Props) {
  const toast = useToast();
  const [viewUrl, setViewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);

  const currentIdx = file ? files.findIndex((f) => f.id === file.id) : -1;
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx < files.length - 1;

  useEffect(() => {
    setZoomed(false);
    if (!file) {
      setViewUrl(null);
      return;
    }
    let cancelled = false;
    setError(null);
    setViewUrl(null);
    getCachedViewUrl(token, file.id)
      .then((url) => {
        if (!cancelled) setViewUrl(url);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load preview');
      });
    return () => {
      cancelled = true;
    };
  }, [token, file]);

  useEffect(() => {
    if (!file) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && hasPrev && onSelectFile) {
        onSelectFile(files[currentIdx - 1]!);
      } else if (e.key === 'ArrowRight' && hasNext && onSelectFile) {
        onSelectFile(files[currentIdx + 1]!);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [file, hasPrev, hasNext, currentIdx, files, onSelectFile, onClose]);

  if (!file) return null;

  const kind = getFileKind(file.mimeType, file.originalName);

  async function download() {
    if (!file) return;
    try {
      const { url } = await getDownloadUrl(token, file.id);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Download failed');
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal
      aria-label={file.originalName}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-wrap">
            <FileIcon mimeType={file.mimeType} name={file.originalName} size={18} />
            <h2 className="modal-title" title={file.originalName}>
              {file.originalName}
            </h2>
          </div>
          <div className="row">
            {kind === 'image' && viewUrl && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => setZoomed((z) => !z)}
                title={zoomed ? 'Fit to screen' : 'Zoom actual size'}
                aria-label={zoomed ? 'Fit to screen' : 'Zoom actual size'}
              >
                {zoomed ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </button>
            )}
            <button type="button" className="btn btn-primary btn-sm" onClick={download}>
              <Download size={14} aria-hidden />
              Download
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className={`modal-body ${zoomed ? 'zoomed' : ''}`}>
          {hasPrev && onSelectFile && (
            <button
              type="button"
              className="lightbox-nav lightbox-prev"
              onClick={() => onSelectFile(files[currentIdx - 1]!)}
              aria-label="Previous file"
            >
              <ChevronLeft size={22} />
            </button>
          )}
          {hasNext && onSelectFile && (
            <button
              type="button"
              className="lightbox-nav lightbox-next"
              onClick={() => onSelectFile(files[currentIdx + 1]!)}
              aria-label="Next file"
            >
              <ChevronRight size={22} />
            </button>
          )}

          {error && <p className="auth-error">{error}</p>}
          {!viewUrl && !error && (
            <div className="preview-loading">
              <div className="spinner" aria-hidden />
              <p className="muted">Loading preview…</p>
            </div>
          )}
          {viewUrl && kind === 'image' && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={viewUrl}
              alt={file.originalName}
              className={`preview-img ${zoomed ? 'zoomed' : ''}`}
              onClick={() => setZoomed((z) => !z)}
            />
          )}
          {viewUrl && kind === 'pdf' && (
            <iframe title="PDF preview" src={viewUrl} className="preview-iframe" />
          )}
          {viewUrl && kind === 'video' && (
            <video src={viewUrl} controls className="preview-video" />
          )}
          {viewUrl && kind === 'audio' && (
            <div className="preview-fallback">
              <FileIcon mimeType={file.mimeType} name={file.originalName} size={40} />
              <audio src={viewUrl} controls style={{ width: '100%', maxWidth: 420 }} />
            </div>
          )}
          {viewUrl && kind !== 'image' && kind !== 'pdf' && kind !== 'video' && kind !== 'audio' && (
            <div className="preview-fallback muted">
              <FileIcon mimeType={file.mimeType} name={file.originalName} size={42} />
              <p>No inline preview available for {file.mimeType}.</p>
              <button type="button" className="btn btn-primary" onClick={download}>
                <Download size={15} aria-hidden />
                Download file
              </button>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <span className="muted" style={{ fontSize: '0.8rem' }}>
            {formatBytes(file.sizeBytes)} · {file.mimeType} · {formatFullDate(file.createdAt)}
          </span>
          {files.length > 1 && currentIdx >= 0 && (
            <span className="muted" style={{ fontSize: '0.8rem' }}>
              {currentIdx + 1} / {files.length}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
