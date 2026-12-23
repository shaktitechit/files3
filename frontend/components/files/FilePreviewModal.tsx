'use client';

import { useEffect, useState } from 'react';
import type { FileItem } from '@/lib/api';
import { getDownloadUrl, getViewUrl } from '@/lib/api';
import { isLikelyImage } from '@/lib/mime';

type Props = {
  token: string;
  file: FileItem | null;
  onClose: () => void;
};

export function FilePreviewModal({ token, file, onClose }: Props) {
  const [viewUrl, setViewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setViewUrl(null);
      return;
    }
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const { url } = await getViewUrl(token, file.id);
        if (!cancelled) setViewUrl(url);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load preview');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, file]);

  if (!file) return null;

  const isImage = isLikelyImage(file);
  const isPdf = file.mimeType === 'application/pdf';

  async function download() {
    if (!file) return;
    try {
      const { url } = await getDownloadUrl(token, file.id);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed');
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{file.originalName}</h2>
          <button type="button" className="btn btn-ghost modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="modal-body">
          {error && <p className="auth-error">{error}</p>}
          {viewUrl && isImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={viewUrl} alt="" className="preview-img" />
          )}
          {viewUrl && isPdf && (
            <iframe title="PDF preview" src={viewUrl} className="preview-iframe" />
          )}
          {viewUrl && !isImage && !isPdf && (
            <div className="preview-fallback muted">
              <p>No inline preview for this type ({file.mimeType}).</p>
              <button type="button" className="btn btn-primary" onClick={download}>
                Download
              </button>
            </div>
          )}
          {!viewUrl && !error && <p className="muted">Loading preview…</p>}
        </div>
        <div className="modal-footer row">
          <span className="muted" style={{ fontSize: '0.8rem' }}>
            {(file.sizeBytes / 1024).toFixed(1)} KB · {file.status}
          </span>
          <button type="button" className="btn btn-primary" onClick={download}>
            Download
          </button>
        </div>
      </div>
    </div>
  );
}
