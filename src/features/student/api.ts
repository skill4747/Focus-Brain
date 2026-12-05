import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, assertConfigured } from '@/lib/supabase';
import { useAuth } from '@/features/auth/AuthProvider';
import type { DifficultyLevel, Json, OptionLabel, PracticeMode } from '@/types/database';
import type {
  ExamAttemptPayload, ExamResult, ExamReviewItem, HistoryItem, MyExam, Paged, PracticeFeedback, PracticeFilter,
  PracticeQuestion, SaveAnswerResult, Solution, StudentAnalytics, StudentDashboard,
} from '@/types/domain';

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  assertConfigured();
  // The function names/args are typed in Database['public']['Functions']; JSON
  // results are narrowed to their documented domain shapes here.
  const { data, error } = await (supabase.rpc as unknown as (f: string, a?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>)(fn, args);
  if (error) throw error;
  return data as T;
}

// ------------------------------------------------------------------ catalogue
export interface StudentSubject {
  id: string;
  name: string;
  slug: string;
  icon: string;
  description: string | null;
  category: string;
  topics: { id: string; name: string; slug: string }[];
}

export function useSubjects() {
  return useQuery({
    queryKey: ['student', 'subjects'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<StudentSubject[]> => {
      assertConfigured();
      const { data, error } = await supabase
        .from('subjects')
        .select('id, name, slug, icon, description, category, sort_order, topics(id, name, slug, sort_order, is_published)')
        .eq('is_published', true)
        .order('sort_order')
        .order('name');
      if (error) throw error;
      return (data ?? []).map((s) => ({
        ...s,
        topics: [...(s.topics ?? [])]
          .filter((t) => t.is_published)
          .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
          .map((t) => ({ id: t.id, name: t.name, slug: t.slug })),
      }));
    },
  });
}

// ------------------------------------------------------------------ dashboard
export function useDashboard() {
  return useQuery({ queryKey: ['student', 'dashboard'], queryFn: () => rpc<StudentDashboard>('get_student_dashboard') });
}

export function useAnalytics(days: number) {
  return useQuery({
    queryKey: ['student', 'analytics', days],
    queryFn: () => rpc<StudentAnalytics>('get_student_analytics', { p_days: days }),
    placeholderData: keepPreviousData,
  });
}

export function useHistory(params: { subjectId: string | null; result: 'all' | 'correct' | 'incorrect'; page: number; pageSize: number }) {
  return useQuery({
    queryKey: ['student', 'history', params],
    placeholderData: keepPreviousData,
    queryFn: () =>
      rpc<Paged<HistoryItem>>('get_practice_history', {
        p_subject_id: params.subjectId,
        p_result: params.result,
        p_limit: params.pageSize,
        p_offset: (params.page - 1) * params.pageSize,
      }),
  });
}

// ------------------------------------------------------------------ practice
export interface PracticeQueryParams {
  subjectId?: string | null;
  topicId?: string | null;
  search?: string | null;
  filter?: PracticeFilter;
  difficulty?: DifficultyLevel | null;
  seed?: string | null;
  limit?: number;
  offset?: number;
}

export function fetchPracticeQuestions(p: PracticeQueryParams) {
  return rpc<Paged<PracticeQuestion>>('list_practice_questions', {
    p_subject_id: p.subjectId || null,
    p_topic_id: p.topicId || null,
    p_search: p.search || null,
    p_filter: p.filter ?? 'all',
    p_difficulty: p.difficulty || null,
    p_seed: p.seed || null,
    p_limit: p.limit ?? 20,
    p_offset: p.offset ?? 0,
  });
}

export function usePracticeQuestions(p: PracticeQueryParams, enabled = true) {
  return useQuery({
    queryKey: ['student', 'questions', p],
    queryFn: () => fetchPracticeQuestions(p),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useSubmitAnswer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { questionId: string; selected: OptionLabel; mode?: PracticeMode; seconds?: number }) =>
      rpc<PracticeFeedback>('submit_practice_answer', {
        p_question_id: v.questionId,
        p_selected_option: v.selected,
        p_mode: v.mode ?? 'practice',
        p_time_spent_seconds: v.seconds ?? null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student', 'dashboard'] });
      qc.invalidateQueries({ queryKey: ['student', 'analytics'] });
      qc.invalidateQueries({ queryKey: ['student', 'history'] });
    },
  });
}

export function useSolution(questionId: string | null) {
  return useQuery({
    queryKey: ['student', 'solution', questionId],
    queryFn: () => rpc<Solution>('get_question_solution', { p_question_id: questionId }),
    enabled: !!questionId,
    staleTime: 10 * 60_000,
  });
}

export function useToggleBookmark() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ questionId, bookmarked }: { questionId: string; bookmarked: boolean }) => {
      assertConfigured();
      if (!user) throw new Error('Please sign in again.');
      if (bookmarked) {
        const { error } = await supabase.from('bookmarks').insert({ user_id: user.id, question_id: questionId });
        if (error && error.code !== '23505') throw error;
      } else {
        const { error } = await supabase.from('bookmarks').delete().eq('user_id', user.id).eq('question_id', questionId);
        if (error) throw error;
      }
      return bookmarked;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['student', 'dashboard'] });
      qc.invalidateQueries({ queryKey: ['student', 'questions'] });
    },
  });
}

// ------------------------------------------------------------------ exams
export function useMyExams() {
  return useQuery({ queryKey: ['student', 'exams'], queryFn: () => rpc<MyExam[]>('list_my_exams') });
}

export interface ExamHistoryRow {
  id: string;
  exam_id: string;
  status: string;
  attempt_number: number;
  started_at: string;
  submitted_at: string | null;
  score_percent: number | null;
  correct_count: number | null;
  total_questions: number;
  passed: boolean | null;
  submission_type: string | null;
  mock_exams: { title: string } | null;
}

export function useExamHistory(page: number, pageSize: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['student', 'exam-history', page, pageSize],
    placeholderData: keepPreviousData,
    enabled: !!user,
    queryFn: async () => {
      assertConfigured();
      const from = (page - 1) * pageSize;
      const { data, error, count } = await supabase
        .from('exam_attempts')
        .select('id, exam_id, status, attempt_number, started_at, submitted_at, score_percent, correct_count, total_questions, passed, submission_type, mock_exams(title)', { count: 'exact' })
        .eq('user_id', user!.id)
        .order('started_at', { ascending: false })
        .range(from, from + pageSize - 1);
      if (error) throw error;
      return { total: count ?? 0, items: (data ?? []) as unknown as ExamHistoryRow[] };
    },
  });
}

export function useStartExam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (examId: string) => rpc<string>('start_exam_attempt', { p_exam_id: examId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['student', 'exams'] }),
  });
}

export function fetchExamAttempt(attemptId: string) {
  return rpc<ExamAttemptPayload>('get_exam_attempt', { p_attempt_id: attemptId });
}

export function saveExamAnswer(attemptId: string, questionId: string, selected: OptionLabel | null, flagged: boolean) {
  return rpc<SaveAnswerResult>('save_exam_answer', {
    p_attempt_id: attemptId,
    p_question_id: questionId,
    p_selected_option: selected,
    p_is_flagged: flagged,
  });
}

export function submitExam(attemptId: string, answers: { question_id: string; selected_option: OptionLabel | null; is_flagged: boolean }[]) {
  return rpc<ExamResult>('submit_exam_attempt', { p_attempt_id: attemptId, p_answers: answers as unknown as Json });
}

export function useExamResult(attemptId: string | undefined) {
  return useQuery({
    queryKey: ['student', 'exam-result', attemptId],
    queryFn: () => rpc<ExamResult>('get_exam_result', { p_attempt_id: attemptId }),
    enabled: !!attemptId,
  });
}

export function useExamReview(attemptId: string | undefined, filter: string, page: number, pageSize: number) {
  return useQuery({
    queryKey: ['student', 'exam-review', attemptId, filter, page, pageSize],
    placeholderData: keepPreviousData,
    enabled: !!attemptId,
    queryFn: () =>
      rpc<Paged<ExamReviewItem>>('get_exam_review', {
        p_attempt_id: attemptId,
        p_filter: filter,
        p_limit: pageSize,
        p_offset: (page - 1) * pageSize,
      }),
  });
}
