import { Settings2 } from 'lucide-react';
import { EmptyState, ButtonLink } from '@/components/ui';

export function NotConfigured() {
  return (
    <div className="container flex min-h-[60vh] items-center justify-center py-16">
      <EmptyState
        icon={<Settings2 className="h-5 w-5" />}
        title="Backend connection not configured"
        description="This deployment has not been connected to its Supabase project yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README → Setup) and redeploy."
        action={<ButtonLink to="/" variant="outline">Back to home</ButtonLink>}
      />
    </div>
  );
}
