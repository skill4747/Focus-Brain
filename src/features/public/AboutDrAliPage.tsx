import type { ReactNode } from 'react';
import { Award, Briefcase, GraduationCap, UserRound } from 'lucide-react';
import { ButtonLink } from '@/components/ui';
import { site } from '@/content/site';
import { PageHero, Section } from './components/Section';

/**
 * All profile content comes from src/content/site.ts and must be supplied and
 * verified by the client. Empty sections render a neutral "to be published"
 * placeholder — no credentials are ever invented.
 */
function ProfileSection({ icon, title, items, paragraphs }: { icon: ReactNode; title: string; items?: string[] | null; paragraphs?: string[] | null }) {
  const hasContent = (items && items.length) || (paragraphs && paragraphs.length);
  return (
    <section className="rounded-2xl border border-ice-200 bg-white p-7 shadow-card" aria-labelledby={`h-${title}`}>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">{icon}</span>
        <h2 id={`h-${title}`} className="font-display text-xl font-semibold text-ink">{title}</h2>
      </div>
      <div className="mt-5">
        {!hasContent && <p className="rounded-xl border border-dashed border-ice-300 bg-ice-50 px-4 py-5 text-sm text-ink-muted">Details will be published soon.</p>}
        {paragraphs?.map((p, i) => (
          <p key={i} className="mt-3 text-[15px] leading-7 text-ink-soft first:mt-0">{p}</p>
        ))}
        {items && items.length > 0 && (
          <ul className="space-y-2.5">
            {items.map((item, i) => (
              <li key={i} className="flex gap-3 text-[15px] leading-7 text-ink-soft">
                <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default function AboutDrAliPage() {
  const dr = site.drAli;
  return (
    <>
      <PageHero eyebrow="About Dr. Ali" title={`Meet ${dr.displayName}`} description="The educator behind Focus Brain." />
      <Section>
        <div className="grid gap-10 lg:grid-cols-[360px_1fr] lg:gap-14">
          <aside className="lg:sticky lg:top-28 lg:self-start">
            <div className="overflow-hidden rounded-3xl border border-ice-200 bg-white shadow-card">
              {dr.photo ? (
                <img src={dr.photo} alt={`Portrait of ${dr.displayName}`} className="aspect-[4/5] w-full object-cover" />
              ) : (
                <div className="flex aspect-[4/5] w-full flex-col items-center justify-center bg-gradient-to-br from-ice-100 to-brand-50 text-center">
                  <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-brand-600 shadow-card"><UserRound className="h-9 w-9" aria-hidden /></span>
                  <p className="mt-4 text-sm font-medium text-ink-muted">Professional photograph</p>
                  <p className="text-xs text-ink-faint">To be supplied</p>
                </div>
              )}
              <div className="p-6">
                <p className="font-display text-2xl font-semibold text-ink">{dr.displayName}</p>
                {dr.title && <p className="mt-1 text-sm text-ink-muted">{dr.title}</p>}
                <p className="mt-1 text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">Founder, Focus Brain</p>
              </div>
            </div>
          </aside>
          <div className="space-y-6">
            {dr.message && (
              <blockquote className="rounded-2xl border-l-4 border-teal-500 bg-ice-50 px-7 py-6 font-display text-xl leading-9 text-ink">“{dr.message}”</blockquote>
            )}
            <ProfileSection icon={<UserRound className="h-5 w-5" aria-hidden />} title="Biography" paragraphs={dr.biography} />
            <ProfileSection icon={<GraduationCap className="h-5 w-5" aria-hidden />} title="Qualifications" items={dr.qualifications} />
            <ProfileSection icon={<Briefcase className="h-5 w-5" aria-hidden />} title="Experience" items={dr.experience} />
            <ProfileSection icon={<Award className="h-5 w-5" aria-hidden />} title="Achievements" items={dr.achievements} />
            <div className="flex flex-wrap gap-3 pt-4">
              <ButtonLink to="/register">Start learning with Focus Brain</ButtonLink>
              <ButtonLink to="/contact" variant="outline">Get in touch</ButtonLink>
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
