'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { apiLogin } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { AuthShell } from '@/components/auth/AuthShell';
import { useToast } from '@/components/ui/ToastProvider';

export default function LoginPage() {
  const { login, token, hydrated } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (hydrated && token) router.replace('/dashboard');
  }, [hydrated, token, router]);

  if (hydrated && token) {
    return (
      <div className="page-loading">
        <div className="spinner" aria-hidden />
        <p className="muted">Redirecting to dashboard…</p>
      </div>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const r = await apiLogin({ email: email.trim(), password });
      login(r.accessToken, email.trim());
      toast.success('Signed in');
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell title="Sign in" subtitle="Access your workspace scopes, files, and API keys.">
      <form onSubmit={onSubmit} className="auth-form">
        <div className="field-group">
          <label htmlFor="email">Email</label>
          <div className="input-with-icon">
            <Mail size={15} className="input-left-icon" aria-hidden />
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="field-group">
          <label htmlFor="password">Password</label>
          <div className="input-with-icon">
            <Lock size={15} className="input-left-icon" aria-hidden />
            <input
              id="password"
              type={showPw ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              className="icon-btn input-right-btn"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? 'Hide password' : 'Show password'}
            >
              {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary auth-submit" disabled={pending}>
          <span>{pending ? 'Signing in…' : 'Sign in'}</span>
          <ArrowRight size={15} aria-hidden />
        </button>
      </form>

      <div className="auth-switch muted">
        Accounts are provisioned by your workspace administrator.{' '}
        <Link href="/" className="linkish">
          Home
        </Link>
      </div>
    </AuthShell>
  );
}
