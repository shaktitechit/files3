'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ScopeSummary } from '@/lib/api';
import { getViewUrl } from '@/lib/api';
import { isLikelyImage } from '@/lib/mime';
import { useAuth } from '@/lib/auth-context';

function scopeHref(s: ScopeSummary) {
  const rt = encodeURIComponent(s.resourceType);
  const rid = encodeURIComponent(s.resourceId);
  return `/dashboard/files/scope/${rt}/${rid}`;
}

function shortResourceId(id: string) {
  if (id.length <= 14) return id;
  return `${id.slice(0, 6)}…${id.slice(-4)}`;
}

export function ScopeGallery({ scopes }: { scopes: ScopeSummary[] }) {
  const { token } = useAuth();
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});

  const previewIdsKey = useMemo(() => {
    const ids: string[] = [];
    for (const s of scopes) {
      for (const f of s.previewFiles) {
        if (isLikelyImage(f) && f.status === 'ready') ids.push(f.id);
      }
    }
    return ids.sort().join(',');
  }, [scopes]);

  useEffect(() => {
    if (!token || !previewIdsKey) return;
    let cancelled = false;
    const ids = previewIdsKey.split(',').filter(Boolean);
    (async () => {
      for (const id of ids) {
        if (cancelled) break;
        try {
          const { url } = await getViewUrl(token, id);
          if (!cancelled) {
            setThumbUrls((prev) => (prev[id] ? prev : { ...prev, [id]: url }));
          }
        } catch {
          /* skip */
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, previewIdsKey]);

  return (
    <div className="scope-gallery-grid">
      {scopes.map((s) => (
        <Link key={`${s.resourceType}:${s.resourceId}`} href={scopeHref(s)} className="scope-gallery-card panel">
          <div className="scope-gallery-stack" aria-hidden>
            {[0, 1, 2].map((slot) => {
              const f = s.previewFiles[slot];
              const showImg = f && isLikelyImage(f) && f.status === 'ready' && thumbUrls[f.id];
              return (
                <div key={slot} className={`scope-gallery-layer scope-gallery-layer-${slot}`}>
                  {showImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumbUrls[f!.id]} alt="" />
                  ) : f ? (
                    <span className="scope-gallery-fallback">{iconForPreview(f)}</span>
                  ) : (
                    <span className="scope-gallery-fallback scope-gallery-empty">◇</span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="scope-gallery-meta">
            <div className="scope-gallery-title" title={`${s.resourceType} / ${s.resourceId}`}>
              {s.resourceType}
            </div>
            <div className="muted scope-gallery-sub">
              <code className="inline-code">{shortResourceId(s.resourceId)}</code>
              <span className="scope-gallery-count">{s.fileCount} file{s.fileCount === 1 ? '' : 's'}</span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

function iconForPreview(f: { mimeType: string; originalName: string; extension?: string }) {
  if (isLikelyImage(f)) return '🖼';
  if (f.mimeType === 'application/pdf') return '📄';
  if (f.mimeType.includes('sheet') || f.mimeType.includes('excel') || f.originalName.endsWith('.xlsx')) return '📊';
  return '📎';
}
