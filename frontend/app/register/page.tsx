'use client';

import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { AuthShell } from '@/components/auth/AuthShell';

export default function RegisterDisabledPage() {
  return (
    <AuthShell
      title="Registration disabled"
      subtitle="Self-service account creation is turned off for this workspace."
    >
      <div className="stack" style={{ marginTop: '1.25rem' }}>
        <div className="panel" style={{ padding: '1rem', display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
          <ShieldAlert size={18} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
          <p className="muted" style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.55 }}>
            New organizations and user accounts are created by an administrator via the{' '}
            <strong>Admin Panel</strong>. If you already have credentials, sign in below.
          </p>
        </div>
        <Link href="/login" className="btn btn-primary auth-submit">
          Go to Sign in
        </Link>
      </div>
    </AuthShell>
  );
}
