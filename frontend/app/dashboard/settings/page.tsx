'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, FolderCog, Info, RotateCcw, Sparkles, User } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { DEFAULT_RESOURCE_ID, useResourceScope } from '@/lib/resource-context';
import { useToast } from '@/components/ui/ToastProvider';

const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

function generateObjectId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export default function SettingsPage() {
  const { email } = useAuth();
  const { resourceType, resourceId, setResourceType, setResourceId, hydrated } = useResourceScope();
  const toast = useToast();

  const [rt, setRt] = useState('facility');
  const [rid, setRid] = useState(DEFAULT_RESOURCE_ID);

  useEffect(() => {
    if (!hydrated) return;
    setRt(resourceType);
    setRid(resourceId);
  }, [hydrated, resourceType, resourceId]);

  if (!hydrated) return null;

  const isValidHex = /^[a-fA-F0-9]{24}$/.test(rid.trim());

  function saveScope(e: React.FormEvent) {
    e.preventDefault();
    const nextRt = rt.trim() || 'facility';
    const nextRid = rid.trim() || DEFAULT_RESOURCE_ID;
    if (!/^[a-fA-F0-9]{24}$/.test(nextRid)) {
      toast.error('resource_id must be a 24-character hex ObjectId');
      return;
    }
    setResourceType(nextRt);
    setResourceId(nextRid.toLowerCase());
    toast.success(`Default scope saved (${nextRt})`);
  }

  return (
    <div className="dashboard-page">
      <header className="page-header-row">
        <div>
          <h1>Scope &amp; account</h1>
          <p className="muted">
            Configure the default <code className="inline-code">resource_type</code> and{' '}
            <code className="inline-code">resource_id</code> used for uploads and API examples.
          </p>
        </div>
        <Link href="/dashboard/files" className="btn">
          Browse scopes
        </Link>
      </header>

      <div className="dev-grid">
        <form className="panel dev-card" onSubmit={saveScope}>
          <div className="dev-card-head">
            <div className="row">
              <FolderCog size={18} className="scope-folder-icon" aria-hidden />
              <h2>Default resource scope</h2>
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="rt">resource_type</label>
            <input
              id="rt"
              type="text"
              value={rt}
              onChange={(e) => setRt(e.target.value)}
              placeholder="facility"
            />
          </div>

          <div className="field-group">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <label htmlFor="rid">resource_id (24-char ObjectId)</label>
              <button
                type="button"
                className="linkish"
                style={{ fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                onClick={() => setRid(generateObjectId())}
              >
                <Sparkles size={12} aria-hidden />
                Generate new
              </button>
            </div>
            <input
              id="rid"
              type="text"
              value={rid}
              onChange={(e) => setRid(e.target.value)}
              placeholder={DEFAULT_RESOURCE_ID}
            />
            {!isValidHex && (
              <span className="upload-error">Must be 24 hexadecimal characters (0–9, a–f).</span>
            )}
          </div>

          <div className="row" style={{ marginTop: '0.25rem' }}>
            <button type="submit" className="btn btn-primary" disabled={!isValidHex}>
              <Check size={14} aria-hidden />
              Save scope
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setRt('facility');
                setRid(DEFAULT_RESOURCE_ID);
              }}
            >
              <RotateCcw size={14} aria-hidden />
              Reset default
            </button>
          </div>
        </form>

        <div className="stack">
          <section className="panel dev-card">
            <div className="dev-card-head">
              <div className="row">
                <User size={18} className="scope-folder-icon" aria-hidden />
                <h2>Account &amp; environment</h2>
              </div>
            </div>
            <dl className="inspector-meta" style={{ borderTop: 'none', paddingTop: 0 }}>
              <div>
                <dt>Signed in as</dt>
                <dd>{email ?? '—'}</dd>
              </div>
              <div>
                <dt>API endpoint</dt>
                <dd>
                  <code className="inline-code">{apiBase}</code>
                </dd>
              </div>
              <div>
                <dt>Active scope</dt>
                <dd>
                  <code className="inline-code">
                    {resourceType} / {resourceId.slice(0, 8)}…
                  </code>
                </dd>
              </div>
            </dl>
          </section>

          <section className="panel dev-card">
            <div className="dev-card-head">
              <div className="row">
                <Info size={18} className="scope-folder-icon" aria-hidden />
                <h2>Storage &amp; upload notes</h2>
              </div>
            </div>
            <ul className="muted" style={{ margin: 0, paddingLeft: '1.15rem', fontSize: '0.86rem', lineHeight: 1.6 }}>
              <li>Uploads go directly to your configured object storage (MinIO or AWS S3) via presigned URLs.</li>
              <li>Files larger than the server multipart threshold require the multipart upload API.</li>
              <li>Preview and download URLs are short-lived and cached briefly in memory for fast navigation.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
