import { useEffect, useState } from 'react';
import { CheckCircle2, History, XCircle } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Badge, Card, EmptyState, ErrorState, Modal, PageHeader, Pagination, Select, SkeletonRows, StatusBadge, TBody, THead, Table, Tabs, Td, Th, Tr, PageLoader, Alert,
} from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn, formatDateTime, formatPercent, truncate } from '@/lib/utils';
import { useExamHistory, useHistory, useSolution, useSubjects } from '../api';
import { Explanation } from '../components/Explanation';
import { useQuestionMedia } from '@/features/media/api';
import { QuestionFigures } from '@/features/media/QuestionFigures';
import { explanationFigures, stemFigures } from '@/features/media/mediaFiles';
import type { HistoryItem } from '@/types/domain';
import { getErrorMessage } from '@/lib/errors';

function SolutionModal({ item, onClose }: { item: HistoryItem | null; onClose: () => void }) {
  const solution = useSolution(item?.question_id ?? null);
  const media = useQuestionMedia(item ? [item.question_id] : [], 'answered');
  const items = item ? media.data?.[item.question_id] : undefined;
  return (
    <Modal open={!!item} onClose={onClose} title="Question solution" size="lg">
      {item && (
        <div className="space-y-4">
          <p className="text-[15px] leading-7 text-ink">{item.stem}</p>
          <QuestionFigures items={stemFigures(items)} compact />
          {solution.isLoading && <PageLoader label="Loading solution…" />}
          {solution.isError && <Alert tone="danger">{getErrorMessage(solution.error)}</Alert>}
          {solution.data && (
            <>
              <div className="flex flex-wrap gap-3 text-sm">
                <Badge tone={item.is_correct ? 'success' : 'danger'}>Your answer: {item.selected_option}</Badge>
                <Badge tone="success">Correct answer: {solution.data.correct_option}</Badge>
              </div>
              <Explanation explanation={solution.data.explanation} references={solution.data.references} correctOption={solution.data.correct_option} selectedOption={item.selected_option} figures={explanationFigures(items)} />
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

function PracticeHistory() {
  const subjects = useSubjects();
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [result, setResult] = useState<'all' | 'correct' | 'incorrect'>('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<HistoryItem | null>(null);
  const pageSize = 20;
  useEffect(() => setPage(1), [subjectId, result]);
  const query = useHistory({ subjectId, result, page, pageSize });

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3 border-b border-ice-200 px-5 py-4 sm:px-6">
        <Select aria-label="Subject" className="w-auto min-w-[200px]" value={subjectId ?? ''} onChange={(e) => setSubjectId(e.target.value || null)}>
          <option value="">All subjects</option>
          {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        <Select aria-label="Result" className="w-auto" value={result} onChange={(e) => setResult(e.target.value as typeof result)}>
          <option value="all">All results</option>
          <option value="correct">Correct</option>
          <option value="incorrect">Incorrect</option>
        </Select>
      </div>
      {query.isLoading ? (
        <div className="p-6"><SkeletonRows rows={8} /></div>
      ) : query.isError ? (
        <div className="p-6"><ErrorState error={query.error} onRetry={() => query.refetch()} /></div>
      ) : !query.data?.items.length ? (
        <div className="p-6"><EmptyState icon={<History className="h-5 w-5" />} title="No practice history yet" description="Answers you submit will be recorded here." /></div>
      ) : (
        <>
          <Table className={cn(query.isFetching && 'opacity-60')}>
            <THead><tr><Th>Question</Th><Th>Subject</Th><Th>Answer</Th><Th>Result</Th><Th>When</Th></tr></THead>
            <TBody>
              {query.data.items.map((h) => (
                <Tr key={h.id} className="cursor-pointer" onClick={() => setSelected(h)}>
                  <Td className="max-w-[420px]">
                    <button className="text-left text-ink hover:text-brand-700" onClick={(e) => { e.stopPropagation(); setSelected(h); }}>{truncate(h.stem, 120)}</button>
                  </Td>
                  <Td className="whitespace-nowrap">{h.subject_name}{h.topic_name && <span className="block text-xs text-ink-faint">{h.topic_name}</span>}</Td>
                  <Td className="font-semibold text-ink">{h.selected_option}</Td>
                  <Td>
                    {h.is_correct ? <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-4 w-4" aria-hidden />Correct</span> : <span className="inline-flex items-center gap-1 text-rose-700"><XCircle className="h-4 w-4" aria-hidden />Incorrect</span>}
                  </Td>
                  <Td className="whitespace-nowrap text-xs">{formatDateTime(h.created_at)}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          <div className="border-t border-ice-200 px-5 py-4 sm:px-6"><Pagination page={page} pageSize={pageSize} total={query.data.total} onPageChange={setPage} /></div>
        </>
      )}
      <SolutionModal item={selected} onClose={() => setSelected(null)} />
    </Card>
  );
}

function ExamHistory() {
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const query = useExamHistory(page, pageSize);
  return (
    <Card>
      {query.isLoading ? (
        <div className="p-6"><SkeletonRows /></div>
      ) : query.isError ? (
        <div className="p-6"><ErrorState error={query.error} onRetry={() => query.refetch()} /></div>
      ) : !query.data?.items.length ? (
        <div className="p-6"><EmptyState title="No exam attempts yet" description="Your mock examination attempts will appear here." /></div>
      ) : (
        <>
          <Table>
            <THead><tr><Th>Exam</Th><Th>Attempt</Th><Th>Started</Th><Th>Status</Th><Th>Score</Th><Th></Th></tr></THead>
            <TBody>
              {query.data.items.map((a) => (
                <Tr key={a.id}>
                  <Td className="font-medium text-ink">{a.mock_exams?.title ?? 'Exam'}</Td>
                  <Td>#{a.attempt_number}</Td>
                  <Td className="whitespace-nowrap text-xs">{formatDateTime(a.started_at)}</Td>
                  <Td><StatusBadge status={a.status} />{a.submission_type === 'timeout' && <span className="ml-2 text-xs text-ink-muted">auto-submitted</span>}</Td>
                  <Td className="tabular-nums">{a.score_percent != null ? <>{formatPercent(a.score_percent)} <span className="text-xs text-ink-faint">({a.correct_count}/{a.total_questions})</span></> : '—'}</Td>
                  <Td className="text-right">
                    {a.status === 'submitted' ? (
                      <Link to={`/app/exams/results/${a.id}`} className="text-sm font-medium text-brand-700 hover:underline">View result</Link>
                    ) : (
                      <Link to={`/exam/${a.id}`} className="text-sm font-medium text-brand-700 hover:underline">Resume</Link>
                    )}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          <div className="border-t border-ice-200 px-5 py-4 sm:px-6"><Pagination page={page} pageSize={pageSize} total={query.data.total} onPageChange={setPage} /></div>
        </>
      )}
    </Card>
  );
}

export default function HistoryPage() {
  useDocumentTitle('History');
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'exams' ? 'exams' : 'practice';
  const setTab = (t: 'practice' | 'exams') => setParams(t === 'exams' ? { tab: 'exams' } : {}, { replace: true });
  return (
    <div>
      <PageHeader eyebrow="Progress" title="History" description="A complete record of your practice answers and mock examination attempts." />
      <Tabs className="mb-5 w-fit" value={tab} onChange={setTab} items={[{ value: 'practice', label: 'Practice answers' }, { value: 'exams', label: 'Mock exams' }]} />
      {tab === 'practice' ? <PracticeHistory /> : <ExamHistory />}
    </div>
  );
}
