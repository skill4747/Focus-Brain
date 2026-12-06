import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X, Mail, Phone, MapPin } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { ButtonLink } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { site } from '@/content/site';
import { cn } from '@/lib/utils';

const nav = [
  { to: '/', label: 'Home', end: true },
  { to: '/about', label: 'About Focus Brain' },
  { to: '/about-dr-ali', label: 'About Dr. Ali' },
  { to: '/subjects', label: 'Subjects' },
  { to: '/contact', label: 'Contact' },
];

function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { session, isStaff } = useAuth();
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={cn('sticky top-0 z-40 border-b bg-white/90 backdrop-blur-md transition-colors', scrolled ? 'border-ice-200' : 'border-transparent')}>
      <div className="container flex h-[72px] items-center justify-between gap-6">
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn('rounded-lg px-3 py-2 text-sm font-medium transition-colors', isActive ? 'text-brand-700' : 'text-ink-soft hover:text-ink')
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          {session ? (
            <ButtonLink to={isStaff ? '/admin' : '/app'}>Open portal</ButtonLink>
          ) : (
            <>
              <ButtonLink to="/login" variant="ghost">Sign in</ButtonLink>
              <ButtonLink to="/register">Start learning</ButtonLink>
            </>
          )}
        </div>
        <button
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-soft hover:bg-ice-100 lg:hidden"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <div id="mobile-nav" className="border-t border-ice-200 bg-white lg:hidden">
          <nav className="container flex flex-col gap-1 py-4" aria-label="Mobile">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => cn('rounded-lg px-3 py-2.5 text-[15px] font-medium', isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-soft')}
              >
                {item.label}
              </NavLink>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-2">
              {session ? (
                <ButtonLink to={isStaff ? '/admin' : '/app'} className="col-span-2">Open portal</ButtonLink>
              ) : (
                <>
                  <ButtonLink to="/login" variant="outline">Sign in</ButtonLink>
                  <ButtonLink to="/register">Start learning</ButtonLink>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

function Footer() {
  const year = new Date().getFullYear();
  const { contact } = site;
  return (
    <footer className="border-t border-ice-200 bg-ice-50">
      <div className="container grid gap-10 py-14 md:grid-cols-12">
        <div className="md:col-span-4">
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-6 text-ink-muted">
            A focused, evidence-minded platform for medical examination preparation — subject-wise MCQ practice, explanations and full-length mock examinations.
          </p>
        </div>
        <div className="md:col-span-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">Platform</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-ink-muted">
            <li><Link className="hover:text-ink" to="/subjects">Subjects</Link></li>
            <li><Link className="hover:text-ink" to="/register">Create account</Link></li>
            <li><Link className="hover:text-ink" to="/login">Student sign in</Link></li>
          </ul>
        </div>
        <div className="md:col-span-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">Company</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-ink-muted">
            <li><Link className="hover:text-ink" to="/about">About Focus Brain</Link></li>
            <li><Link className="hover:text-ink" to="/about-dr-ali">About Dr. Ali</Link></li>
            <li><Link className="hover:text-ink" to="/contact">Contact</Link></li>
          </ul>
        </div>
        <div className="md:col-span-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">Get in touch</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-ink-muted">
            {contact.email && <li className="flex items-center gap-2"><Mail className="h-4 w-4 text-brand-600" aria-hidden /><a className="hover:text-ink" href={`mailto:${contact.email}`}>{contact.email}</a></li>}
            {contact.phone && <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-brand-600" aria-hidden /><a className="hover:text-ink" href={`tel:${contact.phone}`}>{contact.phone}</a></li>}
            {contact.address && <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 text-brand-600" aria-hidden />{contact.address}</li>}
            <li>
              <Link to="/contact" className="font-medium text-brand-700 hover:underline">Send us a message →</Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-ice-200">
        <div className="container flex flex-col items-start justify-between gap-3 py-6 text-xs text-ink-muted sm:flex-row sm:items-center">
          <p>© {year} {site.brand}. All rights reserved.</p>
          <div className="flex gap-5">
            <Link className="hover:text-ink" to="/privacy">Privacy Policy</Link>
            <Link className="hover:text-ink" to="/terms">Terms and Conditions</Link>
            <Link className="hover:text-ink" to="/image-credits">Image credits</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout() {
  const { pathname } = useLocation();
  useEffect(() => window.scrollTo(0, 0), [pathname]);
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-raised">
        Skip to content
      </a>
      <Header />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
