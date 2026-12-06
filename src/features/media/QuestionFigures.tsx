import { useState } from 'react';
import { ExternalLink, ImageOff, Maximize2 } from 'lucide-react';
import { Modal } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { QuestionMediaItem } from '@/types/domain';
import { useSignedUrls } from './api';

function Credit({ item }: { item: QuestionMediaItem }) {
  return (
    <span className="text-[11.5px] leading-5 text-ink-faint">
      {item.credit} · {item.licence}
      {item.source_url && (
        <>
          {' · '}
          <a href={item.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 hover:text-ink-muted hover:underline">
            Source <ExternalLink className="h-2.5 w-2.5" aria-hidden />
          </a>
        </>
      )}
    </span>
  );
}

/**
 * Clinical images, diagrams or radiographs attached to a question. Files are
 * private: each is shown through a short-lived signed link.
 */
export function QuestionFigures({ items, className, compact = false }: { items: QuestionMediaItem[] | undefined; className?: string; compact?: boolean }) {
  const list = items ?? [];
  const urls = useSignedUrls(list.map((i) => i.path));
  const [open, setOpen] = useState<QuestionMediaItem | null>(null);
  // Files whose signed link did not load (e.g. removed from storage).
  const [broken, setBroken] = useState<Set<string>>(() => new Set());
  if (!list.length) return null;

  return (
    <div className={cn('grid gap-4', list.length > 1 && !compact && 'sm:grid-cols-2', className)}>
      {list.map((item) => {
        const src = broken.has(item.path) ? undefined : urls.data?.[item.path];
        const failed = urls.isError || (urls.isSuccess && !src);
        return (
          <figure key={`${item.asset_id}-${item.placement}`} className="min-w-0">
            <div className="relative overflow-hidden rounded-xl border border-ice-200 bg-paper">
              {src ? (
                <img
                  src={src}
                  alt={item.alt_text}
                  width={item.width ?? undefined}
                  height={item.height ?? undefined}
                  loading="lazy"
                  decoding="async"
                  onClick={() => setOpen(item)}
                  onError={() => setBroken((b) => new Set(b).add(item.path))}
                  className={cn('mx-auto h-auto w-auto max-w-full cursor-zoom-in object-contain', compact ? 'max-h-56' : 'max-h-[26rem]')}
                />
              ) : (
                <div
                  className="flex w-full items-center justify-center text-sm text-ink-muted"
                  style={{ aspectRatio: item.width && item.height ? `${item.width} / ${item.height}` : '4 / 3', maxHeight: compact ? '14rem' : '26rem' }}
                >
                  {failed ? <span className="flex items-center gap-2"><ImageOff className="h-4 w-4" aria-hidden />Image unavailable</span> : <span className="h-full w-full animate-pulse bg-ice-100" aria-label="Loading image" />}
                </div>
              )}
              {src && (
                <button
                  type="button"
                  onClick={() => setOpen(item)}
                  className="absolute right-2 top-2 rounded-md bg-white/90 p-1.5 text-ink-muted shadow-sm hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                  aria-label={`Enlarge image: ${item.title}`}
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              )}
            </div>
            <figcaption className="mt-1.5 space-y-0.5 px-0.5">
              {item.caption && <p className="text-[13px] leading-5 text-ink-soft">{item.caption}</p>}
              <Credit item={item} />
            </figcaption>
          </figure>
        );
      })}

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.title ?? ''} size="xl">
        {open && urls.data?.[open.path] && (
          <figure>
            <div className="flex justify-center rounded-xl bg-paper p-2">
              <img src={urls.data[open.path]} alt={open.alt_text} className="max-h-[70vh] w-auto max-w-full object-contain" />
            </div>
            <figcaption className="mt-3 space-y-1">
              {open.caption && <p className="text-sm text-ink-soft">{open.caption}</p>}
              <Credit item={open} />
            </figcaption>
          </figure>
        )}
      </Modal>
    </div>
  );
}
