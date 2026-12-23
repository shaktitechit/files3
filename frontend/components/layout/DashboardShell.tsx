'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/lib/auth-context';

const nav = [
  { href: '/dashboard', label: 'Overview', icon: '◉' },
  { href: '/dashboard/upload', label: 'Upload', icon: '↑' },
  { href: '/dashboard/files', label: 'Files', icon: '▤' },
  { href: '/dashboard/api', label: 'API access', icon: '⌗' },
  { href: '/dashboard/settings', label: 'Scope & account', icon: '⚙' },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { token, email, hydrated, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!hydrated) return;
    if (!token) router.replace('/login');
  }, [hydrated, token, router]);

  if (!hydrated) {
    return (
      <div className="page-loading">
        <p className="muted">Loading…</p>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="page-loading">
        <p className="muted">Redirecting to login…</p>
      </div>
    );
  }

  return (
    <div className="dashboard-root">
      <aside className="dashboard-sidebar">
        <div className="dashboard-brand">
          <Link href="/dashboard">FileManager</Link>
        </div>
        <nav className="dashboard-nav">
          {nav.map((item) => {
            const active = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`dashboard-nav-link ${active ? 'active' : ''}`}
              >
                <span className="dashboard-nav-icon" aria-hidden>
                  {item.icon}
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="dashboard-sidebar-footer">
          <div className="dashboard-user muted">{email ?? 'Signed in'}</div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              logout();
              router.push('/login');
            }}
          >
            Log out
          </button>
        </div>
      </aside>
      <main className="dashboard-main">{children}</main>
    </div>
  );
}
