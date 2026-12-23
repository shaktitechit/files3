'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Folder,
  KeyRound,
  LayoutDashboard,
  Moon,
  Search,
  Settings,
  Sun,
  UploadCloud,
  X,
} from 'lucide-react';
import type { ScopeSummary } from '@/lib/api';
import { listScopes } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/components/ui/ThemeProvider';
import { shortId } from '@/lib/format';

type Props = {
  open: boolean;
  onClose: () => void;
};

type CommandAction = {
  id: string;
  label: string;
  hint?: string;
  group: 'Navigation' | 'Scopes' | 'Actions';
  icon: React.ReactNode;
  run: () => void;
};

export function CommandPalette({ open, onClose }: Props) {
  const router = useRouter();
  const { token } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [scopes, setScopes] = useState<ScopeSummary[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return;
    }
    if (!token) return;
    let cancelled = false;
    listScopes(token)
      .then((d) => {
        if (!cancelled) setScopes(d.items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, token]);

  const actions = useMemo<CommandAction[]>(() => {
    const go = (href: string) => () => {
      onClose();
      router.push(href);
    };

    const navItems: CommandAction[] = [
      { id: 'nav-overview', label: 'Go to Overview', group: 'Navigation', icon: <LayoutDashboard size={15} />, run: go('/dashboard') },
      { id: 'nav-files', label: 'Go to All Scopes', group: 'Navigation', icon: <Folder size={15} />, run: go('/dashboard/files') },
      { id: 'nav-upload', label: 'Upload Files', group: 'Navigation', icon: <UploadCloud size={15} />, run: go('/dashboard/upload') },
      { id: 'nav-api', label: 'API Access & Keys', group: 'Navigation', icon: <KeyRound size={15} />, run: go('/dashboard/api') },
      { id: 'nav-settings', label: 'Scope & Account Settings', group: 'Navigation', icon: <Settings size={15} />, run: go('/dashboard/settings') },
      {
        id: 'act-theme',
        label: theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        group: 'Actions',
        icon: theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />,
        run: () => {
          toggleTheme();
          onClose();
        },
      },
    ];

    const scopeItems: CommandAction[] = scopes.map((s) => ({
      id: `scope-${s.resourceType}:${s.resourceId}`,
      label: `${s.resourceType} / ${shortId(s.resourceId, 10, 6)}`,
      hint: `${s.fileCount} file${s.fileCount === 1 ? '' : 's'}`,
      group: 'Scopes',
      icon: <Folder size={15} />,
      run: go(`/dashboard/files/scope/${encodeURIComponent(s.resourceType)}/${encodeURIComponent(s.resourceId)}`),
    }));

    const q = query.trim().toLowerCase();
    const all = [...scopeItems, ...navItems];
    if (!q) return all.slice(0, 12);
    return all
      .filter((a) => a.label.toLowerCase().includes(q) || (a.hint && a.hint.toLowerCase().includes(q)))
      .slice(0, 12);
  }, [scopes, query, router, onClose, theme, toggleTheme]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (actions.length ? (i + 1) % actions.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (actions.length ? (i - 1 + actions.length) % actions.length : 0));
      } else if (e.key === 'Enter' && actions[activeIndex]) {
        e.preventDefault();
        actions[activeIndex]!.run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, actions, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop cmd-backdrop"
      role="dialog"
      aria-modal
      aria-label="Command palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cmd-palette panel" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-input-row">
          <Search size={16} className="muted" aria-hidden />
          <input
            autoFocus
            type="text"
            className="cmd-input"
            placeholder="Jump to scope, page, or action…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>
        <div className="cmd-list" role="listbox">
          {actions.length === 0 ? (
            <p className="cmd-empty muted">No matching scopes or commands.</p>
          ) : (
            actions.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`cmd-item ${idx === activeIndex ? 'active' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={item.run}
              >
                <span className="cmd-item-left">
                  <span className="cmd-item-icon">{item.icon}</span>
                  <span className="cmd-item-label">{item.label}</span>
                </span>
                <span className="cmd-item-right">
                  {item.hint && <span className="cmd-item-hint">{item.hint}</span>}
                  <span className="cmd-item-group">{item.group}</span>
                </span>
              </button>
            ))
          )}
        </div>
        <div className="cmd-footer muted">
          <span>↑↓ Navigate</span>
          <span>↵ Open</span>
          <span>Esc Close</span>
        </div>
      </div>
    </div>
  );
}
