'use client';

import { AuthProvider } from '@/lib/auth-context';
import { ResourceProvider } from '@/lib/resource-context';
import { ThemeProvider } from '@/components/ui/ThemeProvider';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { PortalProvider } from '@/components/ui/PortalProvider';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <PortalProvider>
          <AuthProvider>
            <ResourceProvider>{children}</ResourceProvider>
          </AuthProvider>
        </PortalProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
