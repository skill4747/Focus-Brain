import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlayCircle } from 'lucide-react';
import { Button, Card, CardBody, CardFooter, CardHeader, Field, PageHeader, Select } from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/lib/utils';
import type { PracticeFilter } from '@/types/domain';
import { useSubjects } from '../api';

const modes: { value: PracticeFilter; title: string; body: string }[] = [
  { value: 'unattempted', title: 'New questions', body: 'Questions you have not answered before.' },
  { value: 'all', title: 'All questions', body: 'Every published question in your selection.' },
  { value: 'incorrect', title: 'Incorrect answers', body: 'Questions whose last answer was wrong.' },
  { value: 'bookmarked', title: 'Bookmarks', body: 'Questions you have saved for revision.' },
];

export default function PracticeSetupPage() {
  useDocumentTitle('Practice');
  const navigate = useNavigate();
  const subjects = useSubjects();
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [filter, setFilter] = useState<PracticeFilter>('unattempted');
  const [count, setCount] = useState('20');
  const [order, setOrder] = useState<'random' | 'newest'>('random');
  const topics = useMemo(() => subjects.data?.find((s) => s.id === subject)?.topics ?? [], [subjects.data, subject]);

  function start() {
    const params = new URLSearchParams({ filter, count, order });
    if (subject) params.set('subject', subject);
    if (topic) params.set('topic', topic);
    if (difficulty) params.set('difficulty', difficulty);
    navigate(`/app/practice/session?${params.toString()}`);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Practice" title="Start a practice session" description="Choose what to practise. Each answer is graded instantly and saved to your progress." />
      <Card>
        <CardHeader title="Question source" />
        <CardBody className="space-y-6">
          <fieldset>
            <legend className="mb-3 text-[13px] font-medium text-ink-soft">Mode</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {modes.map((m) => (
                <label
                  key={m.value}
                  className={cn(
                    'cursor-pointer rounded-xl border p-4 transition-colors',
                    filter === m.value ? 'border-brand-500 bg-brand-50/50 ring-1 ring-brand-500' : 'border-ice-300 hover:border-brand-200',
                  )}
                >
                  <input type="radio" name="mode" className="sr-only" value={m.value} checked={filter === m.value} onChange={() => setFilter(m.value)} />
                  <span className="block text-sm font-semibold text-ink">{m.title}</span>
                  <span className="mt-1 block text-[13px] text-ink-muted">{m.body}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Subject" htmlFor="p-subject">
              <Select id="p-subject" value={subject} onChange={(e) => { setSubject(e.target.value); setTopic(''); }}>
                <option value="">All subjects</option>
                {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Topic" htmlFor="p-topic">
              <Select id="p-topic" value={topic} onChange={(e) => setTopic(e.target.value)} disabled={!subject}>
                <option value="">{subject ? 'All topics' : 'Choose a subject first'}</option>
                {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
            <Field label="Difficulty" htmlFor="p-diff">
              <Select id="p-diff" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option value="">Any difficulty</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Questions" htmlFor="p-count">
                <Select id="p-count" value={count} onChange={(e) => setCount(e.target.value)}>
                  {['10', '20', '40', '60', '100'].map((n) => <option key={n} value={n}>{n}</option>)}
                </Select>
              </Field>
              <Field label="Order" htmlFor="p-order">
                <Select id="p-order" value={order} onChange={(e) => setOrder(e.target.value as 'random' | 'newest')}>
                  <option value="random">Shuffled</option>
                  <option value="newest">Newest first</option>
                </Select>
              </Field>
            </div>
          </div>
        </CardBody>
        <CardFooter>
          <Button size="lg" onClick={start} leftIcon={<PlayCircle className="h-4 w-4" />}>Start session</Button>
        </CardFooter>
      </Card>
    </div>
  );
}
