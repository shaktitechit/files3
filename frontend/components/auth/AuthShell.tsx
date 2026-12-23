'use client';

import Link from 'next/link';
import { CheckCircle2, Moon, ShieldCheck, Sun, Zap } from 'lucide-react';
import { useTheme } from '@/components/ui/ThemeProvider';
import { PortalBrand } from '@/components/ui/PortalBrand';

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="auth-shell">
      <button
        type="button"
        className="icon-btn auth-theme-btn"
        onClick={toggleTheme}
        title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        aria-label="Toggle color theme"
      >
        {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
      </button>

      <div className="auth-split">
        <aside className="auth-brand-pane">
          <Link href="/" className="auth-brand-link">
            <PortalBrand size={17} />
          </Link>

          <div className="auth-brand-copy">
            <h2>Direct-to-storage file management</h2>
            <p className="muted">
              Organize files by resource scope, preview media instantly, and integrate with any
              backend via per-user API keys.
            </p>
            <ul className="auth-feature-list">
              <li>
                <Zap size={16} aria-hidden />
                <span>Presigned uploads &amp; downloads direct to S3 / MinIO</span>
              </li>
              <li>
                <ShieldCheck size={16} aria-hidden />
                <span>Multi-tenant isolation with scoped resource IDs</span>
              </li>
              <li>
                <CheckCircle2 size={16} aria-hidden />
                <span>Instant lightbox previews &amp; cursor-paginated explorer</span>
              </li>
            </ul>
          </div>

          <div className="auth-brand-foot muted">
            <Link href="/" className="linkish">
              ← Back to home
            </Link>
          </div>
        </aside>

        <main className="auth-form-pane">
          <div className="auth-card panel">
            <div className="auth-card-head">
              <h1>{title}</h1>
              <p className="muted">{subtitle}</p>
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
