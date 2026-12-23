'use client';

import { Copy, Download, Eye, Trash2, X } from 'lucide-react';
import type { FileItem } from '@/lib/api';
import { formatBytes, formatFullDate } from '@/lib/format';
import { isLikelyImage } from '@/lib/mime';
import { FileIcon } from '@/components/ui/FileIcon';
import { useToast } from '@/components/ui/ToastProvider';

type Props = {
  file: FileItem;
  thumbUrl?: string;
  onPreview: () => void;
  onDownload: () => void;
  onDelete: () => void;
  onClose: () => void;
};

export function FileInspector({
  file,
  thumbUrl,
  onPreview,
  onDownload,
  onDelete,
  onClose,
}: Props) {
  const toast = useToast();
  const isImg = isLikelyImage(file) && file.status === 'ready' && thumbUrl;

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error('Could not copy to clipboard');
    }
  }

  return (
    <aside className="inspector panel" aria-label="File details">
      <div className="inspector-header">
        <span className="inspector-heading">Details</span>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close inspector">
          <X size={16} />
        </button>
      </div>

      <div className="inspector-preview" onClick={onPreview} role="button" tabIndex={0}>
        {isImg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumbUrl} alt={file.originalName} />
        ) : (
          <FileIcon mimeType={file.mimeType} name={file.originalName} size={42} />
        )}
      </div>

      <div className="inspector-title" title={file.originalName}>
        {file.originalName}
      </div>

      <div className="inspector-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={onPreview}>
          <Eye size={14} aria-hidden />
          Preview
        </button>
        <button type="button" className="btn btn-sm" onClick={onDownload}>
          <Download size={14} aria-hidden />
          Download
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm danger-text"
          onClick={onDelete}
          aria-label="Delete file"
        >
          <Trash2 size={14} aria-hidden />
        </button>
      </div>

      <dl className="inspector-meta">
        <div>
          <dt>Size</dt>
          <dd>{formatBytes(file.sizeBytes)}</dd>
        </div>
        <div>
          <dt>Type</dt>
          <dd>{file.mimeType}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            <span className={`badge status-${file.status}`}>{file.status}</span>
          </dd>
        </div>
        <div>
          <dt>Scan</dt>
          <dd>{file.scanStatus}</dd>
        </div>
        <div>
          <dt>Created</dt>
          <dd>{formatFullDate(file.createdAt)}</dd>
        </div>
        <div>
          <dt>File ID</dt>
          <dd className="inspector-copy-row">
            <code className="inline-code">{file.id.slice(0, 12)}…</code>
            <button
              type="button"
              className="icon-btn"
              onClick={() => void copy(file.id, 'File ID')}
              title="Copy File ID"
              aria-label="Copy File ID"
            >
              <Copy size={13} />
            </button>
          </dd>
        </div>
      </dl>
    </aside>
  );
}
