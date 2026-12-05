import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { env } from './env';

/**
 * Single Supabase client for the browser. Uses the PUBLIC anon key only —
 * every permission is enforced by Row Level Security and database functions.
 */
function create(): SupabaseClient<Database> {
  // When the project is not configured yet we still create a client against a
  // dummy URL so the public website renders; data calls fail with a clear
  // message surfaced by `assertConfigured`.
  return createClient<Database>(
    env.isSupabaseConfigured ? env.supabaseUrl : 'http://localhost:54321',
    env.isSupabaseConfigured ? env.supabaseAnonKey : 'public-anon-key-not-configured',
    {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    },
  );
}

export const supabase = create();

export class ConfigurationError extends Error {
  constructor() {
    super('The platform backend is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the environment.');
    this.name = 'ConfigurationError';
  }
}

export function assertConfigured() {
  if (!env.isSupabaseConfigured) throw new ConfigurationError();
}
