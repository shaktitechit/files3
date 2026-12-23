'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Terminal,
  Trash2,
} from 'lucide-react';
import { createApiKey, getApiKeyStatus, revokeApiKey } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { DEFAULT_RESOURCE_ID, useResourceScope } from '@/lib/resource-context';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/ToastProvider';

const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

type SnippetTab = 'curl' | 'node' | 'upload';

export default function ApiAccessPage() {
  const { token } = useAuth();
  const { resourceType, resourceId, hydrated } = useResourceScope();
  const toast = useToast();

  const [status, setStatus] = useState<{ active: boolean; hint: string | null } | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'rotate' | 'revoke' | null>(null);
  const [tab, setTab] = useState<SnippetTab>('curl');

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    const s = await getApiKeyStatus(token);
    setStatus(s);
  }, [token]);

  useEffect(() => {
    if (!token || !hydrated) return;
    void load().catch((e) => setError(e instanceof Error ? e.message : 'Failed to load status'));
  }, [token, hydrated, load]);

  if (!token || !hydrated) return null;

  const effectiveId = resourceId || DEFAULT_RESOURCE_ID;
  const listUrl = `${apiBase}/files?resource_type=${encodeURIComponent(resourceType)}&resource_id=${encodeURIComponent(effectiveId)}`;

  const snippets: Record<SnippetTab, string> = {
    curl: `curl -sS -H "X-Api-Key: YOUR_KEY" \\\n  "${listUrl}"`,
    node: `const res = await fetch("${listUrl}", {\n  headers: { "X-Api-Key": process.env.FS_API_KEY }\n});\nconst { items, nextCursor } = await res.json();`,
    upload: `# 1. Initiate presigned upload\ncurl -sS -X POST "${apiBase}/files/upload/initiate" \\\n  -H "X-Api-Key: YOUR_KEY" -H "Content-Type: application/json" \\\n  -d '{"originalName":"doc.pdf","sizeBytes":1024,"mimeType":"application/pdf","resourceType":"${resourceType}","resourceId":"${effectiveId}"}'`,
  };

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error('Failed to copy');
    }
  }

  async function handleGenerateOrRotate() {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const r = await createApiKey(token);
      setRevealed(r.apiKey);
      await load();
      toast.success(status?.active ? 'API key rotated' : 'API key generated');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create key');
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  }

  async function handleRevoke() {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await revokeApiKey(token);
      setRevealed(null);
      await load();
      toast.success('API key revoked');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to revoke key');
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  }

  return (
    <div className="dashboard-page">
      <header className="page-header-row">
        <div>
          <h1>API access</h1>
          <p className="muted">
            Authenticate server-to-server requests with <code className="inline-code">X-Api-Key</code>.
            Files uploaded via API share your tenant and appear in{' '}
            <Link href="/dashboard/files" className="linkish">
              Files
            </Link>
            .
          </p>
        </div>
        <Link href="/dashboard/settings" className="btn">
          Scope settings
        </Link>
      </header>

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}

      <div className="dev-grid">
        <section className="panel dev-card">
          <div className="dev-card-head">
            <div className="row">
              <KeyRound size={18} className="scope-folder-icon" aria-hidden />
              <h2>Per-user API key</h2>
            </div>
            <span className={`badge ${status?.active ? 'status-ready' : ''}`}>
              {status?.active ? (
                <>
                  <CheckCircle2 size={12} aria-hidden />
                  Active
                </>
              ) : (
                'Not configured'
              )}
            </span>
          </div>

          <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
            {status?.active ? (
              <>
                Current key hint: <code className="inline-code">{status.hint}</code>. The full secret
                is shown only once upon creation or rotation.
              </>
            ) : (
              'Generate a key to call /api/files/* endpoints from backend services or scripts.'
            )}
          </p>

          {revealed && (
            <div className="api-key-reveal">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="row" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                  <ShieldAlert size={15} aria-hidden />
                  Copy now — this secret will not be shown again
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setRevealed(null)}
                >
                  Dismiss
                </button>
              </div>
              <pre className="api-key-pre">{revealed}</pre>
              <div className="row">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void copy(revealed, 'API key')}
                >
                  <Copy size={14} aria-hidden />
                  Copy API key
                </button>
              </div>
            </div>
          )}

          <div className="row" style={{ marginTop: '0.25rem' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => {
                if (status?.active) setConfirmAction('rotate');
                else void handleGenerateOrRotate();
              }}
            >
              <RefreshCw size={14} className={busy ? 'spin' : ''} aria-hidden />
              {status?.active ? 'Rotate API key' : 'Generate API key'}
            </button>
            {status?.active && (
              <button
                type="button"
                className="btn btn-ghost danger-text"
                disabled={busy}
                onClick={() => setConfirmAction('revoke')}
              >
                <Trash2 size={14} aria-hidden />
                Revoke key
              </button>
            )}
          </div>
        </section>

        <section className="panel dev-card">
          <div className="dev-card-head">
            <div className="row">
              <Terminal size={18} className="scope-folder-icon" aria-hidden />
              <h2>Quickstart snippets</h2>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void copy(snippets[tab], 'Snippet')}
            >
              <Copy size={13} aria-hidden />
              Copy
            </button>
          </div>

          <div className="filter-pills" role="tablist">
            {(
              [
                ['curl', 'cURL (List)'],
                ['node', 'Node.js fetch'],
                ['upload', 'Presigned Upload'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                className={`pill ${tab === k ? 'active' : ''}`}
                onClick={() => setTab(k)}
              >
                {label}
              </button>
            ))}
          </div>

          <pre className="code-block">{snippets[tab]}</pre>

          <p className="muted" style={{ margin: 0, fontSize: '0.8rem' }}>
            Pre-filled with active scope <code className="inline-code">{resourceType}</code> /{' '}
            <code className="inline-code">{effectiveId}</code>.
          </p>
        </section>
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        danger
        busy={busy}
        title={confirmAction === 'rotate' ? 'Rotate API key?' : 'Revoke API key?'}
        description={
          confirmAction === 'rotate'
            ? 'The existing key will stop working immediately once a new key is generated.'
            : 'All server-to-server requests using this key will fail until you generate a new one.'
        }
        confirmLabel={confirmAction === 'rotate' ? 'Rotate key' : 'Revoke key'}
        onConfirm={() => {
          if (confirmAction === 'rotate') void handleGenerateOrRotate();
          else void handleRevoke();
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
