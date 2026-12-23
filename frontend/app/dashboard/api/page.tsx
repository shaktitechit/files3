'use client';

import { useCallback, useEffect, useState } from 'react';
import { createApiKey, getApiKeyStatus, revokeApiKey } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useResourceScope, DEFAULT_RESOURCE_ID } from '@/lib/resource-context';

const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export default function ApiAccessPage() {
  const { token } = useAuth();
  const { resourceType, resourceId, hydrated } = useResourceScope();
  const [status, setStatus] = useState<{ active: boolean; hint: string | null } | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  const listExample = `${apiBase}/files?resource_type=${encodeURIComponent(resourceType)}&resource_id=${encodeURIComponent(resourceId)}`;

  return (
    <div className="dashboard-page">
      <header className="dashboard-page-header">
        <h1>API access</h1>
        <p className="muted">
          Generate a <strong>per-user API key</strong> for your account. Other backends send{' '}
          <code className="inline-code">X-Api-Key</code> instead of logging in. Files use the same tenant as
          this login, so they show up under <strong>Files</strong> with the same{' '}
          <code className="inline-code">resource_type</code> / <code className="inline-code">resource_id</code>{' '}
          (see <a href="/dashboard/settings">Scope & account</a>).
        </p>
      </header>

      {error && <p className="auth-error">{error}</p>}

      <section className="panel stack" style={{ maxWidth: 640 }}>
        <h2 style={{ margin: 0, fontSize: '1rem' }}>Your API key</h2>
        <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
          {status?.active ? (
            <>
              A key is active (<span className="mono">{status.hint}</span>). The full secret is only shown
              once when you generate or rotate.
            </>
          ) : (
            <>No key yet. Generate one to call the file API from another service.</>
          )}
        </p>

        {revealed && (
          <div className="api-key-reveal panel">
            <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
              Copy now — it will not be shown again.
            </p>
            <pre className="api-key-pre">{revealed}</pre>
            <div className="row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  void navigator.clipboard.writeText(revealed);
                }}
              >
                Copy key
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setRevealed(null)}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div className="row" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={async () => {
              if (status?.active && !window.confirm('Rotate the API key? The old key stops working immediately.')) {
                return;
              }
              setBusy(true);
              setError(null);
              try {
                const r = await createApiKey(token);
                setRevealed(r.apiKey);
                await load();
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Failed to create key');
              } finally {
                setBusy(false);
              }
            }}
          >
            {status?.active ? 'Rotate API key' : 'Generate API key'}
          </button>
          {status?.active && (
            <button
              type="button"
              className="btn btn-danger-outline"
              disabled={busy}
              onClick={async () => {
                if (!window.confirm('Revoke the API key? Server-to-server calls will fail until you generate a new key.')) {
                  return;
                }
                setBusy(true);
                setError(null);
                try {
                  await revokeApiKey(token);
                  setRevealed(null);
                  await load();
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Failed to revoke');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Revoke
            </button>
          )}
        </div>
      </section>

      <section className="panel stack" style={{ marginTop: '1.5rem', maxWidth: 720 }}>
        <h2 style={{ margin: 0, fontSize: '1rem' }}>Call from another backend</h2>
        <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
          Replace <code className="inline-code">YOUR_KEY</code> with your full key. Use the same resource pair
          as in the dashboard if you want those uploads listed here.
        </p>
        <pre className="code-block">
          {`curl -sS -H "X-Api-Key: YOUR_KEY" \\
  "${listExample}"`}
        </pre>
        <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
          Current scope in this browser:{' '}
          <code className="inline-code">
            {resourceType} / {resourceId || DEFAULT_RESOURCE_ID}
          </code>
        </p>
      </section>
    </div>
  );
}
