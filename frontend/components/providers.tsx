'use client';

import { AuthProvider } from '@/lib/auth-context';
import { ResourceProvider } from '@/lib/resource-context';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <ResourceProvider>{children}</ResourceProvider>
    </AuthProvider>
  );
}
