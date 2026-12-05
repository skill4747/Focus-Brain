import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X, ArrowLeftRight, type LucideIcon } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { Avatar, Badge } from '@/components/ui';
import { ROLE_LABELS, useAuth } from '@/features/auth/AuthProvider';
import { cn } from '@/lib/utils';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  adminOnly?: boolean;
}
export interface NavSection {
  title?: string;
  items: NavItem[];
}

interface AppShellProps {
  sections: NavSection[];
  homePath: string;
  area: 'student' | 'admin';
}

function SidebarContent({ sections, homePath, area, onNavigate }: AppShellProps & { onNavigate?: () => void }) {
  const { profile, role, isStaff, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[72px] items-center px-5">
        <Logo to={homePath} />
      </div>
      {area === 'admin' && (
        <div className="px-5 pb-2">
          <Badge tone="teal">Administration</Badge>
        </div>
      )}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4 scrollbar-thin" aria-label={area === 'admin' ? 'Administration' : 'Student portal'}>
        {sections.map((section, i) => {
          const items = section.items.filter((item) => !item.adminOnly || isAdmin);
          if (!items.length) return null;
          return (
            <div key={i}>
              {section.title && <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">{section.title}</p>}
              <ul className="space-y-0.5">
                {items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          'group flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] font-medium transition-colors',
                          isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-soft hover:bg-ice-100 hover:text-ink',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <item.icon className={cn('h-[18px] w-[18px] shrink-0', isActive ? 'text-brand-600' : 'text-ink-faint group-hover:text-ink-muted')} aria-hidden />
                          {item.label}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-ice-200 p-3">
        {isStaff && (
          <Link
            to={area === 'admin' ? '/app' : '/admin'}
            onClick={onNavigate}
            className="mb-1 flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-ink-soft hover:bg-ice-100 hover:text-ink"
          >
            <ArrowLeftRight className="h-4 w-4 text-ink-faint" aria-hidden />
            {area === 'admin' ? 'Switch to student view' : 'Switch to administration'}
          </Link>
        )}
        <div className="flex items-center gap-3 rounded-xl px-3 py-2.5">
          <Avatar name={profile?.full_name || profile?.email || '?'} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{profile?.full_name || 'Your account'}</p>
            <p className="truncate text-xs text-ink-muted">{role ? ROLE_LABELS[role] : profile?.email}</p>
          </div>
          <button
            onClick={async () => {
              await signOut();
              navigate('/login', { replace: true });
            }}
            className="rounded-lg p-2 text-ink-faint hover:bg-ice-100 hover:text-ink"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppShell(props: AppShellProps & { children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-ice-50/60">
      <a href="#app-main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-raised">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] border-r border-ice-200 bg-white lg:block">
        <SidebarContent {...props} />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-ink/30" onClick={() => setOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-[280px] animate-slide-up bg-white shadow-raised">
            <button className="absolute right-3 top-5 rounded-lg p-2 text-ink-muted hover:bg-ice-100" onClick={() => setOpen(false)} aria-label="Close navigation">
              <X className="h-5 w-5" />
            </button>
            <SidebarContent {...props} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-ice-200 bg-white/90 px-4 backdrop-blur lg:hidden">
          <button className="rounded-lg p-2 text-ink-soft hover:bg-ice-100" onClick={() => setOpen(true)} aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </button>
          <Logo to={props.homePath} subtitle={false} />
        </header>
        <main id="app-main" className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10">
          {props.children ?? <Outlet />}
        </main>
      </div>
    </div>
  );
}
