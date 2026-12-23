'use client';

import { useRouter } from 'next/navigation';
import { FileUploader } from '@/components/files/FileUploader';
import { useAuth } from '@/lib/auth-context';
import { useResourceScope } from '@/lib/resource-context';

export default function UploadPage() {
  const router = useRouter();
  const { token } = useAuth();
  const { resourceType, resourceId, hydrated } = useResourceScope();

  if (!token || !hydrated) return null;

  return (
    <div className="dashboard-page">
      <header className="dashboard-page-header">
        <h1>Upload</h1>
        <p className="muted">
          Drag in images, PDFs, archives, or any file type. Files upload directly to storage (single-part
          PUT for files under the server size threshold). Change scope in{' '}
          <a href="/dashboard/settings">Settings</a> if needed.
        </p>
      </header>

      <section className="panel upload-section">
        <FileUploader
          token={token}
          resourceType={resourceType}
          resourceId={resourceId}
          onUploaded={() => router.push('/dashboard/files')}
        />
      </section>
    </div>
  );
}
