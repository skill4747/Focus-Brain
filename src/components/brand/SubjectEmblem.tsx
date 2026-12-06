import { subjectPlate } from '@/content/anatomy';
import { cn } from '@/lib/utils';
import { SubjectIcon } from './SubjectIcon';

const sizes = {
  sm: 'h-10 w-10 rounded-lg p-1',
  md: 'h-14 w-14 rounded-xl p-1.5',
  lg: 'h-20 w-20 rounded-2xl p-2',
} as const;

const iconSizes = { sm: 'h-5 w-5', md: 'h-6 w-6', lg: 'h-8 w-8' } as const;

/**
 * A subject's tile: its anatomical plate on atlas paper when the subject has
 * one, otherwise its icon on the same paper, so all subjects read as one set.
 */
export function SubjectEmblem({ slug, icon, size = 'md', className }: { slug: string | null | undefined; icon: string | null | undefined; size?: keyof typeof sizes; className?: string }) {
  const plate = subjectPlate(slug);
  return (
    <span className={cn('flex shrink-0 items-center justify-center overflow-hidden border border-paper-edge bg-paper', sizes[size], className)} aria-hidden>
      {plate ? (
        <img src={plate.src} alt="" loading="lazy" decoding="async" width={plate.width} height={plate.height} className="h-full w-full object-contain mix-blend-multiply" />
      ) : (
        <SubjectIcon name={icon} className={cn('text-ink-soft', iconSizes[size])} />
      )}
    </span>
  );
}
