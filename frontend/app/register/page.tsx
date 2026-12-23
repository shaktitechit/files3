'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiRegister } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function RegisterPage() {
  const { login, token, hydrated } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (hydrated && token) router.replace('/dashboard');
  }, [hydrated, token, router]);

  if (hydrated && token) {
    return (
      <div className="page-loading">
        <p className="muted">Redirecting…</p>
      </div>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const r = await apiRegister({
        email: email.trim(),
        password,
        tenantName: tenantName.trim(),
        name: name.trim() || undefined,
      });
      login(r.accessToken, email);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card panel">
        <h1 className="auth-title">Create account</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          Creates your organization (tenant) and user in one step.
        </p>
        <form onSubmit={onSubmit} className="stack" style={{ marginTop: '1.25rem' }}>
          <div className="field">
            <label htmlFor="tenantName">Organization name</label>
            <input
              id="tenantName"
              value={tenantName}
              onChange={(e) => setTenantName(e.target.value)}
              required
              placeholder="Acme Inc"
            />
          </div>
          <div className="field">
            <label htmlFor="name">Your name (optional)</label>
            <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane" />
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password (min 8 characters)</label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>
          {error && (
            <div className="auth-error" role="alert">
              <p style={{ margin: 0 }}>{error}</p>
              {/already registered/i.test(error) && (
                <p style={{ margin: '0.5rem 0 0', fontSize: '0.9rem' }}>
                  Use <Link href="/login">Sign in</Link> with this email, or register with a different address.
                </p>
              )}
            </div>
          )}
          <button type="submit" className="btn btn-primary btn-block" disabled={pending}>
            {pending ? 'Creating…' : 'Create account'}
          </button>
        </form>
        <p className="muted" style={{ marginTop: '1rem', textAlign: 'center' }}>
          Already have an account? <Link href="/login">Sign in</Link>
        </p>
        <p className="muted" style={{ textAlign: 'center', fontSize: '0.85rem' }}>
          <Link href="/">← Back to home</Link>
        </p>
      </div>
    </div>
  );
}
