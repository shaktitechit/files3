'use client';

import { useEffect, useState } from 'react';
import { useResourceScope, DEFAULT_RESOURCE_ID } from '@/lib/resource-context';

export default function SettingsPage() {
  const { resourceType, resourceId, setResourceType, setResourceId, hydrated } = useResourceScope();
  const [rt, setRt] = useState('facility');
  const [rid, setRid] = useState(DEFAULT_RESOURCE_ID);

  useEffect(() => {
    if (!hydrated) return;
    setRt(resourceType);
    setRid(resourceId);
  }, [hydrated, resourceType, resourceId]);

  if (!hydrated) return null;

  return (
    <div className="dashboard-page">
      <header className="dashboard-page-header">
        <h1>Scope & account</h1>
        <p className="muted">
          Files are tagged with a <strong>resource type</strong> and <strong>resource id</strong> (MongoDB
          ObjectId). Uploads and the file list use this pair so you can separate data by facility, project,
          etc.
        </p>
      </header>

      <section className="panel stack" style={{ maxWidth: 520 }}>
        <h2 style={{ margin: 0, fontSize: '1rem' }}>Resource scope</h2>
        <div className="field">
          <label htmlFor="rt">resource_type</label>
          <input
            id="rt"
            value={rt}
            onChange={(e) => setRt(e.target.value)}
            placeholder="facility"
          />
        </div>
        <div className="field">
          <label htmlFor="rid">resource_id (24 hex chars)</label>
          <input
            id="rid"
            value={rid}
            onChange={(e) => setRid(e.target.value)}
            placeholder={DEFAULT_RESOURCE_ID}
          />
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setResourceType(rt.trim() || 'facility');
            setResourceId(rid.trim() || DEFAULT_RESOURCE_ID);
          }}
        >
          Save scope
        </button>
        <p className="muted" style={{ fontSize: '0.8rem', margin: 0 }}>
          After saving, open <strong>Files</strong> or <strong>Upload</strong> to use the new scope.
        </p>
      </section>

      <section className="panel stack" style={{ marginTop: '1.5rem', maxWidth: 520 }}>
        <h2 style={{ margin: 0, fontSize: '1rem' }}>Tips</h2>
        <ul className="muted" style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.9rem' }}>
          <li>Ensure MinIO is running for uploads (`docker compose up -d`).</li>
          <li>Large files may use multipart on the API; this UI uses single PUT under the threshold.</li>
          <li>Preview uses signed URLs; they expire after a few minutes.</li>
        </ul>
      </section>
    </div>
  );
}
