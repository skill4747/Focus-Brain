import { useEffect, useState } from 'react';
import { Bookmark } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/components/ui';
import { useToggleBookmark } from '../api';

export function BookmarkButton({ questionId, initial, className }: { questionId: string; initial: boolean; className?: string }) {
  const [on, setOn] = useState(initial);
  const toggle = useToggleBookmark();
  const toast = useToast();
  useEffect(() => setOn(initial), [initial, questionId]);

  return (
    <button
      type="button"
      onClick={() => {
        const next = !on;
        setOn(next);
        toggle.mutate(
          { questionId, bookmarked: next },
          {
            onError: (e) => {
              setOn(!next);
              toast.fromError(e, 'Bookmark not saved');
            },
          },
        );
      }}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors',
        on ? 'bg-brand-50 text-brand-700 hover:bg-brand-100' : 'text-ink-muted hover:bg-ice-100 hover:text-ink',
        className,
      )}
      aria-pressed={on}
      aria-label={on ? 'Remove bookmark' : 'Bookmark question'}
    >
      <Bookmark className={cn('h-4 w-4', on && 'fill-current')} aria-hidden />
      <span className="hidden sm:inline">{on ? 'Bookmarked' : 'Bookmark'}</span>
    </button>
  );
}
