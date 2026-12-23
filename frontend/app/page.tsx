'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PortalBrand } from '@/components/ui/PortalBrand';

export default function LandingPage() {
  return (
    <div className="landing">
      <div className="landing-card panel">
        <div className="row" style={{ justifyContent: 'center', marginBottom: '0.75rem' }}>
          <PortalBrand size={18} />
        </div>
        <div className="landing-badge-row">
          <span className="badge">Multi-tenant</span>
          <span className="badge">Presigned S3 / MinIO</span>
          <span className="badge">API Keys</span>
        </div>
        <h1 className="landing-title">Your files, organized.</h1>
        <p className="landing-sub muted">
          Upload images, PDFs, and documents directly to object storage, manage scoped folders,
          and preview everything in one fast workspace.
        </p>
        <div className="landing-actions">
          <Link href="/login" className="btn btn-primary">
            <span>Sign in</span>
            <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}
