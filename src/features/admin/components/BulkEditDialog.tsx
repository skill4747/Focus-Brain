import { useMemo, useState } from 'react';
import { Alert, Button, Field, Modal, Select } from '@/components/ui';
import { getErrorMessage } from '@/lib/errors';
import type { DifficultyLevel } from '@/types/database';
import { useAdminSubjects, useBulkUpdateQuestions, type BulkQuestionChanges } from '../api';

const KEEP = '__keep__';

/** Change subject, topic and/or difficulty of the selected questions in one step. */
export function BulkEditDialog({ ids, open, onClose, onDone }: { ids: string[]; open: boolean; onClose: () => void; onDone: (n: number) => void }) {
  const subjects = useAdminSubjects();
  const mut = useBulkUpdateQuestions();
  const [subjectId, setSubjectId] = useState(KEEP);
  const [topicId, setTopicId] = useState(KEEP);
  const [difficulty, setDifficulty] = useState(KEEP);
  const [error, setError] = useState<string | null>(null);
  const topics = useMemo(() => subjects.data?.find((s) => s.id === subjectId)?.topics ?? [], [subjects.data, subjectId]);

  const changes: BulkQuestionChanges = {};
  if (subjectId !== KEEP) { changes.subject_id = subjectId; changes.topic_id = topicId === KEEP ? null : topicId || null; }
  if (difficulty !== KEEP) changes.difficulty = (difficulty || null) as DifficultyLevel | null;
  const nothing = Object.keys(changes).length === 0;

  function close() {
    setSubjectId(KEEP); setTopicId(KEEP); setDifficulty(KEEP); setError(null);
    onClose();
  }

  async function save() {
    setError(null);
    try {
      const n = await mut.mutateAsync({ ids, changes });
      onDone(n);
      close();
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={`Edit ${ids.length} question${ids.length === 1 ? '' : 's'}`}
      description="Only the fields you change are updated. Question text, options and answers stay as they are."
      footer={<><Button variant="ghost" onClick={close}>Cancel</Button><Button onClick={save} loading={mut.isPending} disabled={nothing}>Apply changes</Button></>}
    >
      <div className="space-y-4">
        <Field label="Subject" htmlFor="bulk-subject">
          <Select id="bulk-subject" value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setTopicId(KEEP); }}>
            <option value={KEEP}>Keep current subject</option>
            {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <Field label="Topic" htmlFor="bulk-topic" hint={subjectId === KEEP ? 'Choose a subject first to change the topic.' : undefined}>
          <Select id="bulk-topic" value={topicId} onChange={(e) => setTopicId(e.target.value)} disabled={subjectId === KEEP}>
            <option value={KEEP}>No topic</option>
            {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        <Field label="Difficulty" htmlFor="bulk-difficulty">
          <Select id="bulk-difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
            <option value={KEEP}>Keep current difficulty</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
            <option value="">Not set</option>
          </Select>
        </Field>
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    </Modal>
  );
}
