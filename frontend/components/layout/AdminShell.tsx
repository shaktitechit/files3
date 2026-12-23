'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  LayoutDashboard,
  Menu,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { UserMenu } from '@/components/layout/UserMenu';
import { usePortal } from '@/components/ui/PortalProvider';

const ADMIN_NAV = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard },
  { href: '/admin/tenants', label: 'Tenants', icon: Building2 },
  { href: '/admin/users', label: 'Users & API keys', icon: Users },
  { href: '/admin/settings', label: 'Portal settings', icon: Settings },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { token, role, hydrated } = useAuth();
  const { settings } = usePortal();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    if (!token) {
      router.replace('/login');
      return;
    }
    if (role !== null && role !== 'admin') {
      router.replace('/dashboard');
    }
  }, [hydrated, token, role, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  if (!hydrated || !token || role === null) {
    return (
      <div className="page-loading">
        <div className="spinner" aria-hidden />
        <p className="muted">Verifying admin access…</p>
      </div>
    );
  }

  if (role !== 'admin') return null;

  return (
    <div className="dashboard-root">
      {mobileOpen && (
        <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} aria-hidden />
      )}

      <aside className={`dashboard-sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-top">
          <Link href="/admin" className="dashboard-brand">
            <span className="brand-badge" aria-hidden>
              <Shield size={16} />
            </span>
            <span className="brand-name">{settings.portalName} Admin</span>
          </Link>
          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="dashboard-nav" aria-label="Admin navigation">
          <div className="nav-group">
            <div className="nav-group-label">Administration</div>
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href !== '/admin' && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`dashboard-nav-link ${active ? 'active' : ''}`}
                >
                  <Icon size={17} className="dashboard-nav-icon" aria-hidden />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="dashboard-sidebar-footer">
          <Link href="/dashboard" className="btn btn-ghost sidebar-logout">
            <ArrowLeft size={15} aria-hidden />
            <span>Back to Filesystem</span>
          </Link>
        </div>
      </aside>

      <div className="dashboard-shell-body">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn mobile-only"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <span className="badge" style={{ color: 'var(--accent)' }}>
              <Shield size={12} aria-hidden />
              Administrator
            </span>
          </div>
          <div className="topbar-actions">
            <Link href="/dashboard" className="btn btn-sm">
              Filesystem UI
            </Link>
            <UserMenu />
          </div>
        </header>

        <main className="dashboard-main">{children}</main>
      </div>
    </div>
  );
}
