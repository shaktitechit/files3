'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  UploadCloud,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { UserMenu } from '@/components/layout/UserMenu';
import { PortalBrand } from '@/components/ui/PortalBrand';
import { shortId } from '@/lib/format';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { href: '/dashboard/files', label: 'Files', icon: FolderKanban },
      { href: '/dashboard/upload', label: 'Upload', icon: UploadCloud },
    ],
  },
  {
    label: 'Developer',
    items: [
      { href: '/dashboard/api', label: 'API access', icon: KeyRound },
      { href: '/dashboard/settings', label: 'Scope & account', icon: Settings },
    ],
  },
];

type Crumb = { label: string; href?: string };

function buildBreadcrumbs(pathname: string): Crumb[] {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] !== 'dashboard') return [{ label: 'Dashboard', href: '/dashboard' }];
  if (parts.length === 1) return [{ label: 'Overview' }];

  const section = parts[1];
  if (section === 'files') {
    if (parts[2] === 'scope' && parts[3] && parts[4]) {
      const rt = decodeURIComponent(parts[3]);
      const rid = decodeURIComponent(parts[4]);
      return [
        { label: 'Files', href: '/dashboard/files' },
        { label: rt },
        { label: shortId(rid, 8, 4) },
      ];
    }
    return [{ label: 'Files' }];
  }
  if (section === 'upload') return [{ label: 'Upload' }];
  if (section === 'api') return [{ label: 'API access' }];
  if (section === 'settings') return [{ label: 'Scope & account' }];
  return [{ label: 'Dashboard', href: '/dashboard' }];
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { token, hydrated } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    if (!token) router.replace('/login');
  }, [hydrated, token, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const crumbs = useMemo(() => buildBreadcrumbs(pathname), [pathname]);

  if (!hydrated || !token) {
    return (
      <div className="page-loading">
        <div className="spinner" aria-hidden />
        <p className="muted">{!hydrated ? 'Loading workspace…' : 'Redirecting to login…'}</p>
      </div>
    );
  }

  return (
    <div className={`dashboard-root ${collapsed ? 'sidebar-collapsed' : ''}`}>
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
      )}

      <aside className={`dashboard-sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-top">
          <Link href="/dashboard" className="dashboard-brand">
            <PortalBrand showName={!collapsed} size={16} />
          </Link>
          <button
            type="button"
            className="icon-btn desktop-only"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="dashboard-nav" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="nav-group">
              {!collapsed && <div className="nav-group-label">{group.label}</div>}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== '/dashboard' && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    className={`dashboard-nav-link ${active ? 'active' : ''}`}
                  >
                    <Icon size={17} className="dashboard-nav-icon" aria-hidden />
                    {!collapsed && <span>{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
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
            <nav className="breadcrumbs" aria-label="Breadcrumb">
              {crumbs.map((c, idx) => (
                <span key={`${c.label}-${idx}`} className="crumb-item">
                  {idx > 0 && <ChevronRight size={14} className="crumb-sep" aria-hidden />}
                  {c.href ? (
                    <Link href={c.href} className="crumb-link">
                      {c.label}
                    </Link>
                  ) : (
                    <span className="crumb-current">{c.label}</span>
                  )}
                </span>
              ))}
            </nav>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="cmd-trigger"
              onClick={() => setCmdOpen(true)}
              title="Search scopes & commands (⌘K)"
            >
              <Search size={14} aria-hidden />
              <span className="cmd-trigger-text">Quick jump…</span>
              <kbd className="kbd">⌘K</kbd>
            </button>
            <Link href="/dashboard/upload" className="btn btn-primary btn-sm">
              <UploadCloud size={15} aria-hidden />
              <span>Upload</span>
            </Link>
            <UserMenu />
          </div>
        </header>

        <main className="dashboard-main">{children}</main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
