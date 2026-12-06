import { ImageOff } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Small preview of a private image, given a signed URL map from useSignedUrls(). */
export function MediaThumb({ path, urls, alt, className, loading }: { path: string; urls: Record<string, string> | undefined; alt: string; className?: string; loading?: boolean }) {
  const src = urls?.[path];
  return (
    <div className={cn('flex items-center justify-center overflow-hidden rounded-lg border border-ice-200 bg-paper', className)}>
      {src ? (
        <img src={src} alt={alt} loading="lazy" decoding="async" className="h-full w-full object-contain" />
      ) : loading ? (
        <span className="h-full w-full animate-pulse bg-ice-100" aria-hidden />
      ) : (
        <ImageOff className="h-5 w-5 text-ink-faint" aria-label="Preview unavailable" />
      )}
    </div>
  );
}
