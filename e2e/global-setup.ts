import { writeFileSync } from 'node:fs';
import { createUser, runId, sql, stateFile } from './helpers';

/**
 * Creates this run's accounts. The owner is provisioned with exactly the SQL the
 * README tells the client to run in the Supabase SQL editor.
 */
export default async function globalSetup() {
  const owner = await createUser('owner', 'E2E Owner');
  const manager = await createUser('manager', 'E2E Content Manager');
  const student = await createUser('student', 'E2E Student');
  const other = await createUser('student2', 'E2E Other Student');
  sql(`select public.provision_owner('${owner.email}', p_replace_existing => true)`);
  writeFileSync(stateFile, JSON.stringify({ runId, owner, manager, student, other }, null, 2));
}
