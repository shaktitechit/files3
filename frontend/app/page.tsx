import Link from 'next/link';

export default function LandingPage() {
  return (
    <div className="landing">
      <div className="landing-inner">
        <p className="landing-badge">Multi-tenant · Presigned uploads · MinIO / S3</p>
        <h1 className="landing-title">Your files, organized.</h1>
        <p className="landing-sub muted">
          Upload images and documents directly to object storage, track metadata, and preview in the dashboard.
        </p>
        <div className="landing-actions">
          <Link href="/login" className="btn btn-primary btn-lg">
            Sign in
          </Link>
          <Link href="/register" className="btn btn-lg">
            Create account
          </Link>
        </div>
        <p className="muted" style={{ marginTop: '2rem', fontSize: '0.85rem' }}>
          Already using the API? Use the same credentials here.
        </p>
      </div>
    </div>
  );
}
