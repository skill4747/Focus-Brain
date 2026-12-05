import { rest, sql, token } from './helpers';
sql(`update auth.users set encrypted_password = crypt('Testpass123', gen_salt('bf')) where email = 'scale1@focusbrain.test'`);
const owner = sql(`select u.email from public.user_roles r join auth.users u on u.id = r.user_id where r.role = 'owner'`);
const st = await token('scale1@focusbrain.test');
const ad = await token(owner);
async function time(label: string, t: string, method: string, path: string, body?: unknown) {
  const runs: number[] = [];
  let status = 0;
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    const r = await rest(t, method, path, body);
    runs.push(performance.now() - t0); status = r.status;
  }
  runs.sort((a, b) => a - b);
  console.log(`${label.padEnd(44)} ${status}  median ${runs[2].toFixed(0).padStart(4)} ms   max ${runs[4].toFixed(0).padStart(4)} ms`);
}
await time('student: practice list (all, page 1)', st, 'POST', 'rpc/list_practice_questions', { p_limit: 20, p_offset: 0, p_seed: 'abc' });
await time('student: practice list (page 500)', st, 'POST', 'rpc/list_practice_questions', { p_limit: 20, p_offset: 10000, p_seed: 'abc' });
await time('student: search "topic 1a2"', st, 'POST', 'rpc/list_practice_questions', { p_search: 'topic 1a2', p_limit: 20 });
await time('student: unattempted filter', st, 'POST', 'rpc/list_practice_questions', { p_filter: 'unattempted', p_limit: 20 });
await time('student: incorrect filter', st, 'POST', 'rpc/list_practice_questions', { p_filter: 'incorrect', p_limit: 20 });
await time('student: dashboard', st, 'POST', 'rpc/get_student_dashboard', {});
await time('student: analytics 90d', st, 'POST', 'rpc/get_student_analytics', { p_days: 90 });
await time('student: history', st, 'POST', 'rpc/get_practice_history', { p_limit: 20 });
await time('admin: overview', ad, 'POST', 'rpc/admin_overview', {});
await time('admin: students page 1', ad, 'POST', 'rpc/admin_list_students', { p_limit: 25, p_offset: 0 });
await time('admin: students search', ad, 'POST', 'rpc/admin_list_students', { p_search: 'Student 29', p_limit: 25 });
await time('admin: questions page (count exact)', ad, 'GET', 'questions?select=id,stem,status&order=updated_at.desc&limit=25');
await time('admin: questions search', ad, 'GET', 'questions?select=id&stem=ilike.*topic%201a2*&limit=25');
