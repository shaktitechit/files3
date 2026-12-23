'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/** Default Mongo ObjectId for demo resource scope */
export const DEFAULT_RESOURCE_ID = '507f1f77bcf86cd799439011';

const RT_KEY = 'fm_resource_type';
const RID_KEY = 'fm_resource_id';

type ResourceContextValue = {
  resourceType: string;
  resourceId: string;
  setResourceType: (v: string) => void;
  setResourceId: (v: string) => void;
  hydrated: boolean;
};

const ResourceContext = createContext<ResourceContextValue | null>(null);

export function ResourceProvider({ children }: { children: React.ReactNode }) {
  const [resourceType, setResourceTypeState] = useState('facility');
  const [resourceId, setResourceIdState] = useState(DEFAULT_RESOURCE_ID);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setResourceTypeState(localStorage.getItem(RT_KEY) ?? 'facility');
    setResourceIdState(localStorage.getItem(RID_KEY) ?? DEFAULT_RESOURCE_ID);
    setHydrated(true);
  }, []);

  const setResourceType = useCallback((v: string) => {
    localStorage.setItem(RT_KEY, v);
    setResourceTypeState(v);
  }, []);

  const setResourceId = useCallback((v: string) => {
    localStorage.setItem(RID_KEY, v);
    setResourceIdState(v);
  }, []);

  const value = useMemo(
    () => ({
      resourceType,
      resourceId,
      setResourceType,
      setResourceId,
      hydrated,
    }),
    [resourceType, resourceId, setResourceType, setResourceId, hydrated],
  );

  return <ResourceContext.Provider value={value}>{children}</ResourceContext.Provider>;
}

export function useResourceScope() {
  const ctx = useContext(ResourceContext);
  if (!ctx) throw new Error('useResourceScope must be used within ResourceProvider');
  return ctx;
}
