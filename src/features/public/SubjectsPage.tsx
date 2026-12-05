import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Alert, ButtonLink, Skeleton } from '@/components/ui';
import { SubjectIcon } from '@/components/brand/SubjectIcon';
import { env } from '@/lib/env';
import { PageHero, Section } from './components/Section';
import { fallbackCatalogue, useCatalogue, type CatalogueSubject } from './api';

function SubjectCard({ s }: { s: CatalogueSubject }) {
  return (
    <article id={s.slug} className="scroll-mt-28 rounded-2xl border border-ice-200 bg-white p-6 shadow-card">
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><SubjectIcon name={s.icon} className="h-6 w-6" /></span>
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-ink">{s.name}</h3>
          {s.description && <p className="mt-1 text-sm leading-6 text-ink-muted">{s.description}</p>}
        </div>
      </div>
      {s.topics.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-2" aria-label={`${s.name} topics`}>
          {s.topics.map((t) => (
            <li key={t.id} className="rounded-full bg-ice-100 px-3 py-1 text-xs font-medium text-ink-soft">{t.name}</li>
          ))}
        </ul>
      )}
    </article>
  );
}

export default function SubjectsPage() {
  const { data, isLoading, isError } = useCatalogue();
  const { hash } = useLocation();
  const list = data?.length ? data : !env.isSupabaseConfigured || isError ? fallbackCatalogue() : [];
  const clinical = list.filter((s) => s.category === 'clinical');
  const basic = list.filter((s) => s.category !== 'clinical');

  useEffect(() => {
    if (hash && list.length) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
  }, [hash, list.length]);

  return (
    <>
      <PageHero
        eyebrow="Subjects"
        title="Comprehensive coverage across medicine"
        description="Clinical and basic science subjects, each organised into focused topics. Sign in to practise questions from any subject."
      >
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink to="/register" rightIcon={<ArrowRight className="h-4 w-4" />}>Start practising</ButtonLink>
          <ButtonLink to="/login" variant="outline">Sign in</ButtonLink>
        </div>
      </PageHero>
      <Section>
        {isError && <Alert tone="warning" className="mb-8">The live catalogue is temporarily unavailable — showing the core subject list.</Alert>}
        {isLoading ? (
          <div className="grid gap-5 md:grid-cols-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-40" />)}</div>
        ) : (
          <div className="space-y-16">
            {[{ title: 'Clinical sciences', items: clinical }, { title: 'Basic sciences', items: basic }].map((group) =>
              group.items.length ? (
                <div key={group.title}>
                  <h2 className="font-display text-2xl font-semibold text-ink">{group.title}</h2>
                  <div className="mt-6 grid gap-5 md:grid-cols-2">{group.items.map((s) => <SubjectCard key={s.slug} s={s} />)}</div>
                </div>
              ) : null,
            )}
          </div>
        )}
      </Section>
    </>
  );
}
