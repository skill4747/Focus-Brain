import { ArrowRight, Compass, Eye, Gauge, Scale, Target } from 'lucide-react';
import { ButtonLink } from '@/components/ui';
import { PageHero, Section, SectionHeading } from './components/Section';

const values = [
  { icon: Eye, title: 'Clarity', body: 'Content is written and organised so that the reasoning behind each answer is easy to follow.' },
  { icon: Scale, title: 'Rigour', body: 'Questions are reviewed and published through a deliberate draft → preview → publish workflow.' },
  { icon: Target, title: 'Focus', body: 'Every feature exists to direct your limited study time toward what will improve your performance most.' },
  { icon: Gauge, title: 'Honest feedback', body: 'Your analytics are calculated only from your own answers — never estimated or embellished.' },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About Focus Brain"
        title="A disciplined approach to medical examination preparation"
        description="Focus Brain by Dr. Ali is a study platform that combines a structured question bank, clear explanations, timed mock examinations and personal analytics."
      />
      <Section>
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
          <SectionHeading eyebrow="Our purpose" title="Helping candidates study with intention" />
          <div className="prose-medical text-[16px] leading-8">
            <p>
              Preparing for a medical examination means covering an enormous syllabus in limited time. Many candidates read widely but practise unevenly, and only discover their weak areas on exam day.
            </p>
            <p>
              Focus Brain was created to change that. By organising questions by subject and topic, explaining every answer and recording every attempt, the platform makes it clear what you know, what you don’t yet know, and what to study next.
            </p>
          </div>
        </div>
      </Section>
      <Section tone="ice">
        <SectionHeading eyebrow="Our approach" title="How the platform supports your preparation" />
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            { icon: Compass, title: 'Learn by topic', body: 'Work systematically through each subject’s topics, or search and filter for exactly what you need.' },
            { icon: Target, title: 'Practise with feedback', body: 'Answer, see the correct option immediately, and read the explanation while the question is fresh.' },
            { icon: Gauge, title: 'Measure under pressure', body: 'Sit timed mock examinations and analyse your result subject by subject.' },
          ].map((item) => (
            <div key={item.title} className="rounded-2xl border border-ice-200 bg-white p-7 shadow-card">
              <item.icon className="h-6 w-6 text-teal-600" aria-hidden />
              <h3 className="mt-5 text-lg font-semibold text-ink">{item.title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink-muted">{item.body}</p>
            </div>
          ))}
        </div>
      </Section>
      <Section>
        <SectionHeading eyebrow="Our values" title="Principles behind every question" align="center" />
        <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {values.map((v) => (
            <div key={v.title} className="text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><v.icon className="h-5 w-5" aria-hidden /></span>
              <h3 className="mt-4 text-base font-semibold text-ink">{v.title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink-muted">{v.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-16 flex flex-wrap justify-center gap-3">
          <ButtonLink to="/about-dr-ali" variant="outline">About Dr. Ali</ButtonLink>
          <ButtonLink to="/register" rightIcon={<ArrowRight className="h-4 w-4" />}>Start learning</ButtonLink>
        </div>
      </Section>
    </>
  );
}
