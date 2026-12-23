'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { PortalSettings } from '@/lib/api';
import { getPortalSettings } from '@/lib/api';

const DEFAULT_SETTINGS: PortalSettings = {
  portalName: 'FileSystem',
  logoUrl: '',
  iconName: 'hard-drive',
  faviconUrl: '',
};

type PortalContextValue = {
  settings: PortalSettings;
  setSettings: (next: PortalSettings) => void;
  refreshSettings: () => Promise<void>;
};

const PortalContext = createContext<PortalContextValue | null>(null);

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<PortalSettings>(DEFAULT_SETTINGS);

  const refreshSettings = useCallback(async () => {
    try {
      const data = await getPortalSettings();
      setSettings(data);
    } catch {
      /* keep defaults if API unreachable */
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  useEffect(() => {
    document.title = settings.portalName || 'FileSystem';
    const iconHref = settings.faviconUrl || settings.logoUrl;
    if (!iconHref) return;
    let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = iconHref;
  }, [settings]);

  return (
    <PortalContext.Provider value={{ settings, setSettings, refreshSettings }}>
      {children}
    </PortalContext.Provider>
  );
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used within PortalProvider');
  return ctx;
}
