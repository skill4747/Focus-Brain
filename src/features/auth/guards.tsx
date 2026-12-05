import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { PageLoader, ButtonLink, EmptyState } from '@/components/ui';
import { env } from '@/lib/env';
import { useAuth } from './AuthProvider';
import { NotConfigured } from './NotConfigured';

type Requirement = 'authenticated' | 'staff' | 'admin';

/**
 * Route guard for navigation and UX only. The database independently enforces
 * every permission via RLS and role-checked functions.
 */
export function RequireAuth({ children, requirement = 'authenticated' }: { children: ReactNode; requirement?: Requirement }) {
  const { session, profile, loading, isStaff, isAdmin, signOut } = useAuth();
  const location = useLocation();

  if (!env.isSupabaseConfigured) return <NotConfigured />;
  if (loading) return <PageLoader label="Checking your session…" />;
  if (!session) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  if (profile?.status === 'suspended') {
    return (
      <div className="container flex min-h-[70vh] items-center justify-center py-16">
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5" />}
          title="Your account is suspended"
          description="Access to the learning portal has been paused by an administrator. Please contact support if you believe this is a mistake."
          action={
            <>
              <ButtonLink to="/contact" variant="outline">Contact support</ButtonLink>
              <button className="text-sm font-medium text-brand-700 hover:underline" onClick={() => signOut()}>Sign out</button>
            </>
          }
        />
      </div>
    );
  }
  if (requirement === 'staff' && !isStaff) return <AccessDenied />;
  if (requirement === 'admin' && !isAdmin) return <AccessDenied />;
  return <>{children}</>;
}

function AccessDenied() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <EmptyState
        icon={<ShieldAlert className="h-5 w-5" />}
        title="You don’t have access to this area"
        description="This section is restricted to authorised staff. If you need access, ask the platform owner to assign you a role."
        action={<ButtonLink to="/app">Go to my dashboard</ButtonLink>}
      />
    </div>
  );
}

/** Redirect signed-in users away from login/register pages. */
export function RedirectIfAuthenticated({ children }: { children: ReactNode }) {
  const { session, loading, isStaff } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (session) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? (isStaff ? '/admin' : '/app')} replace />;
  }
  return <>{children}</>;
}
