/** Shapes of JSON returned by database functions (see supabase/migrations). */
import type {
  AccountStatus, AppRole, AttemptStatus, ContentStatus, DifficultyLevel, MediaPlacement, OptionLabel, SubmissionType,
} from './database';

/** Every label a question may use. A–D are always present; E is optional. */
export const OPTION_LABELS: OptionLabel[] = ['A', 'B', 'C', 'D', 'E'];
export const REQUIRED_OPTION_LABELS: OptionLabel[] = ['A', 'B', 'C', 'D'];

/** An image attached to a question, as returned by get_question_media(). */
export interface QuestionMediaItem {
  asset_id: string;
  path: string;
  placement: MediaPlacement;
  position: number;
  title: string;
  alt_text: string;
  caption: string | null;
  credit: string;
  licence: string;
  source_url: string | null;
  width: number | null;
  height: number | null;
}
export type QuestionMediaMap = Record<string, QuestionMediaItem[]>;

export interface Paged<T> {
  total: number;
  items: T[];
}

export interface OptionItem {
  label: OptionLabel;
  body: string;
}

export interface Reference {
  citation: string;
  url: string | null;
}

export interface PracticeQuestion {
  id: string;
  stem: string;
  difficulty: DifficultyLevel | null;
  subject: { id: string; name: string };
  topic: { id: string; name: string } | null;
  options: OptionItem[];
  is_bookmarked: boolean;
  attempts_count: number;
  last_attempt: { selected_option: OptionLabel; is_correct: boolean; created_at: string } | null;
}

export interface PracticeFeedback {
  is_correct: boolean;
  selected_option: OptionLabel;
  correct_option: OptionLabel;
  explanation: string;
  references: Reference[];
}

export interface Solution {
  correct_option: OptionLabel;
  explanation: string;
  references: Reference[];
}

export type PracticeFilter = 'all' | 'unattempted' | 'attempted' | 'incorrect' | 'correct' | 'bookmarked';

export type DailyPoint = {
  date: string;
  attempts: number;
  correct: number;
};

export interface StudentDashboard {
  totals: { attempts: number; correct: number; incorrect: number; unique_questions: number; accuracy: number | null; last_7_days: number };
  bookmarks: number;
  open_incorrect: number;
  subjects: { id: string; name: string; slug: string; icon: string; total_questions: number; unique_attempted: number; attempts: number; correct: number }[];
  weak_topics: { id: string; name: string; subject_id: string; subject_name: string; attempts: number; accuracy: number }[];
  recent_activity: { id: number; question_id: string; stem: string; subject_name: string; is_correct: boolean; created_at: string }[];
  continue: { subject_id: string; subject_name: string; topic_id: string | null; topic_name: string | null; last_practiced_at: string } | null;
  daily: DailyPoint[];
  exams: {
    available: number;
    in_progress: { attempt_id: string; exam_id: string; title: string; expires_at: string }[];
    recent: { attempt_id: string; exam_id: string; title: string; score_percent: number; correct_count: number; total_questions: number; passed: boolean; submitted_at: string }[];
  };
}

export interface StudentAnalytics {
  days: number;
  daily: DailyPoint[];
  subjects: { id: string; name: string; attempts: number; correct: number; unique_questions: number; accuracy: number }[];
  topics: { id: string; name: string; subject_name: string; attempts: number; correct: number; accuracy: number }[];
  difficulty: { difficulty: string; attempts: number; accuracy: number }[];
  exams: { attempt_id: string; title: string; score_percent: number; submitted_at: string }[];
}

export interface HistoryItem {
  id: number;
  question_id: string;
  selected_option: OptionLabel;
  is_correct: boolean;
  mode: string;
  created_at: string;
  stem: string;
  subject_id: string;
  subject_name: string;
  topic_name: string | null;
  available: boolean;
}

export interface MyExam {
  id: string;
  title: string;
  description: string | null;
  duration_minutes: number;
  question_count: number;
  pass_percent: number;
  max_attempts: number | null;
  available_from: string | null;
  available_until: string | null;
  allow_review: boolean;
  published_at: string | null;
  is_open: boolean;
  attempts_used: number;
  active_attempt_id: string | null;
  best_score: number | null;
  last_attempt_id: string | null;
}

export interface ExamAttemptQuestion {
  question_id: string;
  position: number;
  stem: string;
  subject_name: string;
  options: OptionItem[];
  selected_option: OptionLabel | null;
  is_flagged: boolean;
}

export interface ExamAttemptPayload {
  attempt: {
    id: string;
    status: AttemptStatus;
    started_at: string;
    expires_at: string;
    submitted_at: string | null;
    total_questions: number;
    attempt_number: number;
    server_now: string;
  };
  exam: { id: string; title: string; instructions: string | null; duration_minutes: number };
  questions: ExamAttemptQuestion[];
}

export interface SaveAnswerResult {
  saved: boolean;
  status: AttemptStatus;
  reason?: 'time_up';
  message?: string;
}

export interface ExamResult {
  attempt: {
    id: string;
    attempt_number: number;
    started_at: string;
    submitted_at: string;
    submission_type: SubmissionType;
    total_questions: number;
    answered_count: number;
    correct_count: number;
    incorrect_count: number;
    unanswered_count: number;
    score_percent: number;
    passed: boolean;
    duration_seconds: number;
  };
  exam: { id: string; title: string; pass_percent: number; allow_review: boolean; show_explanations: boolean; duration_minutes: number };
  subjects: { id: string; name: string; total: number; correct: number; incorrect: number; unanswered: number; accuracy: number }[];
  /** Per-topic breakdown (migration 20261206000100); questions without a topic are not included. */
  topics?: ExamTopicResult[];
}

export interface ExamTopicResult {
  id: string;
  name: string;
  subject_id: string;
  subject_name: string;
  total: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  accuracy: number;
}

export interface ExamReviewItem {
  question_id: string;
  position: number;
  stem: string;
  subject_name: string;
  options: OptionItem[];
  selected_option: OptionLabel | null;
  is_flagged: boolean;
  is_correct: boolean;
  correct_option: OptionLabel;
  explanation: string | null;
  references: Reference[] | null;
}

// ---------------------------------------------------------------- admin
export interface AdminOverview {
  students: { total: number; active: number; suspended: number; new_30d: number; active_7d: number };
  questions: { total: number; published: number; draft: number; archived: number };
  subjects: { id: string; name: string; is_published: boolean; total: number; published: number; draft: number }[];
  exams: {
    total: number; published: number; draft: number; archived: number;
    attempts_submitted: number; attempts_in_progress: number; average_score: number | null; pass_rate: number | null;
  };
  practice: { attempts: number; attempts_30d: number; accuracy: number | null };
  daily: { date: string; practice: number; exams: number; registrations: number }[];
  subject_performance: { id: string; name: string; attempts: number; accuracy: number }[];
  recent_students: { id: string; full_name: string; email: string; created_at: string }[];
  recent_exam_attempts: { id: string; score_percent: number; passed: boolean; submitted_at: string; exam_title: string; student_name: string; student_id: string }[];
  messages_new: number | null;
}

export interface ExamStats {
  summary: {
    attempts: number; submitted: number; in_progress: number; students: number;
    average_score: number | null; best_score: number | null; lowest_score: number | null;
    pass_rate: number | null; average_minutes: number | null; timeouts: number;
  };
  distribution: { bucket: number; label: string; count: number }[];
  hardest_questions: { question_id: string; stem: string; answered: number; correct_rate: number }[];
  attempts: {
    id: string; status: AttemptStatus; started_at: string; submitted_at: string | null; score_percent: number | null;
    passed: boolean | null; submission_type: SubmissionType | null; attempt_number: number;
    student_id: string; student_name: string; student_email: string;
  }[];
}

export interface StudentListItem {
  id: string;
  full_name: string;
  email: string;
  status: AccountStatus;
  institution: string | null;
  created_at: string;
  last_seen_at: string | null;
  attempts: number;
  accuracy: number | null;
  exams_submitted: number;
  average_exam_score: number | null;
}

export interface StudentDetail {
  profile: {
    id: string; email: string; full_name: string; phone: string | null; institution: string | null;
    training_level: string | null; target_exam: string | null; status: AccountStatus; role: AppRole;
    created_at: string; last_seen_at: string | null;
  };
  totals: { attempts: number; correct: number; incorrect: number; unique_questions: number; accuracy: number | null; last_activity: string | null };
  bookmarks: number;
  subjects: { id: string; name: string; attempts: number; correct: number; accuracy: number }[];
  recent_activity: { id: number; stem: string; subject_name: string; is_correct: boolean; created_at: string }[];
  exams: {
    id: string; title: string; status: AttemptStatus; started_at: string; submitted_at: string | null; score_percent: number | null;
    passed: boolean | null; correct_count: number | null; total_questions: number; submission_type: SubmissionType | null;
  }[];
}

export interface TeamMember {
  id: string;
  full_name: string;
  email: string;
  status: AccountStatus;
  last_seen_at: string | null;
  role: AppRole;
  role_since: string;
  granted_by_name: string | null;
}

export interface ImportRowPayload {
  row: number;
  subject: string;
  topic: string;
  stem: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  /** Optional fifth choice. */
  option_e?: string;
  correct: string;
  explanation: string;
  references: string;
  difficulty: string;
  status: string;
}

export interface ImportError {
  row: number;
  field: string;
  message: string;
}

export interface ImportResult {
  import_id: string;
  total: number;
  inserted: number;
  failed: number;
  rolled_back: boolean;
  errors: ImportError[];
  imported: ImportedRow[];
}

export interface ImportedRow {
  row: number;
  question_id: string;
  stem: string;
}

export interface QuestionPayload {
  id?: string;
  subject_id: string;
  topic_id: string | null;
  stem: string;
  difficulty: DifficultyLevel | null;
  status: ContentStatus;
  options: Partial<Record<OptionLabel, string>>;
  correct_option: OptionLabel;
  explanation: string;
  references: { citation: string; url: string | null }[];
  media?: { asset_id: string; placement: MediaPlacement }[];
}
