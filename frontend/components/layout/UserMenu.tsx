'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, KeyRound, LogOut, Moon, Settings, Shield, Sun } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/components/ui/ThemeProvider';
import { useResourceScope } from '@/lib/resource-context';
import { shortId } from '@/lib/format';

export function UserMenu() {
  const { email, role, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { resourceType, resourceId } = useResourceScope();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const initial = (email?.[0] ?? 'U').toUpperCase();

  return (
    <div className="user-menu-wrap" ref={rootRef}>
      <button
        type="button"
        className="user-menu-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={email ?? 'Account menu'}
      >
        <span className="user-avatar" aria-hidden>
          {initial}
        </span>
        <span className="user-menu-email">{email ?? 'Account'}</span>
        <ChevronDown size={14} className="muted" aria-hidden />
      </button>

      {open && (
        <div className="user-menu-dropdown panel" role="menu">
          <div className="user-menu-head">
            <div className="user-menu-signed">Signed in as</div>
            <div className="user-menu-addr" title={email ?? undefined}>
              {email ?? 'Signed in'}
            </div>
            <div className="user-menu-scope muted">
              Scope: <code className="inline-code">{resourceType}</code> /{' '}
              <code className="inline-code">{shortId(resourceId, 6, 4)}</code>
            </div>
          </div>

          <div className="user-menu-items">
            {role === 'admin' && (
              <Link
                href="/admin"
                className="user-menu-item"
                role="menuitem"
                onClick={() => setOpen(false)}
              >
                <Shield size={15} style={{ color: 'var(--accent)' }} aria-hidden />
                <span>Admin panel</span>
              </Link>
            )}
            <Link
              href="/dashboard/settings"
              className="user-menu-item"
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              <Settings size={15} aria-hidden />
              <span>Scope &amp; account</span>
            </Link>
            <Link
              href="/dashboard/api"
              className="user-menu-item"
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              <KeyRound size={15} aria-hidden />
              <span>API access</span>
            </Link>
            <button
              type="button"
              className="user-menu-item"
              role="menuitem"
              onClick={() => {
                toggleTheme();
                setOpen(false);
              }}
            >
              {theme === 'dark' ? <Sun size={15} aria-hidden /> : <Moon size={15} aria-hidden />}
              <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
            </button>
          </div>

          <div className="user-menu-foot">
            <button
              type="button"
              className="user-menu-item danger-text"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                logout();
                router.push('/login');
              }}
            >
              <LogOut size={15} aria-hidden />
              <span>Log out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
