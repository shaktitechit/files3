'use client';

import { useParams } from 'next/navigation';
import { FilesScopeList } from '@/components/files/FilesScopeList';

export default function FilesScopeDetailPage() {
  const params = useParams();
  const rawRt = params.resourceType;
  const rawRid = params.resourceId;
  const resourceType = decodeURIComponent(
    typeof rawRt === 'string' ? rawRt : Array.isArray(rawRt) ? rawRt[0] ?? '' : '',
  );
  const resourceId = decodeURIComponent(
    typeof rawRid === 'string' ? rawRid : Array.isArray(rawRid) ? rawRid[0] ?? '' : '',
  );

  if (!resourceType || !resourceId) {
    return (
      <div className="dashboard-page">
        <p className="auth-error">Invalid scope in URL.</p>
      </div>
    );
  }

  return (
    <FilesScopeList
      resourceType={resourceType}
      resourceId={resourceId}
      backHref="/dashboard/files"
      backLabel="All scopes"
    />
  );
}
