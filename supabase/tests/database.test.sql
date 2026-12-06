-- =============================================================================
-- Database test suite: security (RLS, privileges, roles), exam engine, import.
-- Run with: npm run test:db
-- =============================================================================
\set ON_ERROR_STOP 1
set client_min_messages = notice;

create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if not coalesce(p_cond, false) then raise exception 'FAILED: %', p_msg; end if;
  raise notice 'ok - %', p_msg;
end $$;

create function tests.throws(p_sql text, p_like text, p_msg text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if p_like is not null and sqlerrm not ilike '%' || p_like || '%' then
      raise exception 'FAILED: % (expected error like "%", got "%")', p_msg, p_like, sqlerrm;
    end if;
    raise notice 'ok - %', p_msg;
    return;
  end;
  raise exception 'FAILED: % (statement succeeded: %)', p_msg, p_sql;
end $$;

create function tests.login(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), false);
$$;

create table tests.ctx (k text primary key, v text);
grant select, insert on tests.ctx to anon, authenticated;
grant execute on all functions in schema tests to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000d', 'developer@example.test', '{"full_name":"Dev Admin","role":"owner"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'client@example.test',    '{"full_name":"Client Owner"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'editor@example.test',    '{"full_name":"Content Editor"}'),
  ('00000000-0000-0000-0000-000000000051', 'student1@example.test',  '{"full_name":"Student One","phone":"+100"}'),
  ('00000000-0000-0000-0000-000000000052', 'student2@example.test',  '{"full_name":"Student Two"}');

select tests.ok((select count(*) from public.profiles) = 5, 'sign-up trigger creates profiles');
select tests.ok((select bool_and(role = 'student') from public.user_roles), 'every new account is a student, even with role in metadata');

select public.provision_owner('developer@example.test');
select tests.ok((select role from public.user_roles where user_id = '00000000-0000-0000-0000-00000000000d') = 'owner', 'provision_owner creates the initial owner');
select tests.throws($$select public.provision_owner('client@example.test')$$, 'owner already exists', 'second owner cannot be provisioned silently');

-- ---------------------------------------------------------------------------
-- Privilege escalation attempts by a student
-- ---------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-000000000051');
set role authenticated;
select tests.throws($$select public.provision_owner('student1@example.test')$$, 'permission denied', 'student cannot call provision_owner');
select tests.throws($$update public.user_roles set role = 'admin' where user_id = auth.uid()$$, 'permission denied', 'student cannot update user_roles');
select tests.throws($$insert into public.user_roles (user_id, role) values (auth.uid(), 'admin')$$, 'permission denied', 'student cannot insert user_roles');
select tests.throws($$select public.admin_set_user_role(auth.uid(), 'admin')$$, 'Administrator permission', 'student cannot use admin_set_user_role');
select tests.throws($$update public.profiles set status = 'active' where id = auth.uid()$$, 'permission denied', 'student cannot change account status');
update public.profiles set full_name = 'Student One Updated' where id = auth.uid();
select tests.ok((select full_name from public.profiles where id = auth.uid()) = 'Student One Updated', 'student can edit own profile name');
select tests.ok((select count(*) from public.profiles) = 1, 'student only sees own profile');
select tests.ok((select count(*) from public.user_roles) = 1, 'student only sees own role');
select tests.throws($$select public.admin_overview()$$, 'permission', 'student cannot read admin overview');
select tests.throws($$select public.finalize_exam_attempt(gen_random_uuid(), 'manual')$$, 'permission denied', 'internal grading function is not exposed');
reset role;

-- ---------------------------------------------------------------------------
-- Owner grants roles
-- ---------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000000d');
set role authenticated;
select public.admin_set_user_role('00000000-0000-0000-0000-0000000000a1', 'content_manager');
select public.admin_set_user_role('00000000-0000-0000-0000-0000000000c1', 'admin');
select tests.throws($$select public.admin_set_user_role('00000000-0000-0000-0000-0000000000c1', 'owner')$$, 'ownership transfer', 'owner role cannot be granted directly');
select tests.throws($$select public.admin_set_user_role(auth.uid(), 'student')$$, 'own role', 'cannot change own role');
select tests.ok(jsonb_array_length(public.admin_list_team()) = 3, 'team lists owner, admin and content manager');
reset role;

-- Admin (non-owner) cannot grant admin
select tests.login('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select tests.throws($$select public.admin_set_user_role('00000000-0000-0000-0000-000000000052', 'admin')$$, 'Only the owner', 'admin cannot grant admin');
select tests.throws($$select public.admin_set_user_status('00000000-0000-0000-0000-00000000000d', 'suspended')$$, 'owner account cannot be suspended', 'owner cannot be suspended');
reset role;

-- ---------------------------------------------------------------------------
-- Content manager authors content
-- ---------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
select tests.throws($$select public.admin_list_students()$$, 'Administrator permission', 'content manager cannot list students');
select tests.throws($$select public.admin_set_user_role('00000000-0000-0000-0000-000000000052', 'content_manager')$$, 'Administrator permission', 'content manager cannot manage roles');
select tests.ok((select count(*) from public.contact_messages) = 0, 'content manager cannot read contact messages');

insert into tests.ctx values ('q1', public.admin_save_question(jsonb_build_object(
  'subject_id', (select id from public.subjects where slug = 'physiology'),
  'topic_id', (select id from public.topics where slug = 'cardiovascular-physiology'),
  'stem', 'Which ion is primarily responsible for the plateau phase of the ventricular action potential?',
  'status', 'published', 'difficulty', 'medium',
  'options', jsonb_build_object('A', 'Sodium', 'B', 'Calcium', 'C', 'Potassium', 'D', 'Chloride'),
  'correct_option', 'B', 'explanation', 'L-type calcium channels sustain the plateau (phase 2).',
  'references', jsonb_build_array(jsonb_build_object('citation', 'Standard physiology textbook, cardiac chapter'))
)));
insert into tests.ctx values ('q2', public.admin_save_question(jsonb_build_object(
  'subject_id', (select id from public.subjects where slug = 'pharmacology'),
  'stem', 'Which drug is a competitive antagonist at muscarinic acetylcholine receptors?',
  'status', 'published',
  'options', jsonb_build_object('A', 'Atropine', 'B', 'Neostigmine', 'C', 'Pilocarpine', 'D', 'Bethanechol'),
  'correct_option', 'A', 'explanation', 'Atropine competitively blocks muscarinic receptors.'
)));
insert into tests.ctx values ('q3', public.admin_save_question(jsonb_build_object(
  'subject_id', (select id from public.subjects where slug = 'anatomy'),
  'stem', 'This is an unfinished draft question about the brachial plexus roots?',
  'status', 'draft',
  'options', jsonb_build_object('A', 'C4-C8', 'B', 'C5-T1', 'C', 'C6-T2', 'D', 'C3-C7'),
  'correct_option', 'B'
)));
select tests.throws($$select public.admin_save_question(jsonb_build_object(
  'subject_id', (select id from public.subjects where slug = 'anatomy'),
  'stem', '  which ion is primarily responsible for the plateau   phase of the ventricular action potential?',
  'options', jsonb_build_object('A','1','B','2','C','3','D','4'), 'correct_option', 'A'))$$,
  'identical question', 'duplicate questions are rejected (case/whitespace-insensitive)');
select tests.throws($$select public.admin_save_question(jsonb_build_object(
  'subject_id', (select id from public.subjects where slug = 'anatomy'),
  'topic_id', (select id from public.topics where slug = 'cardiovascular-physiology'),
  'stem', 'A question whose topic belongs to another subject entirely?',
  'options', jsonb_build_object('A','1','B','2','C','3','D','4'), 'correct_option', 'A'))$$,
  'does not belong', 'topic must belong to subject');
select tests.throws($$select public.admin_save_question(jsonb_build_object(
  'subject_id', (select id from public.subjects where slug = 'anatomy'),
  'stem', 'A question with two identical options in the list?',
  'options', jsonb_build_object('A','Same','B','same','C','3','D','4'), 'correct_option', 'A'))$$,
  'must be different', 'options must be distinct');
reset role;

-- ---------------------------------------------------------------------------
-- Student visibility
-- ---------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-000000000051');
set role authenticated;
select tests.ok((select count(*) from public.questions) = 2, 'student sees published questions only');
select tests.ok((select count(*) from public.question_options) = 8, 'student sees options of published questions only');
select tests.ok((select count(*) from public.question_keys) = 0, 'student cannot read answer keys');
select tests.ok((select count(*) from public.question_references) = 0, 'student cannot read references before answering');
select tests.ok((select count(*) from public.mock_exams) = 0, 'student sees no draft exams');
select tests.ok((public.list_practice_questions() ->> 'total')::int = 2, 'practice listing returns published questions');
select tests.ok((public.list_practice_questions(p_search => 'muscarinic') ->> 'total')::int = 1, 'practice search works');
select tests.ok(public.list_practice_questions()::text not like '%correct_option%', 'practice listing never includes the answer');
select tests.throws($$select public.get_question_solution((select v::uuid from tests.ctx where k = 'q1'))$$, 'Answer this question first', 'solution hidden before answering');

select tests.ok((public.submit_practice_answer((select v::uuid from tests.ctx where k = 'q1'), 'A') ->> 'is_correct')::boolean = false, 'wrong answer graded server-side');
select tests.ok((public.submit_practice_answer((select v::uuid from tests.ctx where k = 'q2'), 'A') ->> 'correct_option') = 'A', 'correct answer revealed after answering');
select tests.ok((public.get_question_solution((select v::uuid from tests.ctx where k = 'q1')) ->> 'correct_option') = 'B', 'solution available after answering');
select tests.throws($$select public.submit_practice_answer((select v::uuid from tests.ctx where k = 'q3'), 'B')$$, 'not available', 'cannot answer draft question');
select tests.throws($$insert into public.student_attempts (user_id, question_id, selected_option, is_correct) values (auth.uid(), (select v::uuid from tests.ctx where k = 'q1'), 'A', true)$$, 'permission denied', 'students cannot forge attempts');
select tests.throws($$update public.student_attempts set is_correct = true$$, 'permission denied', 'students cannot alter attempts');
select tests.ok((public.list_practice_questions(p_filter => 'incorrect') ->> 'total')::int = 1, 'incorrect-question review filter');

insert into public.bookmarks (user_id, question_id) values (auth.uid(), (select v::uuid from tests.ctx where k = 'q1'));
select tests.throws($$insert into public.bookmarks (user_id, question_id) values (auth.uid(), (select v::uuid from tests.ctx where k = 'q3'))$$, 'row-level security', 'cannot bookmark unpublished question');
select tests.throws($$insert into public.bookmarks (user_id, question_id) values ('00000000-0000-0000-0000-000000000052', (select v::uuid from tests.ctx where k = 'q2'))$$, 'row-level security', 'cannot bookmark on behalf of another user');
select tests.ok((public.list_practice_questions(p_filter => 'bookmarked') ->> 'total')::int = 1, 'bookmark filter');

select tests.ok(((public.get_student_dashboard() -> 'totals') ->> 'attempts')::int = 2, 'dashboard totals come from real attempts');
select tests.ok(((public.get_student_dashboard() -> 'totals') ->> 'accuracy')::numeric = 50.0, 'dashboard accuracy computed');
select tests.ok(public.get_student_analytics(30) ? 'daily', 'analytics returns series');
select tests.ok((public.get_practice_history() ->> 'total')::int = 2, 'practice history');
reset role;

select tests.login('00000000-0000-0000-0000-000000000052');
set role authenticated;
select tests.ok((select count(*) from public.student_attempts) = 0, 'students cannot see other students'' attempts');
select tests.ok((select count(*) from public.bookmarks) = 0, 'students cannot see other students'' bookmarks');
reset role;

-- anon
select tests.login(null);
set role anon;
select tests.ok((select count(*) from public.subjects) = 12, 'visitors can browse the published subject catalogue');
select tests.throws($$select count(*) from public.questions$$, 'permission denied', 'visitors cannot read questions');
select tests.throws($$select count(*) from public.contact_messages$$, 'permission denied', 'visitors cannot read contact messages');
select tests.throws($$select public.list_practice_questions()$$, 'permission denied', 'visitors cannot call student functions');
select tests.ok(public.submit_contact_message('Visitor Name', 'visitor@example.test', 'Admissions', 'I would like to know more about mock exams.', null, null, 6000), 'contact form accepts valid message');
select tests.ok(public.submit_contact_message('Bot', 'bot@example.test', 'Spam', 'Buy cheap things now please.', null, 'http://spam', 6000), 'honeypot accepted silently');
select tests.ok(public.submit_contact_message('Fast Bot', 'fast@example.test', 'Spam', 'Submitted way too quickly.', null, null, 100), 'too-fast submission accepted silently');
select public.submit_contact_message('Visitor Name', 'visitor@example.test', 'Follow-up', 'Second message from the same visitor.', null, null, 6000);
select public.submit_contact_message('Visitor Name', 'visitor@example.test', 'Follow-up', 'Third message from the same visitor.', null, null, 6000);
select tests.throws($$select public.submit_contact_message('Visitor Name', 'visitor@example.test', 'Again', 'Fourth message within the hour.', null, null, 6000)$$, 'several messages', 'contact rate limit per address');
select tests.throws($$select public.submit_contact_message('V', 'not-an-email', 'S', 'short', null, null, 6000)$$, null, 'contact validation');
reset role;
select tests.ok((select count(*) from public.contact_messages) = 3, 'only genuine messages are stored');

-- ---------------------------------------------------------------------------
-- Mock exams
-- ---------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
insert into public.mock_exams (title, question_count, duration_minutes, pass_percent)
values ('Integrated Mock Exam 1', 2, 30, 50);
insert into tests.ctx select 'exam', id from public.mock_exams where title = 'Integrated Mock Exam 1';
select tests.throws($$update public.mock_exams set status = 'published' where id = (select v::uuid from tests.ctx where k = 'exam')$$, 'Add questions', 'cannot publish an empty exam');
select public.admin_set_exam_questions((select v::uuid from tests.ctx where k = 'exam'),
  array[(select v::uuid from tests.ctx where k = 'q1'), (select v::uuid from tests.ctx where k = 'q3')]);
select tests.throws($$update public.mock_exams set status = 'published' where id = (select v::uuid from tests.ctx where k = 'exam')$$, 'not published', 'cannot publish an exam containing drafts');
select public.admin_set_exam_questions((select v::uuid from tests.ctx where k = 'exam'), array[]::uuid[]);
select tests.ok(public.admin_autofill_exam((select v::uuid from tests.ctx where k = 'exam'), null, 2) = 2, 'autofill picks published questions');
update public.mock_exams set status = 'published' where id = (select v::uuid from tests.ctx where k = 'exam');
select tests.ok((select status from public.mock_exams where id = (select v::uuid from tests.ctx where k = 'exam')) = 'published', 'complete exam can be published');
select tests.throws($$select public.admin_set_exam_questions((select v::uuid from tests.ctx where k = 'exam'), array[]::uuid[])$$, 'draft', 'questions locked while exam is published');
select tests.throws($$update public.mock_exams set duration_minutes = 600 where id = (select v::uuid from tests.ctx where k = 'exam')$$, 'back to draft', 'settings locked while exam is published');
select tests.throws($$update public.mock_exams set pass_percent = 0 where id = (select v::uuid from tests.ctx where k = 'exam')$$, 'back to draft', 'pass mark locked while exam is published');
select tests.throws($$select public.admin_set_question_status(array[(select v::uuid from tests.ctx where k = 'q1')], 'draft')$$, 'published exam', 'cannot unpublish a question used by a live exam');
reset role;

select tests.login('00000000-0000-0000-0000-000000000051');
set role authenticated;
insert into tests.ctx values ('attempt', public.start_exam_attempt((select v::uuid from tests.ctx where k = 'exam')));
select tests.ok(public.start_exam_attempt((select v::uuid from tests.ctx where k = 'exam')) = (select v::uuid from tests.ctx where k = 'attempt'), 'starting again resumes the same attempt');
select tests.ok(jsonb_array_length(public.get_exam_attempt((select v::uuid from tests.ctx where k = 'attempt')) -> 'questions') = 2, 'attempt loads its questions');
select tests.ok(public.get_exam_attempt((select v::uuid from tests.ctx where k = 'attempt'))::text not like '%correct_option%', 'exam payload contains no answers');
select tests.throws($$select public.submit_practice_answer((select v::uuid from tests.ctx where k = 'q2'), 'A')$$, 'currently taking', 'practice locked for questions in an active exam');
select public.save_exam_answer((select v::uuid from tests.ctx where k = 'attempt'), (select v::uuid from tests.ctx where k = 'q1'), 'B', true);
select tests.ok((select count(*) from public.exam_answers) = 0, 'students cannot read raw exam answers');
select tests.throws($$select public.get_exam_result((select v::uuid from tests.ctx where k = 'attempt'))$$, 'not been submitted', 'no result before submission');
-- Final batch carries q2 answer that was not yet saved.
select tests.ok(((public.submit_exam_attempt((select v::uuid from tests.ctx where k = 'attempt'),
  jsonb_build_array(jsonb_build_object('question_id', (select v from tests.ctx where k = 'q2'), 'selected_option', 'C', 'is_flagged', false)))
  -> 'attempt') ->> 'correct_count')::int = 1, 'submission graded in the database');
select tests.ok(((public.submit_exam_attempt((select v::uuid from tests.ctx where k = 'attempt')) -> 'attempt') ->> 'score_percent')::numeric = 50, 'repeat submission is idempotent');
select tests.throws($$select public.save_exam_answer((select v::uuid from tests.ctx where k = 'attempt'), (select v::uuid from tests.ctx where k = 'q2'), 'A', false)$$, 'already been submitted', 'answers locked after submission');
select tests.ok((select count(*) from public.exam_attempts where status = 'submitted') = 1, 'exactly one submitted attempt');
select tests.ok((public.get_exam_review((select v::uuid from tests.ctx where k = 'attempt')) ->> 'total')::int = 2, 'answer review available when enabled');
select tests.ok(jsonb_array_length(public.get_exam_result((select v::uuid from tests.ctx where k = 'attempt')) -> 'subjects') = 2, 'subject-wise analysis');
insert into tests.ctx values ('result', public.get_exam_result((select v::uuid from tests.ctx where k = 'attempt'))::text);
select tests.ok(jsonb_array_length(public.list_my_exams()) = 1, 'exam list for student');
reset role;
-- Topic-wise analysis covers exactly the exam questions that have a topic, with consistent counts.
select tests.ok(
  (select coalesce(sum((t ->> 'total')::int), 0) from jsonb_array_elements((select v::jsonb from tests.ctx where k = 'result') -> 'topics') t)
  = (select count(*) from public.mock_exam_questions meq join public.questions q on q.id = meq.question_id
     where meq.exam_id = (select v::uuid from tests.ctx where k = 'exam') and q.topic_id is not null)
  and not exists (select 1 from jsonb_array_elements((select v::jsonb from tests.ctx where k = 'result') -> 'topics') t
     where (t ->> 'correct')::int + (t ->> 'incorrect')::int + (t ->> 'unanswered')::int <> (t ->> 'total')::int),
  'topic-wise analysis');
select tests.ok(jsonb_array_length((select v::jsonb from tests.ctx where k = 'result') -> 'topics') >= 1, 'topic-wise analysis is not empty');

-- Review disabled
update public.mock_exams set allow_review = false where id = (select v::uuid from tests.ctx where k = 'exam');
select tests.login('00000000-0000-0000-0000-000000000051');
set role authenticated;
select tests.throws($$select public.get_exam_review((select v::uuid from tests.ctx where k = 'attempt'))$$, 'not enabled', 'review honours exam settings');
reset role;

-- Other student cannot read the result; timeout auto-submission
select tests.login('00000000-0000-0000-0000-000000000052');
set role authenticated;
select tests.throws($$select public.get_exam_result((select v::uuid from tests.ctx where k = 'attempt'))$$, 'not found', 'students cannot read others'' results');
insert into tests.ctx values ('attempt2', public.start_exam_attempt((select v::uuid from tests.ctx where k = 'exam')));
reset role;
update public.exam_attempts set started_at = now() - interval '2 hours', expires_at = now() - interval '1 hour'
where id = (select v::uuid from tests.ctx where k = 'attempt2');
select tests.login('00000000-0000-0000-0000-000000000052');
set role authenticated;
select tests.ok((public.save_exam_answer((select v::uuid from tests.ctx where k = 'attempt2'), (select v::uuid from tests.ctx where k = 'q2'), 'A', false) ->> 'reason') = 'time_up', 'late answers rejected');
reset role;
select tests.ok((select status = 'submitted' and submission_type = 'timeout' from public.exam_attempts where id = (select v::uuid from tests.ctx where k = 'attempt2')), 'expired attempt auto-submitted as timeout');

-- Max attempts
update public.mock_exams set status = 'draft' where id = (select v::uuid from tests.ctx where k = 'exam');
update public.mock_exams set max_attempts = 1, status = 'published' where id = (select v::uuid from tests.ctx where k = 'exam');
select tests.login('00000000-0000-0000-0000-000000000051');
set role authenticated;
select tests.throws($$select public.start_exam_attempt((select v::uuid from tests.ctx where k = 'exam'))$$, 'permitted attempt', 'max attempts enforced');
reset role;

-- ---------------------------------------------------------------------------
-- Referential protection
-- ---------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000000d');
set role authenticated;
select tests.throws($$delete from public.subjects where slug = 'physiology'$$, 'foreign key', 'subject with questions cannot be deleted');
select tests.throws($$delete from public.topics where slug = 'cardiovascular-physiology'$$, 'foreign key', 'topic with questions cannot be deleted');
select tests.throws($$delete from public.questions where id = (select v::uuid from tests.ctx where k = 'q2')$$, 'foreign key', 'question with student history cannot be deleted');
select tests.throws($$delete from public.mock_exams where id = (select v::uuid from tests.ctx where k = 'exam')$$, 'foreign key', 'exam with attempts cannot be deleted');
delete from public.questions where id = (select v::uuid from tests.ctx where k = 'q3');
select tests.ok(not exists (select 1 from public.question_options where question_id = (select v::uuid from tests.ctx where k = 'q3')), 'unused draft deletes cleanly with its options');
select tests.ok((public.admin_overview() -> 'questions' ->> 'published')::int = 2, 'admin overview counts');
select tests.ok((public.admin_exam_stats((select v::uuid from tests.ctx where k = 'exam')) -> 'summary' ->> 'submitted')::int = 2, 'exam statistics');
select tests.ok((public.admin_list_students() ->> 'total')::int = 2, 'student list');
select tests.ok((public.admin_get_student('00000000-0000-0000-0000-000000000051') -> 'totals' ->> 'attempts')::int = 2, 'student detail');
reset role;

-- ---------------------------------------------------------------------------
-- Bulk import
-- ---------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
insert into tests.ctx values ('rows', jsonb_build_array(
  jsonb_build_object('row', 2, 'subject', 'Microbiology', 'topic', 'Bacteriology',
    'stem', 'Which organism is the most common cause of community-acquired pneumonia in adults?',
    'option_a', 'Streptococcus pneumoniae', 'option_b', 'Klebsiella pneumoniae', 'option_c', 'Legionella pneumophila', 'option_d', 'Mycoplasma pneumoniae',
    'correct', 'a', 'explanation', 'S. pneumoniae remains the leading cause.', 'references', 'Microbiology textbook | https://example.org/ref', 'difficulty', 'easy'),
  jsonb_build_object('row', 3, 'subject', 'Microbiology', 'topic', 'Bacteriology',
    'stem', 'Which organism is the most common cause of community-acquired pneumonia in adults?',
    'option_a', 'A1', 'option_b', 'B1', 'option_c', 'C1', 'option_d', 'D1', 'correct', 'A'),
  jsonb_build_object('row', 4, 'subject', 'Not A Subject', 'stem', 'Short?',
    'option_a', 'x', 'option_b', '', 'option_c', 'y', 'option_d', 'z', 'correct', 'E'),
  jsonb_build_object('row', 5, 'subject', 'biochemistry', 'topic', 'Brand New Topic',
    'stem', 'Which vitamin deficiency causes scurvy in humans?',
    'option_a', 'Vitamin A', 'option_b', 'Vitamin C', 'option_c', 'Vitamin D', 'option_d', 'Vitamin K', 'correct', 'B', 'status', 'published')
)::text);
select tests.ok((public.admin_check_duplicates(array['WHICH ion is primarily responsible for the plateau phase of the ventricular action potential?']) -> 0 ->> 'index')::int = 0, 'duplicate check for preview');

insert into tests.ctx select 'r1', public.admin_import_questions((select v::jsonb from tests.ctx where k = 'rows'), 'bank.xlsx', 'all_or_nothing', false)::text;
select tests.ok(((select v::jsonb from tests.ctx where k = 'r1') ->> 'rolled_back')::boolean, 'all-or-nothing import rolls back on errors');
select tests.ok(((select v::jsonb from tests.ctx where k = 'r1') ->> 'inserted')::int = 0, 'rolled-back import inserts nothing');
select tests.ok(((select v::jsonb from tests.ctx where k = 'r1') ->> 'failed')::int = 3, 'every invalid row is reported (dup in file, bad row, missing topic)');
select tests.ok(jsonb_array_length((select v::jsonb from tests.ctx where k = 'r1') -> 'errors') >= 6, 'field-level errors reported');
select tests.ok((select count(*) from public.questions) = 2, 'question bank unchanged after rollback');

insert into tests.ctx select 'r2', public.admin_import_questions((select v::jsonb from tests.ctx where k = 'rows'), 'bank.xlsx', 'valid_only', true)::text;
select tests.ok(((select v::jsonb from tests.ctx where k = 'r2') ->> 'inserted')::int = 2, 'valid-only import inserts valid rows');
select tests.ok(((select v::jsonb from tests.ctx where k = 'r2') ->> 'failed')::int = 2, 'valid-only import reports invalid rows');
select tests.ok(exists (select 1 from public.topics where name = 'Brand New Topic'), 'missing topic created on request');
select tests.ok((select count(*) from public.question_references r join public.questions q on q.id = r.question_id where q.stem like 'Which organism%') = 2, 'references parsed');
select tests.ok((select count(*) from public.question_imports) = 2, 'import history recorded');
select tests.ok((select status from public.questions where stem like 'Which vitamin%') = 'published', 'row-level status respected');
reset role;

-- ---------------------------------------------------------------------------
-- Five answer options (A–E)
-- ---------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
insert into tests.ctx values ('q5', public.admin_save_question(jsonb_build_object(
  'subject_id', (select id from public.subjects where slug = 'pharmacology'),
  'stem', 'Five-option test item: which of these is the fifth listed choice?',
  'status', 'published',
  'options', jsonb_build_object('A', 'First', 'B', 'Second', 'C', 'Third', 'D', 'Fourth', 'E', 'Fifth'),
  'correct_option', 'E', 'explanation', 'E is the fifth choice.'
)));
select tests.ok((select count(*) from public.question_options where question_id = (select v::uuid from tests.ctx where k = 'q5')) = 5, 'question saved with five options');
select tests.throws($$select public.admin_save_question(jsonb_build_object(
  'subject_id', (select id from public.subjects where slug = 'anatomy'),
  'stem', 'Correct answer E without an option E should be rejected?',
  'options', jsonb_build_object('A','1','B','2','C','3','D','4'), 'correct_option', 'E'))$$,
  'one of the options', 'correct answer must be one of the given options');
-- Remove option E again: the key moves to D and E disappears.
select public.admin_save_question(jsonb_build_object(
  'id', (select v from tests.ctx where k = 'q5'),
  'subject_id', (select id from public.subjects where slug = 'pharmacology'),
  'stem', 'Five-option test item: which of these is the fifth listed choice?',
  'status', 'published',
  'options', jsonb_build_object('A', 'First', 'B', 'Second', 'C', 'Third', 'D', 'Fourth', 'E', ''),
  'correct_option', 'D'));
select tests.ok((select count(*) from public.question_options where question_id = (select v::uuid from tests.ctx where k = 'q5')) = 4, 'option E removed on edit');
select tests.ok((select correct_option from public.question_keys where question_id = (select v::uuid from tests.ctx where k = 'q5')) = 'D', 'answer key updated with the options');
select tests.ok((public.admin_import_questions(jsonb_build_array(
  jsonb_build_object('row', 2, 'subject', 'Pharmacology', 'stem', 'Imported five-option question about receptor classes?',
    'option_a', 'One', 'option_b', 'Two', 'option_c', 'Three', 'option_d', 'Four', 'option_e', 'Five', 'correct', 'E')),
  'five.csv') ->> 'inserted')::int = 1, 'import accepts an optional fifth option');
select tests.ok((public.admin_import_questions(jsonb_build_array(
  jsonb_build_object('row', 2, 'subject', 'Pharmacology', 'stem', 'Imported four-option question answered with E?',
    'option_a', 'One', 'option_b', 'Two', 'option_c', 'Three', 'option_d', 'Four', 'correct', 'E')),
  'bad.csv') ->> 'failed')::int = 1, 'import rejects answer E without option E');
reset role;

-- ---------------------------------------------------------------------------
-- Question images: catalogue, attachments, storage policies
-- ---------------------------------------------------------------------------
select tests.ok((select not public from storage.buckets where id = 'question-media'), 'question-media bucket is private');
select tests.ok((select allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'] and file_size_limit = 5242880
                 from storage.buckets where id = 'question-media'), 'bucket limits type and size');

-- Students cannot upload.
select tests.login('00000000-0000-0000-0000-000000000051');
set role authenticated;
select tests.throws($$insert into storage.objects (bucket_id, name, metadata) values ('question-media', 'evil.png', '{"mimetype":"image/png","size":10}')$$,
  'row-level security', 'students cannot upload images');
select tests.throws($$select public.admin_save_media_asset('{"storage_path":"x.png","title":"x","alt_text":"xxxxx","credit":"x","licence":"x"}')$$,
  'permission', 'students cannot create media records');
select tests.throws($$insert into public.media_assets (storage_path, mime_type, byte_size, title, alt_text, credit, licence) values ('a.png','image/png',1,'tt','ttttt','cc','ll')$$,
  'permission denied', 'students cannot write the media table');
reset role;

-- Staff upload three files and catalogue them.
select tests.login('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
insert into storage.objects (bucket_id, name, metadata) values
  ('question-media', 'ecg-stem.png',  '{"mimetype":"image/png","size":2048}'),
  ('question-media', 'ecg-expl.webp', '{"mimetype":"image/webp","size":1024}'),
  ('question-media', 'draft-only.jpg', '{"mimetype":"image/jpeg","size":512}'),
  ('question-media', 'notes.svg',      '{"mimetype":"image/svg+xml","size":100}');
select tests.throws($$select public.admin_save_media_asset('{"storage_path":"ecg-stem.png","title":"ECG","alt_text":"","credit":"Focus Brain","licence":"Owned"}')$$,
  'Alternative text', 'alt text is required');
select tests.throws($$select public.admin_save_media_asset('{"storage_path":"ecg-stem.png","title":"ECG","alt_text":"Twelve-lead ECG","credit":"Focus Brain","licence":""}')$$,
  'Licence', 'licence is required');
select tests.throws($$select public.admin_save_media_asset('{"storage_path":"notes.svg","title":"Notes","alt_text":"Some notes here","credit":"Focus Brain","licence":"Owned"}')$$,
  'PNG, JPEG or WebP', 'non-raster files are refused');
select tests.throws($$select public.admin_save_media_asset('{"storage_path":"missing.png","title":"Missing","alt_text":"Missing image","credit":"Focus Brain","licence":"Owned"}')$$,
  'not found in storage', 'catalogue entry requires an uploaded file');
insert into tests.ctx values ('m_stem', public.admin_save_media_asset(jsonb_build_object(
  'storage_path', 'ecg-stem.png', 'title', 'Test ECG', 'alt_text', 'Twelve-lead ECG used as a test fixture',
  'credit', 'Focus Brain', 'licence', 'Owned by Focus Brain', 'width', 800, 'height', 400,
  'subject_id', (select id from public.subjects where slug = 'physiology'))));
insert into tests.ctx values ('m_expl', public.admin_save_media_asset(jsonb_build_object(
  'storage_path', 'ecg-expl.webp', 'title', 'Test diagram', 'alt_text', 'Diagram used as a test fixture',
  'credit', 'Focus Brain', 'licence', 'Owned by Focus Brain')));
insert into tests.ctx values ('m_draft', public.admin_save_media_asset(jsonb_build_object(
  'storage_path', 'draft-only.jpg', 'title', 'Draft image', 'alt_text', 'Image on a draft question',
  'credit', 'Focus Brain', 'licence', 'Owned by Focus Brain')));
select tests.ok((select mime_type = 'image/webp' and byte_size = 1024 from public.media_assets where id = (select v::uuid from tests.ctx where k = 'm_expl')),
  'type and size come from storage, not the client');

-- q4: published, not yet answered by student 1; images on stem and explanation.
insert into tests.ctx values ('q4', public.admin_save_question(jsonb_build_object(
  'subject_id', (select id from public.subjects where slug = 'physiology'),
  'stem', 'Image test question: what does the attached tracing show on careful review?',
  'status', 'published',
  'options', jsonb_build_object('A', 'One', 'B', 'Two', 'C', 'Three', 'D', 'Four'),
  'correct_option', 'A', 'explanation', 'See the diagram.',
  'media', jsonb_build_array(
    jsonb_build_object('asset_id', (select v from tests.ctx where k = 'm_stem'), 'placement', 'stem'),
    jsonb_build_object('asset_id', (select v from tests.ctx where k = 'm_expl'), 'placement', 'explanation'))
)));
insert into tests.ctx values ('q6', public.admin_save_question(jsonb_build_object(
  'subject_id', (select id from public.subjects where slug = 'physiology'),
  'stem', 'Draft image question that students must not be able to see yet?',
  'status', 'draft',
  'options', jsonb_build_object('A', 'One', 'B', 'Two', 'C', 'Three', 'D', 'Four'), 'correct_option', 'A')));
select public.admin_set_question_media((select v::uuid from tests.ctx where k = 'q6'),
  jsonb_build_array(jsonb_build_object('asset_id', (select v from tests.ctx where k = 'm_draft'), 'placement', 'stem')));
select tests.ok((select count(*) from public.question_media where question_id = (select v::uuid from tests.ctx where k = 'q4')) = 2, 'images attached with the question save');
select tests.throws($$select public.admin_delete_media_asset((select v::uuid from tests.ctx where k = 'm_stem'))$$,
  'used by 1 question', 'an image in use cannot be deleted');
select tests.ok((select count(*) from storage.objects where bucket_id = 'question-media') = 4, 'staff can list every file');
reset role;

-- Student 1: stem image visible, explanation image hidden until answered; draft image hidden.
select tests.login('00000000-0000-0000-0000-000000000051');
set role authenticated;
select tests.ok(jsonb_array_length(public.get_question_media(array[(select v::uuid from tests.ctx where k = 'q4')]) -> (select v from tests.ctx where k = 'q4')) = 1,
  'only the stem image is returned before answering');
select tests.ok((select array_agg(name order by name) from storage.objects where bucket_id = 'question-media') = array['ecg-stem.png'],
  'storage: student reads only the stem image of a published question');
select tests.ok(public.get_question_media(array[(select v::uuid from tests.ctx where k = 'q6')]) = '{}'::jsonb, 'images of draft questions are hidden');
select tests.ok((select count(*) from public.media_assets) = 0, 'students cannot read the media catalogue');
select public.submit_practice_answer((select v::uuid from tests.ctx where k = 'q4'), 'B');
select tests.ok(jsonb_array_length(public.get_question_media(array[(select v::uuid from tests.ctx where k = 'q4')]) -> (select v from tests.ctx where k = 'q4')) = 2,
  'explanation image is returned after answering');
select tests.ok((select count(*) from storage.objects where bucket_id = 'question-media') = 2, 'storage: explanation image readable after answering');
-- RLS filters a student's delete silently; check the file survives.
delete from storage.objects where name = 'ecg-stem.png';
reset role;
select tests.ok(exists (select 1 from storage.objects where name = 'ecg-stem.png'), 'students cannot delete images');

-- Student 2 (other student, never answered q4): explanation image stays hidden.
select tests.login('00000000-0000-0000-0000-000000000052');
set role authenticated;
select tests.ok((select array_agg(name) from storage.objects where bucket_id = 'question-media') = array['ecg-stem.png'],
  'explanation image hidden from a student who has not answered');
reset role;

-- Exam integrity: explanation images hidden during an open exam, shown after
-- submission when the exam's review shows explanations.
select tests.login('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
insert into public.mock_exams (title, question_count, duration_minutes, pass_percent)
values ('Image Exam', 2, 30, 50);
insert into tests.ctx select 'img_exam', id from public.mock_exams where title = 'Image Exam';
select public.admin_set_exam_questions((select v::uuid from tests.ctx where k = 'img_exam'),
  array[(select v::uuid from tests.ctx where k = 'q4'), (select v::uuid from tests.ctx where k = 'q5')]);
update public.mock_exams set status = 'published' where id = (select v::uuid from tests.ctx where k = 'img_exam');
reset role;
select tests.login('00000000-0000-0000-0000-000000000051');
set role authenticated;
insert into tests.ctx values ('img_attempt', public.start_exam_attempt((select v::uuid from tests.ctx where k = 'img_exam')));
select tests.ok(jsonb_array_length(public.get_question_media(array[(select v::uuid from tests.ctx where k = 'q4')]) -> (select v from tests.ctx where k = 'q4')) = 1,
  'exam: only the stem image while the exam is open (even if practised before)');
select tests.ok((select array_agg(name) from storage.objects where bucket_id = 'question-media') = array['ecg-stem.png'],
  'storage: explanation image blocked during the open exam');
select public.submit_exam_attempt((select v::uuid from tests.ctx where k = 'img_attempt'));
select tests.ok(jsonb_array_length(public.get_question_media(array[(select v::uuid from tests.ctx where k = 'q4')]) -> (select v from tests.ctx where k = 'q4')) = 2,
  'exam: explanation image available after submission');
reset role;

-- Anonymous visitors see nothing.
select tests.login(null);
set role anon;
select tests.throws($$select count(*) from public.media_assets$$, 'permission denied', 'anonymous visitors cannot read the catalogue');
select tests.ok((select count(*) from storage.objects where bucket_id = 'question-media') = 0, 'anonymous visitors cannot read images');
reset role;

-- Staff detach and delete an unused image.
select tests.login('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
select public.admin_set_question_media((select v::uuid from tests.ctx where k = 'q6'), '[]'::jsonb);
select tests.ok(public.admin_delete_media_asset((select v::uuid from tests.ctx where k = 'm_draft')) = 'draft-only.jpg', 'unused image deleted and its path returned');
reset role;
select tests.ok((select count(*) from public.audit_log where action in ('media.created', 'media.deleted')) = 4, 'image changes are audited');

-- ---------------------------------------------------------------------------
-- Bulk edit of subject / topic / difficulty
-- ---------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-000000000051');
set role authenticated;
select tests.throws($$select public.admin_bulk_update_questions(array[(select v::uuid from tests.ctx where k = 'q6')], '{"difficulty":"hard"}')$$, 'permission', 'students cannot bulk-edit questions');
reset role;
select tests.login('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
select tests.ok(public.admin_bulk_update_questions(array[(select v::uuid from tests.ctx where k = 'q6')], '{"difficulty":"hard"}') = 1, 'staff set difficulty in bulk');
select tests.throws(format($$select public.admin_bulk_update_questions(array['%s'::uuid], jsonb_build_object('subject_id', (select id from public.subjects where slug = 'physiology'), 'topic_id', '%s'))$$,
  (select v from tests.ctx where k = 'q6'), (select t.id from public.topics t join public.subjects s on s.id = t.subject_id where s.slug = 'anatomy' limit 1)),
  'does not belong', 'topic must belong to the chosen subject');
select public.admin_bulk_update_questions(array[(select v::uuid from tests.ctx where k = 'q6')], jsonb_build_object('subject_id', (select id from public.subjects where slug = 'pathology')));
reset role;
select tests.ok((select s.slug = 'pathology' and q.topic_id is null and q.difficulty = 'hard' from public.questions q join public.subjects s on s.id = q.subject_id where q.id = (select v::uuid from tests.ctx where k = 'q6')),
  'question moved to another subject; old topic cleared, difficulty kept');
select tests.ok((select count(*) from public.audit_log where action = 'questions.bulk_updated') = 2, 'bulk edits are audited');

-- ---------------------------------------------------------------------------
-- Suspension, ownership transfer and developer revocation
-- ---------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000000d');
set role authenticated;
select public.admin_set_user_status('00000000-0000-0000-0000-000000000052', 'suspended');
reset role;
select tests.login('00000000-0000-0000-0000-000000000052');
set role authenticated;
select tests.ok((select count(*) from public.questions) = 0, 'suspended student cannot read questions');
select tests.throws($$select public.list_my_exams()$$, 'suspended', 'suspended student cannot use exams');
reset role;

select tests.login('00000000-0000-0000-0000-00000000000d');
set role authenticated;
select tests.throws($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a1')$$, 'active administrator', 'ownership only to an administrator');
select public.transfer_ownership('00000000-0000-0000-0000-0000000000c1');
reset role;
select tests.ok((select role from public.user_roles where user_id = '00000000-0000-0000-0000-0000000000c1') = 'owner', 'client is now the owner');
select tests.ok((select role from public.user_roles where user_id = '00000000-0000-0000-0000-00000000000d') = 'admin', 'developer demoted to admin');
select tests.ok((select count(*) from public.user_roles where role = 'owner') = 1, 'exactly one owner');

select tests.login('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select public.admin_set_user_role('00000000-0000-0000-0000-00000000000d', 'student');
select public.admin_set_user_status('00000000-0000-0000-0000-00000000000d', 'suspended');
reset role;
select tests.login('00000000-0000-0000-0000-00000000000d');
set role authenticated;
select tests.ok(not public.is_staff(), 'developer access revoked');
select tests.throws($$select public.admin_overview()$$, 'permission', 'revoked developer cannot use admin functions');
reset role;
select tests.ok((select count(*) from public.audit_log where action in ('role.changed', 'ownership.transferred', 'user.status_changed')) >= 5, 'security actions are audited');
