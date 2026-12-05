import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, CircleCheck, CircleX, FileQuestion, Bookmark } from 'lucide-react';
import { Badge, Card, DifficultyBadge, EmptyState, ErrorState, Pagination, SearchInput, Select, SkeletonRows } from '@/components/ui';
import { useDebounce } from '@/hooks/useDebounce';
import { cn, truncate } from '@/lib/utils';
import type { DifficultyLevel } from '@/types/database';
import type { PracticeFilter } from '@/types/domain';
import { usePracticeQuestions, useSubjects } from '../api';
import { QuestionCard } from './QuestionCard';

const filterOptions: { value: PracticeFilter; label: string }[] = [
  { value: 'all', label: 'All questions' },
  { value: 'unattempted', label: 'Not yet attempted' },
  { value: 'attempted', label: 'Attempted' },
  { value: 'incorrect', label: 'Last answer incorrect' },
  { value: 'correct', label: 'Last answer correct' },
  { value: 'bookmarked', label: 'Bookmarked' },
];

interface QuestionBrowserProps {
  fixedFilter?: PracticeFilter;
  initialSubjectId?: string | null;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
}

/** Paginated, searchable, filterable list of questions with inline practice. */
export function QuestionBrowser({ fixedFilter, initialSubjectId = null, emptyTitle, emptyDescription, emptyAction }: QuestionBrowserProps) {
  const subjects = useSubjects();
  const [subjectId, setSubjectId] = useState<string | null>(initialSubjectId);
  const [topicId, setTopicId] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<DifficultyLevel | null>(null);
  const [filter, setFilter] = useState<PracticeFilter>(fixedFilter ?? 'all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const pageSize = 15;
  const debouncedSearch = useDebounce(search.trim(), 350);

  useEffect(() => setPage(1), [subjectId, topicId, difficulty, filter, debouncedSearch]);
  const topics = useMemo(() => subjects.data?.find((s) => s.id === subjectId)?.topics ?? [], [subjects.data, subjectId]);

  const query = usePracticeQuestions({
    subjectId,
    topicId,
    difficulty,
    filter: fixedFilter ?? filter,
    search: debouncedSearch.length >= 2 ? debouncedSearch : null,
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });

  return (
    <div className="space-y-5">
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_0.8fr_1fr]">
          <SearchInput value={search} onChange={setSearch} placeholder="Search question text…" label="Search questions" />
          <Select aria-label="Subject" value={subjectId ?? ''} onChange={(e) => { setSubjectId(e.target.value || null); setTopicId(null); }}>
            <option value="">All subjects</option>
            {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          <Select aria-label="Topic" value={topicId ?? ''} onChange={(e) => setTopicId(e.target.value || null)} disabled={!subjectId}>
            <option value="">{subjectId ? 'All topics' : 'Choose a subject first'}</option>
            {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
          <Select aria-label="Difficulty" value={difficulty ?? ''} onChange={(e) => setDifficulty((e.target.value || null) as DifficultyLevel | null)}>
            <option value="">Any difficulty</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </Select>
          {!fixedFilter && (
            <Select aria-label="Progress filter" value={filter} onChange={(e) => setFilter(e.target.value as PracticeFilter)}>
              {filterOptions.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </Select>
          )}
        </div>
        {search.trim().length === 1 && <p className="mt-2 text-xs text-ink-muted">Type at least two characters to search.</p>}
      </Card>

      {query.isLoading ? (
        <SkeletonRows rows={6} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : !query.data?.items.length ? (
        <EmptyState
          icon={<FileQuestion className="h-5 w-5" />}
          title={emptyTitle ?? 'No questions match your filters'}
          description={emptyDescription ?? 'Try a different subject, topic or search term.'}
          action={emptyAction}
        />
      ) : (
        <>
          <ul className={cn('space-y-3 transition-opacity', query.isFetching && 'opacity-60')}>
            {query.data.items.map((q, i) => {
              const open = openId === q.id;
              return (
                <li key={q.id}>
                  {open ? (
                    <div className="space-y-2">
                      <QuestionCard question={q} />
                      <button onClick={() => setOpenId(null)} className="flex w-full items-center justify-center gap-1 py-1 text-xs font-medium text-ink-muted hover:text-ink">
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden /> Collapse
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setOpenId(q.id)}
                      className="group flex w-full items-start gap-4 rounded-2xl border border-ice-200 bg-white px-5 py-4 text-left shadow-xs transition-all hover:border-brand-200 hover:shadow-card"
                      aria-expanded={false}
                    >
                      <span className="mt-0.5 w-8 shrink-0 text-xs font-semibold tabular-nums text-ink-faint">{(page - 1) * pageSize + i + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] leading-6 text-ink">{truncate(q.stem, 220)}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <Badge tone="brand">{q.subject.name}</Badge>
                          {q.topic && <Badge>{q.topic.name}</Badge>}
                          <DifficultyBadge value={q.difficulty} />
                          {q.is_bookmarked && <Bookmark className="h-3.5 w-3.5 fill-brand-600 text-brand-600" aria-label="Bookmarked" />}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        {q.last_attempt &&
                          (q.last_attempt.is_correct ? (
                            <span className="flex items-center gap-1 text-xs font-medium text-emerald-700"><CircleCheck className="h-4 w-4" aria-hidden />Correct</span>
                          ) : (
                            <span className="flex items-center gap-1 text-xs font-medium text-rose-700"><CircleX className="h-4 w-4" aria-hidden />Incorrect</span>
                          ))}
                        <ChevronDown className="h-4 w-4 text-ink-faint group-hover:text-ink" aria-hidden />
                      </div>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <Pagination page={page} pageSize={pageSize} total={query.data.total} onPageChange={(p) => { setPage(p); setOpenId(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </>
      )}
    </div>
  );
}
