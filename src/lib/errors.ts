import { ConfigurationError } from './supabase';

interface PgLikeError {
  message?: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}

/** Convert any thrown value (Supabase/PostgREST/auth/network) into a readable message. */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!error) return fallback;
  if (error instanceof ConfigurationError) return error.message;
  if (typeof error === 'string') return error;

  const e = error as PgLikeError & { name?: string; status?: number };
  const message = e.message ?? '';

  if (e.name === 'TypeError' && /fetch/i.test(message)) {
    return 'Unable to reach the server. Please check your internet connection and try again.';
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return 'Unable to reach the server. Please check your internet connection and try again.';
  }
  switch (e.code) {
    case '23503':
      if (/^This image is used by/.test(message)) return message;
      return 'This item is in use elsewhere and cannot be deleted. Archive or unpublish it instead.';
    case '23505':
      return /identical question/i.test(message) ? message : 'An item with the same name or content already exists.';
    case '42501':
      return message && !/permission denied for/i.test(message) ? message : 'You do not have permission to perform this action.';
    case 'PGRST301':
    case 'PGRST303':
      return 'Your session has expired. Please sign in again.';
  }
  if (/JWT expired/i.test(message)) return 'Your session has expired. Please sign in again.';
  if (/Invalid login credentials/i.test(message)) return 'The e-mail address or password is incorrect.';
  if (/Email not confirmed/i.test(message)) return 'Please confirm your e-mail address using the link we sent you, then sign in.';
  if (/User already registered/i.test(message)) return 'An account with this e-mail address already exists. Please sign in instead.';
  if (/rate limit/i.test(message)) return 'Too many attempts. Please wait a moment and try again.';
  return message || fallback;
}

/** Throw if a Supabase response carries an error. */
export function unwrap<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data;
}
