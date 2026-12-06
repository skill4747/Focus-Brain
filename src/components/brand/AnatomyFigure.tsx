import { Link } from 'react-router-dom';
import type { AnatomyPlate } from '@/content/anatomy';
import { cn } from '@/lib/utils';

/**
 * An anatomical plate on warm "atlas paper". The image is multiplied onto the
 * background so its white margins disappear. Decorative uses pass `decorative`
 * (empty alt, hidden from assistive technology); figures that teach keep alt
 * text and may show a caption with the credit.
 */
export function AnatomyFigure({
  plate, className, imgClassName, caption = false, decorative = false, eager = false,
}: {
  plate: AnatomyPlate;
  className?: string;
  imgClassName?: string;
  caption?: boolean;
  decorative?: boolean;
  eager?: boolean;
}) {
  return (
    <figure className={cn('relative overflow-hidden bg-paper', className)}>
      <img
        src={plate.src}
        width={plate.width}
        height={plate.height}
        alt={decorative ? '' : plate.alt}
        aria-hidden={decorative || undefined}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className={cn('h-full w-full object-contain mix-blend-multiply', imgClassName)}
      />
      {caption && (
        <figcaption className="border-t border-paper-edge bg-paper px-4 py-2.5 text-[11px] leading-4 text-ink-muted">
          <span className="font-medium text-ink-soft">{plate.title}</span>
          <span className="block">
            {plate.licence} · <Link to="/image-credits" className="underline decoration-paper-edge underline-offset-2 hover:text-ink">Image credits</Link>
          </span>
        </figcaption>
      )}
    </figure>
  );
}
