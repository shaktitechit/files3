'use client';

import { useCallback, useState } from 'react';
import { CheckCircle2, Play, Trash2, UploadCloud, X } from 'lucide-react';
import { completeUpload, getFile, initiateUpload } from '@/lib/api';
import { inferMimeType } from '@/lib/mime';
import { formatBytes } from '@/lib/format';
import { FileIcon } from '@/components/ui/FileIcon';
import { useToast } from '@/components/ui/ToastProvider';

export type UploadItem = {
  localId: string;
  file: File;
  progress: number;
  status:
    | 'queued'
    | 'initiating'
    | 'uploading'
    | 'verifying'
    | 'processing'
    | 'completed'
    | 'failed';
  remoteFileId?: string;
  error?: string;
};

function randomId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function FileUploader(props: {
  token: string;
  resourceType: string;
  resourceId: string;
  onUploaded?: () => void;
}) {
  const toast = useToast();
  const [items, setItems] = useState<UploadItem[]>([]);

  const pushItems = useCallback((files: FileList | File[]) => {
    const next: UploadItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i]!;
      next.push({
        localId: randomId(),
        file,
        progress: 0,
        status: 'queued',
      });
    }
    setItems((prev) => [...prev, ...next]);
  }, []);

  const processOne = async (item: UploadItem) => {
    setItems((prev) =>
      prev.map((x) => (x.localId === item.localId ? { ...x, status: 'initiating', error: undefined } : x)),
    );
    try {
      const mimeType = inferMimeType(item.file.name, item.file.type);
      const session = await initiateUpload(props.token, {
        originalName: item.file.name,
        sizeBytes: item.file.size,
        mimeType,
        resourceType: props.resourceType,
        resourceId: props.resourceId,
      });

      const putUrl = session.presignedUrl;
      if (session.uploadMode !== 'single' || !putUrl) {
        const maxMb = session.singlePartMaxBytes
          ? Math.round(session.singlePartMaxBytes / (1024 * 1024))
          : 5;
        throw new Error(
          `Exceeds single-upload limit (${maxMb} MB). Increase MULTIPART_THRESHOLD_BYTES on the server.`,
        );
      }

      setItems((prev) =>
        prev.map((x) =>
          x.localId === item.localId ? { ...x, status: 'uploading', remoteFileId: session.fileId } : x,
        ),
      );

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', putUrl);
        xhr.setRequestHeader('Content-Type', mimeType);
        xhr.upload.onprogress = (ev) => {
          if (!ev.lengthComputable) return;
          const pct = Math.round((ev.loaded / ev.total) * 100);
          setItems((prev) =>
            prev.map((x) => (x.localId === item.localId ? { ...x, progress: pct } : x)),
          );
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Upload failed: ${xhr.status}`));
        };
        xhr.onerror = () => reject(new Error('Network error during upload'));
        xhr.send(item.file);
      });

      setItems((prev) =>
        prev.map((x) => (x.localId === item.localId ? { ...x, status: 'verifying' } : x)),
      );

      await completeUpload(props.token, { fileId: session.fileId });

      setItems((prev) =>
        prev.map((x) =>
          x.localId === item.localId ? { ...x, status: 'processing', progress: 100 } : x,
        ),
      );

      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 400));
        const data = await getFile(props.token, session.fileId);
        if (data.status === 'ready') {
          setItems((prev) =>
            prev.map((x) =>
              x.localId === item.localId ? { ...x, status: 'completed' } : x,
            ),
          );
          return true;
        }
      }
      setItems((prev) =>
        prev.map((x) =>
          x.localId === item.localId ? { ...x, status: 'completed' } : x,
        ),
      );
      return true;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Upload failed';
      setItems((prev) =>
        prev.map((x) =>
          x.localId === item.localId ? { ...x, status: 'failed', error: message } : x,
        ),
      );
      return false;
    }
  };

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    pushItems(files);
    e.target.value = '';
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) pushItems(e.dataTransfer.files);
  };

  const startQueue = async () => {
    const pending = items.filter((i) => i.status === 'queued' || i.status === 'failed');
    if (pending.length === 0) return;
    let okCount = 0;
    for (const p of pending) {
      if (await processOne(p)) okCount += 1;
    }
    if (okCount > 0) {
      toast.success(`Uploaded ${okCount} file${okCount === 1 ? '' : 's'}`);
      props.onUploaded?.();
    }
  };

  const queuedCount = items.filter((i) => i.status === 'queued' || i.status === 'failed').length;

  return (
    <div className="stack">
      <div
        className="dropzone"
        onDragOver={(e) => {
          e.preventDefault();
          e.currentTarget.classList.add('drag');
        }}
        onDragLeave={(e) => e.currentTarget.classList.remove('drag')}
        onDrop={(e) => {
          e.currentTarget.classList.remove('drag');
          onDrop(e);
        }}
      >
        <div className="dropzone-icon" aria-hidden>
          <UploadCloud size={32} />
        </div>
        <h3>Drag &amp; drop files here</h3>
        <p className="muted" style={{ margin: '0.25rem 0 0.9rem', fontSize: '0.88rem' }}>
          Uploading directly to storage under <code>{props.resourceType}</code> /{' '}
          <code>{props.resourceId}</code>
        </p>
        <label style={{ display: 'inline-block' }}>
          <span className="btn btn-primary">Choose files</span>
          <input type="file" multiple hidden onChange={onPick} />
        </label>
      </div>

      {items.length > 0 && (
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void startQueue()}
              disabled={queuedCount === 0}
            >
              <Play size={14} aria-hidden />
              Upload {queuedCount > 0 ? `${queuedCount} file${queuedCount === 1 ? '' : 's'}` : 'queue'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setItems((prev) => prev.filter((x) => x.status !== 'completed'))}
            >
              <Trash2 size={14} aria-hidden />
              Clear completed
            </button>
          </div>
          <span className="muted" style={{ fontSize: '0.8rem' }}>
            {items.length} in queue
          </span>
        </div>
      )}

      <ul className="upload-queue-list">
        {items.map((it) => (
          <li key={it.localId} className="panel upload-queue-item">
            <div className="upload-queue-top">
              <div className="row" style={{ minWidth: 0 }}>
                <FileIcon mimeType={inferMimeType(it.file.name, it.file.type)} name={it.file.name} size={18} />
                <div style={{ minWidth: 0 }}>
                  <div className="upload-queue-name" title={it.file.name}>
                    {it.file.name}
                  </div>
                  <div className="muted" style={{ fontSize: '0.75rem' }}>
                    {formatBytes(it.file.size)}
                  </div>
                </div>
              </div>
              <div className="row">
                <span className={`badge status-${it.status}`}>
                  {it.status === 'completed' && <CheckCircle2 size={12} aria-hidden />}
                  {it.status}
                </span>
                {it.status === 'queued' && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setItems((prev) => prev.filter((x) => x.localId !== it.localId))}
                    aria-label="Remove from queue"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>
            <div className="progress-track" style={{ marginTop: '0.55rem' }}>
              <div
                className={`progress-fill ${it.status === 'failed' ? 'error' : ''}`}
                style={{ width: `${it.progress}%` }}
              />
            </div>
            {it.error && <p className="upload-error">{it.error}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
