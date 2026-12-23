'use client';

import { useEffect, useState } from 'react';
import { Check, Image as ImageIcon, RotateCcw, Sparkles, UploadCloud, X } from 'lucide-react';
import type { PortalIconName } from '@/lib/api';
import { adminUpdatePortalSettings } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { usePortal } from '@/components/ui/PortalProvider';
import { PortalGlyph } from '@/components/ui/PortalBrand';
import { useToast } from '@/components/ui/ToastProvider';

const ICON_OPTIONS: { id: PortalIconName; label: string }[] = [
  { id: 'hard-drive', label: 'Hard Drive' },
  { id: 'folder', label: 'Folder' },
  { id: 'cloud', label: 'Cloud' },
  { id: 'shield', label: 'Shield' },
  { id: 'database', label: 'Database' },
  { id: 'box', label: 'Box' },
];

function readImageAsDataUrl(file: File, maxBytes = 750_000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`Image must be under ${Math.round(maxBytes / 1024)} KB`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export default function AdminPortalSettingsPage() {
  const { token } = useAuth();
  const { settings, setSettings } = usePortal();
  const toast = useToast();

  const [portalName, setPortalName] = useState(settings.portalName);
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl);
  const [iconName, setIconName] = useState<PortalIconName>(settings.iconName);
  const [faviconUrl, setFaviconUrl] = useState(settings.faviconUrl);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPortalName(settings.portalName);
    setLogoUrl(settings.logoUrl);
    setIconName(settings.iconName);
    setFaviconUrl(settings.faviconUrl);
  }, [settings]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      const updated = await adminUpdatePortalSettings(token, {
        portalName: portalName.trim() || 'FileSystem',
        logoUrl: logoUrl.trim(),
        iconName,
        faviconUrl: faviconUrl.trim(),
      });
      setSettings(updated);
      toast.success('Portal branding saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    if (!token) return;
    setSaving(true);
    try {
      const updated = await adminUpdatePortalSettings(token, {
        portalName: 'FileSystem',
        logoUrl: '',
        iconName: 'hard-drive',
        faviconUrl: '',
      });
      setSettings(updated);
      toast.success('Reset to default branding');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dashboard-page">
      <header className="page-header-row">
        <div>
          <h1>Portal branding &amp; settings</h1>
          <p className="muted">
            Customize the portal name, brand logo, fallback icon, and browser favicon across the
            entire application.
          </p>
        </div>
      </header>

      <div className="dev-grid">
        <form className="panel dev-card" onSubmit={handleSave}>
          <div className="dev-card-head">
            <div className="row">
              <Sparkles size={18} className="scope-folder-icon" aria-hidden />
              <h2>Branding configuration</h2>
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="portal-name">Portal name</label>
            <input
              id="portal-name"
              type="text"
              maxLength={80}
              value={portalName}
              onChange={(e) => setPortalName(e.target.value)}
              placeholder="FileSystem"
              required
            />
          </div>

          <div className="field-group">
            <label>Fallback / brand icon</label>
            <div className="filter-pills">
              {ICON_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`pill ${iconName === opt.id ? 'active' : ''}`}
                  onClick={() => setIconName(opt.id)}
                >
                  <PortalGlyph iconName={opt.id} size={14} />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <label htmlFor="logo-url">Logo URL or upload (optional)</label>
              <div className="row">
                <label className="linkish" style={{ fontSize: '0.78rem', cursor: 'pointer' }}>
                  <UploadCloud size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Upload image
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      try {
                        setLogoUrl(await readImageAsDataUrl(f));
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Invalid image');
                      }
                    }}
                  />
                </label>
                {logoUrl && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setLogoUrl('')}
                    title="Clear logo"
                    aria-label="Clear logo"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>
            <input
              id="logo-url"
              type="text"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://example.com/logo.png or upload above"
            />
          </div>

          <div className="field-group">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <label htmlFor="favicon-url">Browser favicon URL or upload (optional)</label>
              <div className="row">
                <label className="linkish" style={{ fontSize: '0.78rem', cursor: 'pointer' }}>
                  <UploadCloud size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Upload icon
                  <input
                    type="file"
                    accept="image/*,.ico"
                    hidden
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      try {
                        setFaviconUrl(await readImageAsDataUrl(f));
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Invalid icon');
                      }
                    }}
                  />
                </label>
                {faviconUrl && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setFaviconUrl('')}
                    title="Clear favicon"
                    aria-label="Clear favicon"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>
            <input
              id="favicon-url"
              type="text"
              value={faviconUrl}
              onChange={(e) => setFaviconUrl(e.target.value)}
              placeholder="Defaults to logo if left empty"
            />
          </div>

          <div className="row" style={{ marginTop: '0.25rem' }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Check size={14} aria-hidden />
              {saving ? 'Saving…' : 'Save settings'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={saving}
              onClick={() => void handleReset()}
            >
              <RotateCcw size={14} aria-hidden />
              Reset defaults
            </button>
          </div>
        </form>

        <section className="panel dev-card">
          <div className="dev-card-head">
            <div className="row">
              <ImageIcon size={18} className="scope-folder-icon" aria-hidden />
              <h2>Live preview</h2>
            </div>
          </div>

          <div
            className="panel"
            style={{
              padding: '1rem 1.15rem',
              background: 'var(--bg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div className="dashboard-brand">
              <span
                className="brand-badge"
                style={logoUrl ? { background: 'transparent', padding: 0 } : undefined}
                aria-hidden
              >
                <PortalGlyph iconName={iconName} logoUrl={logoUrl} size={16} />
              </span>
              <span className="brand-name">{portalName || 'FileSystem'}</span>
            </div>
            <span className="badge">Header / Sidebar</span>
          </div>

          <p className="muted" style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.55 }}>
            Changes apply immediately to the sidebar, login page, landing page, and browser tab
            title/favicon for all users.
          </p>
        </section>
      </div>
    </div>
  );
}
