'use client';

import { useCallback, useState } from 'react';
import { completeUpload, getFile, initiateUpload } from '@/lib/api';
import { inferMimeType } from '@/lib/mime';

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
      prev.map((x) => (x.localId === item.localId ? { ...x, status: 'initiating' } : x)),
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
          `This file is larger than the single-upload limit (${maxMb} MB). Increase MULTIPART_THRESHOLD_BYTES on the server or use the multipart upload API.`,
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

      const poll = async () => {
        for (let i = 0; i < 40; i++) {
          await new Promise((r) => setTimeout(r, 500));
          const data = await getFile(props.token, session.fileId);
          if (data.status === 'ready') {
            setItems((prev) =>
              prev.map((x) =>
                x.localId === item.localId ? { ...x, status: 'completed' } : x,
              ),
            );
            return;
          }
        }
        setItems((prev) =>
          prev.map((x) =>
            x.localId === item.localId ? { ...x, status: 'completed', error: 'Timed out polling' } : x,
          ),
        );
      };
      void poll();
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Upload failed';
      setItems((prev) =>
        prev.map((x) =>
          x.localId === item.localId ? { ...x, status: 'failed', error: message } : x,
        ),
      );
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
    const pending = items.filter((i) => i.status === 'queued');
    for (const p of pending) {
      await processOne(p);
    }
    if (pending.length > 0) {
      props.onUploaded?.();
    }
  };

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
        <p>Drag files here or</p>
        <label style={{ marginTop: '0.5rem', display: 'inline-block' }}>
          <span className="btn btn-primary">Choose files</span>
          <input type="file" multiple hidden onChange={onPick} />
        </label>
      </div>
      {items.length > 0 && (
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={startQueue}>
            Upload queued files
          </button>
          <span className="muted">Single-part PUT flow (files under multipart threshold).</span>
        </div>
      )}
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }} className="stack">
        {items.map((it) => (
          <li key={it.localId} className="panel" style={{ padding: '0.75rem 1rem' }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>{it.file.name}</strong>
              <span className="badge">{it.status}</span>
            </div>
            <div className="progress" style={{ marginTop: '0.5rem' }}>
              <div style={{ width: `${it.progress}%` }} />
            </div>
            {it.error && <p style={{ color: 'var(--danger)', margin: '0.35rem 0 0' }}>{it.error}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
