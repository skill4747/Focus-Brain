import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { env } from '@/lib/env';
import type { AppRole, ProfileRow } from '@/types/database';

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  role: AppRole | null;
  /** True until the initial session (and profile, if signed in) has been resolved. */
  loading: boolean;
  isStaff: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/**
 * Role information is read from the `user_roles` table (protected by RLS),
 * never from user-editable auth metadata. UI checks are for navigation only —
 * every privileged operation is re-verified by the database.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(env.isSupabaseConfigured);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      setRole(null);
      return;
    }
    const [profileRes, roleRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('user_roles').select('role').eq('user_id', userId).maybeSingle(),
    ]);
    setProfile(profileRes.data ?? null);
    setRole(roleRes.data?.role ?? null);
  }, []);

  useEffect(() => {
    if (!env.isSupabaseConfigured) return;
    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      try {
        await loadProfile(data.session?.user.id);
      } finally {
        if (active) setLoading(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'SIGNED_OUT') {
        setProfile(null);
        setRole(null);
        queryClient.clear();
        return;
      }
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        // Defer to avoid running queries inside the auth callback.
        setTimeout(() => {
          setLoading(true);
          loadProfile(next?.user.id).finally(() => setLoading(false));
        }, 0);
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile, queryClient]);

  // Record activity (server throttles to once per 5 minutes).
  useEffect(() => {
    if (!session?.user.id) return;
    supabase.rpc('touch_last_seen').then(() => undefined);
  }, [session?.user.id]);

  const value = useMemo<AuthState>(() => {
    const active = profile?.status === 'active';
    return {
      session,
      user: session?.user ?? null,
      profile,
      role,
      loading,
      isStaff: active && (role === 'owner' || role === 'admin' || role === 'content_manager'),
      isAdmin: active && (role === 'owner' || role === 'admin'),
      isOwner: active && role === 'owner',
      refreshProfile: () => loadProfile(session?.user.id),
      signOut: async () => {
        await supabase.auth.signOut();
      },
    };
  }, [session, profile, role, loading, loadProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export const ROLE_LABELS: Record<AppRole, string> = {
  owner: 'Owner',
  admin: 'Administrator',
  content_manager: 'Content Manager',
  student: 'Student',
};
