'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Folder } from 'lucide-react';
import type { ScopeSummary } from '@/lib/api';
import { isLikelyImage } from '@/lib/mime';
import { useAuth } from '@/lib/auth-context';
import { getCachedViewUrl, getCachedViewUrlSync } from '@/lib/view-url-cache';
import { shortId } from '@/lib/format';
import { FileIcon } from '@/components/ui/FileIcon';

function scopeHref(s: ScopeSummary) {
  return `/dashboard/files/scope/${encodeURIComponent(s.resourceType)}/${encodeURIComponent(s.resourceId)}`;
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

    const immediate: Record<string, string> = {};
    const toFetch: string[] = [];
    for (const id of ids) {
      const cached = getCachedViewUrlSync(id);
      if (cached) immediate[id] = cached;
      else toFetch.push(id);
    }
    if (Object.keys(immediate).length > 0) {
      setThumbUrls((prev) => ({ ...prev, ...immediate }));
    }

    Promise.all(
      toFetch.map(async (id) => {
        try {
          const url = await getCachedViewUrl(token, id);
          if (!cancelled) {
            setThumbUrls((prev) => (prev[id] ? prev : { ...prev, [id]: url }));
          }
        } catch {
          /* skip failed preview */
        }
      }),
    );

    return () => {
      cancelled = true;
    };
  }, [token, previewIdsKey]);

  return (
    <div className="scope-gallery-grid">
      {scopes.map((s) => (
        <Link
          key={`${s.resourceType}:${s.resourceId}`}
          href={scopeHref(s)}
          className="scope-gallery-card panel"
        >
          <div className="scope-gallery-stack" aria-hidden>
            {[0, 1, 2].map((slot) => {
              const f = s.previewFiles[slot];
              const showImg = f && isLikelyImage(f) && f.status === 'ready' && thumbUrls[f.id];
              return (
                <div key={slot} className={`scope-gallery-layer scope-gallery-layer-${slot}`}>
                  {showImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumbUrls[f!.id]} alt="" loading="lazy" />
                  ) : f ? (
                    <span className="scope-gallery-fallback">
                      <FileIcon mimeType={f.mimeType} name={f.originalName} size={22} />
                    </span>
                  ) : (
                    <span className="scope-gallery-fallback scope-gallery-empty">
                      <Folder size={18} />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="scope-gallery-meta">
            <div className="scope-gallery-title" title={`${s.resourceType} / ${s.resourceId}`}>
              <Folder size={14} className="scope-folder-icon" aria-hidden />
              <span>{s.resourceType}</span>
            </div>
            <div className="muted scope-gallery-sub">
              <code className="inline-code">{shortId(s.resourceId)}</code>
              <span className="badge">
                {s.fileCount} file{s.fileCount === 1 ? '' : 's'}
              </span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
