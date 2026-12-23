'use client';

import { Box, Cloud, Database, Folder, HardDrive, Shield } from 'lucide-react';
import type { PortalIconName } from '@/lib/api';
import { usePortal } from '@/components/ui/PortalProvider';

export function PortalGlyph({
  iconName,
  logoUrl,
  size = 16,
}: {
  iconName: PortalIconName;
  logoUrl?: string;
  size?: number;
}) {
  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt=""
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          borderRadius: 6,
          display: 'block',
        }}
      />
    );
  }
  switch (iconName) {
    case 'folder':
      return <Folder size={size} />;
    case 'cloud':
      return <Cloud size={size} />;
    case 'shield':
      return <Shield size={size} />;
    case 'database':
      return <Database size={size} />;
    case 'box':
      return <Box size={size} />;
    default:
      return <HardDrive size={size} />;
  }
}

export function PortalBrand({
  showName = true,
  size = 16,
}: {
  showName?: boolean;
  size?: number;
}) {
  const { settings } = usePortal();
  return (
    <>
      <span
        className="brand-badge"
        style={settings.logoUrl ? { background: 'transparent', padding: 0 } : undefined}
        aria-hidden
      >
        <PortalGlyph iconName={settings.iconName} logoUrl={settings.logoUrl} size={size} />
      </span>
      {showName && <span className="brand-name">{settings.portalName}</span>}
    </>
  );
}
