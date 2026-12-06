/**
 * Typed interface of the Supabase `public` schema (supabase/migrations).
 * Keep in sync with the migrations, or regenerate with:
 *   npx supabase gen types typescript --project-id <ref> --schema public > src/types/database.ts
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type AppRole = 'owner' | 'admin' | 'content_manager' | 'student';
export type AccountStatus = 'active' | 'suspended';
export type ContentStatus = 'draft' | 'published' | 'archived';
export type OptionLabel = 'A' | 'B' | 'C' | 'D' | 'E';
export type MediaPlacement = 'stem' | 'explanation';
export type DifficultyLevel = 'easy' | 'medium' | 'hard';
export type SubjectCategory = 'clinical' | 'basic' | 'other';
export type ExamStatus = 'draft' | 'published' | 'archived';
export type AttemptStatus = 'in_progress' | 'submitted';
export type SubmissionType = 'manual' | 'timeout';
export type MessageStatus = 'new' | 'read' | 'resolved';
export type PracticeMode = 'practice' | 'review' | 'bookmarks';

type Table<Row, Insert, Update, Rel extends unknown[] = []> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: Rel;
};

export type ProfileRow = {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  institution: string | null;
  training_level: string | null;
  target_exam: string | null;
  status: AccountStatus;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
};
export type UserRoleRow = {
  user_id: string;
  role: AppRole;
  granted_by: string | null;
  created_at: string;
  updated_at: string;
};
export type SubjectRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: SubjectCategory;
  icon: string;
  sort_order: number;
  is_published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};
export type TopicRow = {
  id: string;
  subject_id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  is_published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};
export type QuestionRow = {
  id: string;
  subject_id: string;
  topic_id: string | null;
  stem: string;
  difficulty: DifficultyLevel | null;
  status: ContentStatus;
  published_at: string | null;
  stem_fingerprint: string;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};
export type QuestionOptionRow = {
  question_id: string;
  label: OptionLabel;
  body: string;
};
export type QuestionKeyRow = {
  question_id: string;
  correct_option: OptionLabel;
  explanation: string;
  updated_at: string;
};
export type QuestionReferenceRow = {
  id: string;
  question_id: string;
  citation: string;
  url: string | null;
  sort_order: number;
};
export type BookmarkRow = {
  user_id: string;
  question_id: string;
  created_at: string;
};
export type StudentAttemptRow = {
  id: number;
  user_id: string;
  question_id: string;
  selected_option: OptionLabel;
  is_correct: boolean;
  mode: PracticeMode;
  time_spent_seconds: number | null;
  created_at: string;
};
export type MockExamRow = {
  id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  duration_minutes: number;
  question_count: number;
  pass_percent: number;
  max_attempts: number | null;
  shuffle_questions: boolean;
  allow_review: boolean;
  show_explanations: boolean;
  available_from: string | null;
  available_until: string | null;
  status: ExamStatus;
  published_at: string | null;
  archived_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};
export type MockExamQuestionRow = {
  exam_id: string;
  question_id: string;
  position: number;
};
export type ExamAttemptRow = {
  id: string;
  exam_id: string;
  user_id: string;
  attempt_number: number;
  status: AttemptStatus;
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
  submission_type: SubmissionType | null;
  total_questions: number;
  answered_count: number | null;
  correct_count: number | null;
  score_percent: number | null;
  passed: boolean | null;
};
export type ContactMessageRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: MessageStatus;
  handled_by: string | null;
  created_at: string;
  updated_at: string;
};
export type QuestionImportRow = {
  id: string;
  file_name: string;
  mode: 'all_or_nothing' | 'valid_only';
  total_rows: number;
  inserted_rows: number;
  failed_rows: number;
  rolled_back: boolean;
  errors: Json;
  imported: Json;
  created_by: string | null;
  created_at: string;
};
export type AuditLogRow = {
  id: number;
  actor_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Json;
  created_at: string;
};

export type MediaAssetRow = {
  id: string;
  storage_path: string;
  mime_type: 'image/png' | 'image/jpeg' | 'image/webp';
  byte_size: number;
  width: number | null;
  height: number | null;
  title: string;
  alt_text: string;
  caption: string | null;
  credit: string;
  licence: string;
  source_url: string | null;
  subject_id: string | null;
  topic_id: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type QuestionMediaRow = {
  question_id: string;
  asset_id: string;
  placement: MediaPlacement;
  position: number;
};

type Rel<FK extends string, Cols extends string[], Ref extends string, RefCols extends string[]> = {
  foreignKeyName: FK;
  columns: Cols;
  isOneToOne: false;
  referencedRelation: Ref;
  referencedColumns: RefCols;
};

export interface Database {
  public: {
    Tables: {
      profiles: Table<ProfileRow, Partial<ProfileRow> & { id: string; email: string }, Partial<Pick<ProfileRow, 'full_name' | 'phone' | 'institution' | 'training_level' | 'target_exam'>>>;
      user_roles: Table<UserRoleRow, never, never, [Rel<'user_roles_user_id_fkey', ['user_id'], 'profiles', ['id']>]>;
      subjects: Table<
        SubjectRow,
        Pick<SubjectRow, 'name' | 'slug'> & Partial<Omit<SubjectRow, 'id' | 'created_at' | 'updated_at'>>,
        Partial<Omit<SubjectRow, 'id' | 'created_at' | 'updated_at'>>
      >;
      topics: Table<
        TopicRow,
        Pick<TopicRow, 'name' | 'slug' | 'subject_id'> & Partial<Omit<TopicRow, 'id' | 'created_at' | 'updated_at'>>,
        Partial<Omit<TopicRow, 'id' | 'created_at' | 'updated_at'>>,
        [Rel<'topics_subject_id_fkey', ['subject_id'], 'subjects', ['id']>]
      >;
      questions: Table<
        QuestionRow,
        Pick<QuestionRow, 'subject_id' | 'stem'> & Partial<Pick<QuestionRow, 'topic_id' | 'difficulty' | 'status'>>,
        Partial<Pick<QuestionRow, 'subject_id' | 'topic_id' | 'stem' | 'difficulty' | 'status'>>,
        [
          Rel<'questions_subject_id_fkey', ['subject_id'], 'subjects', ['id']>,
          Rel<'questions_topic_id_subject_id_fkey', ['topic_id', 'subject_id'], 'topics', ['id', 'subject_id']>,
        ]
      >;
      question_options: Table<QuestionOptionRow, QuestionOptionRow, Partial<QuestionOptionRow>, [Rel<'question_options_question_id_fkey', ['question_id'], 'questions', ['id']>]>;
      question_keys: Table<
        QuestionKeyRow,
        Omit<QuestionKeyRow, 'updated_at'>,
        Partial<Omit<QuestionKeyRow, 'updated_at'>>,
        [Rel<'question_keys_question_id_fkey', ['question_id'], 'questions', ['id']>]
      >;
      question_references: Table<
        QuestionReferenceRow,
        Omit<QuestionReferenceRow, 'id'>,
        Partial<QuestionReferenceRow>,
        [Rel<'question_references_question_id_fkey', ['question_id'], 'questions', ['id']>]
      >;
      bookmarks: Table<
        BookmarkRow,
        Pick<BookmarkRow, 'user_id' | 'question_id'>,
        never,
        [Rel<'bookmarks_question_id_fkey', ['question_id'], 'questions', ['id']>]
      >;
      student_attempts: Table<
        StudentAttemptRow,
        never,
        never,
        [Rel<'student_attempts_question_id_fkey', ['question_id'], 'questions', ['id']>]
      >;
      mock_exams: Table<
        MockExamRow,
        Pick<MockExamRow, 'title'> & Partial<Omit<MockExamRow, 'id' | 'created_at' | 'updated_at' | 'published_at' | 'archived_at'>>,
        Partial<Omit<MockExamRow, 'id' | 'created_at' | 'updated_at' | 'published_at' | 'archived_at'>>
      >;
      mock_exam_questions: Table<
        MockExamQuestionRow,
        MockExamQuestionRow,
        Partial<MockExamQuestionRow>,
        [
          Rel<'mock_exam_questions_exam_id_fkey', ['exam_id'], 'mock_exams', ['id']>,
          Rel<'mock_exam_questions_question_id_fkey', ['question_id'], 'questions', ['id']>,
        ]
      >;
      exam_attempts: Table<
        ExamAttemptRow,
        never,
        never,
        [
          Rel<'exam_attempts_exam_id_fkey', ['exam_id'], 'mock_exams', ['id']>,
          Rel<'exam_attempts_user_id_fkey', ['user_id'], 'profiles', ['id']>,
        ]
      >;
      contact_messages: Table<ContactMessageRow, never, Partial<Pick<ContactMessageRow, 'status' | 'handled_by'>>>;
      question_imports: Table<QuestionImportRow, never, never>;
      media_assets: Table<
        MediaAssetRow,
        never,
        never,
        [
          Rel<'media_assets_subject_id_fkey', ['subject_id'], 'subjects', ['id']>,
          Rel<'media_assets_topic_id_fkey', ['topic_id'], 'topics', ['id']>,
        ]
      >;
      question_media: Table<
        QuestionMediaRow,
        never,
        never,
        [
          Rel<'question_media_question_id_fkey', ['question_id'], 'questions', ['id']>,
          Rel<'question_media_asset_id_fkey', ['asset_id'], 'media_assets', ['id']>,
        ]
      >;
      audit_log: Table<AuditLogRow, never, never, [Rel<'audit_log_actor_id_fkey', ['actor_id'], 'profiles', ['id']>]>;
    };
    Views: { [_ in never]: never };
    Functions: {
      current_app_role: { Args: Record<string, never>; Returns: AppRole | null };
      is_staff: { Args: Record<string, never>; Returns: boolean };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      touch_last_seen: { Args: Record<string, never>; Returns: undefined };
      submit_contact_message: {
        Args: { p_full_name: string; p_email: string; p_subject: string; p_message: string; p_phone?: string | null; p_website?: string | null; p_elapsed_ms?: number | null };
        Returns: boolean;
      };
      list_practice_questions: {
        Args: {
          p_subject_id?: string | null; p_topic_id?: string | null; p_search?: string | null; p_filter?: string;
          p_difficulty?: DifficultyLevel | null; p_seed?: string | null; p_limit?: number; p_offset?: number;
        };
        Returns: Json;
      };
      submit_practice_answer: {
        Args: { p_question_id: string; p_selected_option: OptionLabel; p_mode?: PracticeMode; p_time_spent_seconds?: number | null };
        Returns: Json;
      };
      get_question_solution: { Args: { p_question_id: string }; Returns: Json };
      get_student_dashboard: { Args: Record<string, never>; Returns: Json };
      get_student_analytics: { Args: { p_days?: number }; Returns: Json };
      get_practice_history: { Args: { p_subject_id?: string | null; p_result?: string; p_limit?: number; p_offset?: number }; Returns: Json };
      list_my_exams: { Args: Record<string, never>; Returns: Json };
      start_exam_attempt: { Args: { p_exam_id: string }; Returns: string };
      get_exam_attempt: { Args: { p_attempt_id: string }; Returns: Json };
      save_exam_answer: { Args: { p_attempt_id: string; p_question_id: string; p_selected_option: OptionLabel | null; p_is_flagged?: boolean }; Returns: Json };
      submit_exam_attempt: { Args: { p_attempt_id: string; p_answers?: Json | null }; Returns: Json };
      get_exam_result: { Args: { p_attempt_id: string }; Returns: Json };
      get_exam_review: { Args: { p_attempt_id: string; p_filter?: string; p_limit?: number; p_offset?: number }; Returns: Json };
      finalize_my_expired_attempts: { Args: Record<string, never>; Returns: number };
      finalize_all_expired_attempts: { Args: Record<string, never>; Returns: number };
      admin_save_question: { Args: { p_payload: Json }; Returns: string };
      admin_save_media_asset: { Args: { p_payload: Json }; Returns: string };
      admin_delete_media_asset: { Args: { p_id: string }; Returns: string };
      admin_set_question_media: { Args: { p_question_id: string; p_items: Json }; Returns: number };
      get_question_media: { Args: { p_question_ids: string[] }; Returns: Json };
      admin_set_question_status: { Args: { p_ids: string[]; p_status: ContentStatus }; Returns: number };
      admin_check_duplicates: { Args: { p_stems: string[] }; Returns: Json };
      admin_import_questions: {
        Args: { p_rows: Json; p_file_name: string; p_mode?: string; p_create_missing_topics?: boolean; p_default_status?: ContentStatus };
        Returns: Json;
      };
      admin_set_exam_questions: { Args: { p_exam_id: string; p_question_ids: string[] }; Returns: number };
      admin_autofill_exam: { Args: { p_exam_id: string; p_subject_ids: string[] | null; p_count: number }; Returns: number };
      admin_overview: { Args: Record<string, never>; Returns: Json };
      admin_exam_stats: { Args: { p_exam_id: string }; Returns: Json };
      admin_list_students: { Args: { p_search?: string | null; p_status?: AccountStatus | null; p_limit?: number; p_offset?: number }; Returns: Json };
      admin_get_student: { Args: { p_user_id: string }; Returns: Json };
      admin_list_team: { Args: Record<string, never>; Returns: Json };
      admin_find_user: {
        Args: { p_email: string };
        Returns: { id: string; email: string; full_name: string; role: AppRole; status: AccountStatus }[];
      };
      admin_set_user_role: { Args: { p_user_id: string; p_role: AppRole }; Returns: undefined };
      admin_set_user_status: { Args: { p_user_id: string; p_status: AccountStatus }; Returns: undefined };
      transfer_ownership: { Args: { p_new_owner: string }; Returns: undefined };
    };
    Enums: {
      app_role: AppRole;
      account_status: AccountStatus;
      content_status: ContentStatus;
      option_label: OptionLabel;
      media_placement: MediaPlacement;
      difficulty_level: DifficultyLevel;
      subject_category: SubjectCategory;
      exam_status: ExamStatus;
      attempt_status: AttemptStatus;
      submission_type: SubmissionType;
      message_status: MessageStatus;
      practice_mode: PracticeMode;
    };
    CompositeTypes: { [_ in never]: never };
  };
}
