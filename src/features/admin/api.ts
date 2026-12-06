import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, assertConfigured } from '@/lib/supabase';
import { escapeLike } from '@/lib/utils';
import type {
  AccountStatus, AppRole, ContentStatus, DifficultyLevel, ExamStatus, Json, MessageStatus, MockExamRow, OptionLabel,
  QuestionImportRow, SubjectRow, TopicRow,
} from '@/types/database';
import type { AdminOverview, ExamStats, ImportedRow, ImportError, ImportResult, ImportRowPayload, Paged, QuestionPayload, StudentDetail, StudentListItem, TeamMember } from '@/types/domain';

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  assertConfigured();
  const { data, error } = await (supabase.rpc as unknown as (f: string, a?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>)(fn, args);
  if (error) throw error;
  return data as T;
}

// ------------------------------------------------------------------ overview
export function useAdminOverview() {
  return useQuery({ queryKey: ['admin', 'overview'], queryFn: () => rpc<AdminOverview>('admin_overview') });
}

// ------------------------------------------------------------------ subjects & topics
export type AdminSubject = SubjectRow & { topics: (TopicRow & { questions: { count: number }[] })[]; questions: { count: number }[] };

export function useAdminSubjects() {
  return useQuery({
    queryKey: ['admin', 'subjects'],
    queryFn: async (): Promise<AdminSubject[]> => {
      assertConfigured();
      const { data, error } = await supabase
        .from('subjects')
        .select('*, questions(count), topics(*, questions(count))')
        .order('sort_order')
        .order('name');
      if (error) throw error;
      return ((data ?? []) as unknown as AdminSubject[]).map((s) => ({
        ...s,
        topics: [...s.topics].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
      }));
    },
  });
}

export function useSaveSubject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: Partial<SubjectRow> & { name: string; slug: string }) => {
      assertConfigured();
      const payload = {
        name: v.name, slug: v.slug, description: v.description ?? null, category: v.category ?? 'clinical',
        icon: v.icon ?? 'book-open', sort_order: v.sort_order ?? 0, is_published: v.is_published ?? true,
      };
      const res = v.id ? await supabase.from('subjects').update(payload).eq('id', v.id) : await supabase.from('subjects').insert(payload);
      if (res.error) throw res.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'subjects'] }),
  });
}

export function useSaveTopic() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: Partial<TopicRow> & { name: string; slug: string; subject_id: string }) => {
      assertConfigured();
      const payload = { name: v.name, slug: v.slug, subject_id: v.subject_id, description: v.description ?? null, sort_order: v.sort_order ?? 0, is_published: v.is_published ?? true };
      const res = v.id ? await supabase.from('topics').update(payload).eq('id', v.id) : await supabase.from('topics').insert(payload);
      if (res.error) throw res.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'subjects'] }),
  });
}

export function useDeleteEntity(table: 'subjects' | 'topics') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      assertConfigured();
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'subjects'] }),
  });
}

// ------------------------------------------------------------------ questions
export interface QuestionListFilters {
  search: string;
  subjectId: string | null;
  topicId: string | null;
  status: ContentStatus | null;
  difficulty: DifficultyLevel | null;
  page: number;
  pageSize: number;
}

export interface AdminQuestionListItem {
  id: string;
  stem: string;
  status: ContentStatus;
  difficulty: DifficultyLevel | null;
  updated_at: string;
  created_at: string;
  subject: { id: string; name: string } | null;
  topic: { id: string; name: string } | null;
}

export function useAdminQuestions(f: QuestionListFilters) {
  return useQuery({
    queryKey: ['admin', 'questions', f],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Paged<AdminQuestionListItem>> => {
      assertConfigured();
      let q = supabase
        .from('questions')
        .select('id, stem, status, difficulty, updated_at, created_at, subject:subjects(id, name), topic:topics(id, name)', { count: 'exact' });
      if (f.subjectId) q = q.eq('subject_id', f.subjectId);
      if (f.topicId) q = q.eq('topic_id', f.topicId);
      if (f.status) q = q.eq('status', f.status);
      if (f.difficulty) q = q.eq('difficulty', f.difficulty);
      if (f.search.trim().length >= 2) q = q.ilike('stem', `%${escapeLike(f.search.trim())}%`);
      const from = (f.page - 1) * f.pageSize;
      const { data, error, count } = await q.order('updated_at', { ascending: false }).range(from, from + f.pageSize - 1);
      if (error) throw error;
      return { total: count ?? 0, items: (data ?? []) as unknown as AdminQuestionListItem[] };
    },
  });
}

export interface AdminQuestionDetail {
  id: string;
  subject_id: string;
  topic_id: string | null;
  stem: string;
  difficulty: DifficultyLevel | null;
  status: ContentStatus;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  question_options: { label: OptionLabel; body: string }[];
  question_keys: { correct_option: OptionLabel; explanation: string } | null;
  question_references: { citation: string; url: string | null; sort_order: number }[];
  question_media: { asset_id: string; placement: 'stem' | 'explanation'; position: number }[];
}

export function useAdminQuestion(id: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'question', id],
    enabled: !!id,
    queryFn: async (): Promise<AdminQuestionDetail> => {
      assertConfigured();
      const { data, error } = await supabase
        .from('questions')
        .select('id, subject_id, topic_id, stem, difficulty, status, created_at, updated_at, published_at, question_options(label, body), question_keys(correct_option, explanation), question_references(citation, url, sort_order), question_media(asset_id, placement, position)')
        .eq('id', id!)
        .single();
      if (error) throw error;
      const d = data as unknown as AdminQuestionDetail & { question_keys: AdminQuestionDetail['question_keys'] | AdminQuestionDetail['question_keys'][] };
      // question_keys is 1:1; PostgREST may return an object or a single-item array.
      const key = Array.isArray(d.question_keys) ? (d.question_keys[0] ?? null) : d.question_keys;
      return { ...d, question_keys: key };
    },
  });
}

export function useSaveQuestion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: QuestionPayload) => rpc<string>('admin_save_question', { p_payload: payload as unknown as Json }),
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ['admin', 'questions'] });
      qc.invalidateQueries({ queryKey: ['admin', 'question', id] });
      qc.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
  });
}

export function useSetQuestionStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, status }: { ids: string[]; status: ContentStatus }) => rpc<number>('admin_set_question_status', { p_ids: ids, p_status: status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'questions'] });
      qc.invalidateQueries({ queryKey: ['admin', 'question'] });
      qc.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
  });
}

export function useDeleteQuestions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      assertConfigured();
      const { error } = await supabase.from('questions').delete().in('id', ids);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'questions'] });
      qc.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
  });
}

// ------------------------------------------------------------------ import
export function checkDuplicates(stems: string[]) {
  return rpc<{ index: number; question_id: string; status: ContentStatus }[]>('admin_check_duplicates', { p_stems: stems });
}

export function importQuestions(args: { rows: ImportRowPayload[]; fileName: string; mode: 'all_or_nothing' | 'valid_only'; createMissingTopics: boolean; defaultStatus: ContentStatus }) {
  return rpc<ImportResult>('admin_import_questions', {
    p_rows: args.rows as unknown as Json,
    p_file_name: args.fileName,
    p_mode: args.mode,
    p_create_missing_topics: args.createMissingTopics,
    p_default_status: args.defaultStatus,
  });
}

export type ImportHistoryItem = Omit<QuestionImportRow, 'errors' | 'imported' | 'created_by'>;

export function useImportHistory() {
  return useQuery({
    queryKey: ['admin', 'imports'],
    queryFn: async (): Promise<ImportHistoryItem[]> => {
      assertConfigured();
      // The per-row report columns can be large; they are fetched on demand.
      const { data, error } = await supabase
        .from('question_imports')
        .select('id, file_name, mode, total_rows, inserted_rows, failed_rows, rolled_back, created_at')
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Full row-level report (imported + rejected rows) of a past import. */
export async function fetchImportReport(id: string): Promise<{ errors: ImportError[]; imported: ImportedRow[] }> {
  assertConfigured();
  const { data, error } = await supabase.from('question_imports').select('errors, imported').eq('id', id).single();
  if (error) throw error;
  return { errors: (data.errors ?? []) as unknown as ImportError[], imported: (data.imported ?? []) as unknown as ImportedRow[] };
}

// ------------------------------------------------------------------ exams
export type AdminExamListItem = MockExamRow & { mock_exam_questions: { count: number }[]; exam_attempts: { count: number }[] };

export function useAdminExams(status: ExamStatus | null) {
  return useQuery({
    queryKey: ['admin', 'exams', status],
    queryFn: async (): Promise<AdminExamListItem[]> => {
      assertConfigured();
      let q = supabase.from('mock_exams').select('*, mock_exam_questions(count), exam_attempts(count)');
      if (status) q = q.eq('status', status);
      const { data, error } = await q.order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as AdminExamListItem[];
    },
  });
}

export function useAdminExam(id: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'exam', id],
    enabled: !!id,
    queryFn: async (): Promise<MockExamRow> => {
      assertConfigured();
      const { data, error } = await supabase.from('mock_exams').select('*').eq('id', id!).single();
      if (error) throw error;
      return data;
    },
  });
}

export interface ExamQuestionItem {
  position: number;
  question: { id: string; stem: string; status: ContentStatus; difficulty: DifficultyLevel | null; subject: { name: string } | null; topic: { name: string } | null };
}

export function useExamQuestions(examId: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'exam-questions', examId],
    enabled: !!examId,
    queryFn: async (): Promise<ExamQuestionItem[]> => {
      assertConfigured();
      const { data, error } = await supabase
        .from('mock_exam_questions')
        .select('position, question:questions(id, stem, status, difficulty, subject:subjects(name), topic:topics(name))')
        .eq('exam_id', examId!)
        .order('position');
      if (error) throw error;
      return (data ?? []) as unknown as ExamQuestionItem[];
    },
  });
}

export function useSaveExam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: Partial<MockExamRow> & { title: string }) => {
      assertConfigured();
      const payload = {
        title: v.title, description: v.description ?? null, instructions: v.instructions ?? null,
        duration_minutes: v.duration_minutes, question_count: v.question_count, pass_percent: v.pass_percent,
        max_attempts: v.max_attempts ?? null, shuffle_questions: v.shuffle_questions, allow_review: v.allow_review,
        show_explanations: v.show_explanations, available_from: v.available_from ?? null, available_until: v.available_until ?? null,
      };
      if (v.id) {
        const { error } = await supabase.from('mock_exams').update(payload).eq('id', v.id);
        if (error) throw error;
        return v.id;
      }
      const { data, error } = await supabase.from('mock_exams').insert(payload).select('id').single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ['admin', 'exams'] });
      qc.invalidateQueries({ queryKey: ['admin', 'exam', id] });
    },
  });
}

export function useSetExamStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ExamStatus }) => {
      assertConfigured();
      const { error } = await supabase.from('mock_exams').update({ status }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['admin', 'exams'] });
      qc.invalidateQueries({ queryKey: ['admin', 'exam', v.id] });
      qc.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
  });
}

export function useDeleteExam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      assertConfigured();
      const { error } = await supabase.from('mock_exams').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'exams'] }),
  });
}

export function useSetExamQuestions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ examId, ids }: { examId: string; ids: string[] }) => rpc<number>('admin_set_exam_questions', { p_exam_id: examId, p_question_ids: ids }),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['admin', 'exam-questions', v.examId] });
      qc.invalidateQueries({ queryKey: ['admin', 'exams'] });
    },
  });
}

export function useAutofillExam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ examId, subjectIds, count }: { examId: string; subjectIds: string[]; count: number }) =>
      rpc<number>('admin_autofill_exam', { p_exam_id: examId, p_subject_ids: subjectIds.length ? subjectIds : null, p_count: count }),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['admin', 'exam-questions', v.examId] });
      qc.invalidateQueries({ queryKey: ['admin', 'exams'] });
    },
  });
}

export function useExamStats(examId: string | undefined) {
  return useQuery({ queryKey: ['admin', 'exam-stats', examId], enabled: !!examId, queryFn: () => rpc<ExamStats>('admin_exam_stats', { p_exam_id: examId }) });
}

// ------------------------------------------------------------------ students
export function useStudents(search: string, status: AccountStatus | null, page: number, pageSize: number) {
  return useQuery({
    queryKey: ['admin', 'students', search, status, page, pageSize],
    placeholderData: keepPreviousData,
    queryFn: () => rpc<Paged<StudentListItem>>('admin_list_students', { p_search: search || null, p_status: status, p_limit: pageSize, p_offset: (page - 1) * pageSize }),
  });
}

export function useStudent(id: string | undefined) {
  return useQuery({ queryKey: ['admin', 'student', id], enabled: !!id, queryFn: () => rpc<StudentDetail>('admin_get_student', { p_user_id: id }) });
}

export function useSetUserStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: AccountStatus }) => rpc<void>('admin_set_user_status', { p_user_id: userId, p_status: status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'students'] });
      qc.invalidateQueries({ queryKey: ['admin', 'student'] });
      qc.invalidateQueries({ queryKey: ['admin', 'team'] });
    },
  });
}

// ------------------------------------------------------------------ team & ownership
export function useTeam() {
  return useQuery({ queryKey: ['admin', 'team'], queryFn: () => rpc<TeamMember[]>('admin_list_team') });
}

export function findUser(email: string) {
  return rpc<{ id: string; email: string; full_name: string; role: AppRole; status: AccountStatus }[]>('admin_find_user', { p_email: email });
}

export function useSetUserRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: AppRole }) => rpc<void>('admin_set_user_role', { p_user_id: userId, p_role: role }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'team'] });
      qc.invalidateQueries({ queryKey: ['admin', 'audit'] });
      qc.invalidateQueries({ queryKey: ['admin', 'students'] });
    },
  });
}

export function useTransferOwnership() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (newOwner: string) => rpc<void>('transfer_ownership', { p_new_owner: newOwner }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  });
}

export interface AuditEntry {
  id: number;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Json;
  created_at: string;
  actor: { full_name: string; email: string } | null;
}

export function useAuditLog() {
  return useQuery({
    queryKey: ['admin', 'audit'],
    queryFn: async (): Promise<AuditEntry[]> => {
      assertConfigured();
      const { data, error } = await supabase
        .from('audit_log')
        .select('id, action, target_type, target_id, details, created_at, actor:profiles(full_name, email)')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as AuditEntry[];
    },
  });
}

// ------------------------------------------------------------------ messages
export function useMessages(status: MessageStatus | null, page: number, pageSize: number) {
  return useQuery({
    queryKey: ['admin', 'messages', status, page, pageSize],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      assertConfigured();
      let q = supabase.from('contact_messages').select('*', { count: 'exact' });
      if (status) q = q.eq('status', status);
      const from = (page - 1) * pageSize;
      const { data, error, count } = await q.order('created_at', { ascending: false }).range(from, from + pageSize - 1);
      if (error) throw error;
      return { total: count ?? 0, items: data ?? [] };
    },
  });
}

export function useUpdateMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status, handledBy }: { id: string; status: MessageStatus; handledBy: string | null }) => {
      assertConfigured();
      const { error } = await supabase.from('contact_messages').update({ status, handled_by: handledBy }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'messages'] });
      qc.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
  });
}

export function useDeleteMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      assertConfigured();
      const { error } = await supabase.from('contact_messages').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'messages'] }),
  });
}

export function useFinalizeExpired() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => rpc<number>('finalize_all_expired_attempts'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  });
}

// ------------------------------------------------------------------ bulk edit & export
export interface BulkQuestionChanges {
  subject_id?: string;
  topic_id?: string | null;
  difficulty?: DifficultyLevel | null;
}

/** Move many questions to another subject/topic or set their difficulty (staff only). */
export function useBulkUpdateQuestions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, changes }: { ids: string[]; changes: BulkQuestionChanges }) =>
      rpc<number>('admin_bulk_update_questions', { p_ids: ids, p_changes: changes as unknown as Json }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'questions'] });
      qc.invalidateQueries({ queryKey: ['admin', 'question'] });
      qc.invalidateQueries({ queryKey: ['admin', 'subjects'] });
    },
  });
}

export interface ExportedQuestion {
  id: string;
  stem: string;
  status: ContentStatus;
  difficulty: DifficultyLevel | null;
  subject: { name: string } | null;
  topic: { name: string } | null;
  question_options: { label: OptionLabel; body: string }[];
  question_keys: { correct_option: OptionLabel; explanation: string } | { correct_option: OptionLabel; explanation: string }[] | null;
  question_references: { citation: string; url: string | null; sort_order: number }[];
}

/**
 * Full questions (with answers and explanations) for export, either the given
 * ids or everything matching the list filters. Read in pages of 500.
 */
export async function fetchQuestionsForExport(f: Omit<QuestionListFilters, 'page' | 'pageSize'>, ids?: string[]): Promise<ExportedQuestion[]> {
  assertConfigured();
  const out: ExportedQuestion[] = [];
  const pageSize = 500;
  for (let from = 0; ; from += pageSize) {
    let q = supabase
      .from('questions')
      .select('id, stem, status, difficulty, subject:subjects(name), topic:topics(name), question_options(label, body), question_keys(correct_option, explanation), question_references(citation, url, sort_order)');
    if (ids?.length) q = q.in('id', ids.slice(from, from + pageSize));
    else {
      if (f.subjectId) q = q.eq('subject_id', f.subjectId);
      if (f.topicId) q = q.eq('topic_id', f.topicId);
      if (f.status) q = q.eq('status', f.status);
      if (f.difficulty) q = q.eq('difficulty', f.difficulty);
      if (f.search.trim().length >= 2) q = q.ilike('stem', `%${escapeLike(f.search.trim())}%`);
      q = q.range(from, from + pageSize - 1);
    }
    const { data, error } = await q.order('created_at', { ascending: true }).order('id');
    if (error) throw error;
    const rows = (data ?? []) as unknown as ExportedQuestion[];
    out.push(...rows);
    if (ids?.length ? from + pageSize >= ids.length : rows.length < pageSize) break;
  }
  return out;
}
