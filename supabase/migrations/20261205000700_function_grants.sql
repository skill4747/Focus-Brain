-- =============================================================================
-- Function privileges (least privilege).
-- Supabase grants EXECUTE on new public functions to anon/authenticated by
-- default; revoke everything, then grant only what each role should call.
-- Any function added in a future migration must be granted explicitly.
-- =============================================================================

alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;

-- Helpers referenced by RLS policies (evaluated with the caller's privileges).
grant execute on function public.current_app_role()           to anon, authenticated;
grant execute on function public.is_active_user()             to anon, authenticated;
grant execute on function public.is_staff()                   to anon, authenticated;
grant execute on function public.is_admin()                   to anon, authenticated;
grant execute on function public.is_owner()                   to anon, authenticated;
grant execute on function public.question_is_visible(uuid)    to authenticated;
grant execute on function public.like_escape(text)            to authenticated;

-- Public website
grant execute on function public.submit_contact_message(text, text, text, text, text, text, integer) to anon, authenticated;

-- Students (each function verifies auth.uid() and account status)
grant execute on function public.touch_last_seen()                                   to authenticated;
grant execute on function public.list_practice_questions(uuid, uuid, text, text, public.difficulty_level, text, integer, integer) to authenticated;
grant execute on function public.submit_practice_answer(uuid, public.option_label, public.practice_mode, integer) to authenticated;
grant execute on function public.get_question_solution(uuid)                         to authenticated;
grant execute on function public.get_student_dashboard()                             to authenticated;
grant execute on function public.get_student_analytics(integer)                      to authenticated;
grant execute on function public.get_practice_history(uuid, text, integer, integer)  to authenticated;
grant execute on function public.list_my_exams()                                     to authenticated;
grant execute on function public.start_exam_attempt(uuid)                            to authenticated;
grant execute on function public.get_exam_attempt(uuid)                              to authenticated;
grant execute on function public.save_exam_answer(uuid, uuid, public.option_label, boolean) to authenticated;
grant execute on function public.submit_exam_attempt(uuid, jsonb)                    to authenticated;
grant execute on function public.get_exam_result(uuid)                               to authenticated;
grant execute on function public.get_exam_review(uuid, text, integer, integer)       to authenticated;
grant execute on function public.finalize_my_expired_attempts()                      to authenticated;

-- Staff (each function verifies the caller's role)
grant execute on function public.admin_save_question(jsonb)                          to authenticated;
grant execute on function public.admin_set_question_status(uuid[], public.content_status) to authenticated;
grant execute on function public.admin_check_duplicates(text[])                      to authenticated;
grant execute on function public.admin_import_questions(jsonb, text, text, boolean, public.content_status) to authenticated;
grant execute on function public.admin_set_exam_questions(uuid, uuid[])              to authenticated;
grant execute on function public.admin_autofill_exam(uuid, uuid[], integer)          to authenticated;
grant execute on function public.admin_overview()                                    to authenticated;
grant execute on function public.admin_exam_stats(uuid)                              to authenticated;
grant execute on function public.finalize_all_expired_attempts()                     to authenticated;

-- Owner/Admin
grant execute on function public.admin_list_students(text, public.account_status, integer, integer) to authenticated;
grant execute on function public.admin_get_student(uuid)                             to authenticated;
grant execute on function public.admin_list_team()                                   to authenticated;
grant execute on function public.admin_find_user(text)                               to authenticated;
grant execute on function public.admin_set_user_role(uuid, public.app_role)          to authenticated;
grant execute on function public.admin_set_user_status(uuid, public.account_status)  to authenticated;
grant execute on function public.transfer_ownership(uuid)                            to authenticated;

-- Deliberately NOT granted to API roles:
--   provision_owner            (run from the SQL editor / service role only)
--   finalize_exam_attempt      (internal grading)
--   handle_new_user, *_guard, check_question_publishable, set_updated_at (triggers)
--   write_audit, assert_staff, assert_admin, require_active_user (internal)
