import { Link } from 'react-router-dom';
import {
  ArrowRight, BarChart3, BookMarked, BookOpenCheck, ClipboardCheck, FileSearch, Layers, LineChart, ListChecks,
  MessageSquareText, RotateCcw, ShieldCheck, Smartphone, Timer, UserPlus,
} from 'lucide-react';
import { ButtonLink } from '@/components/ui';
import { AnatomyFigure } from '@/components/brand/AnatomyFigure';
import { SubjectEmblem } from '@/components/brand/SubjectEmblem';
import { ANATOMY_PLATES, BODY_SYSTEMS } from '@/content/anatomy';
import { Section, SectionHeading } from './components/Section';
import { DashboardPreview, ExamTimerPreview, QuestionPreview } from './components/ProductPreviews';
import { fallbackCatalogue, useCatalogue } from './api';

const pillars = [
  { icon: Layers, title: 'Structured question bank', body: 'MCQs organised by subject and topic, so you can study systematically or target exactly what you need.' },
  { icon: MessageSquareText, title: 'Explanations that teach', body: 'Every answer reveals the correct option with a clear explanation and references where provided.' },
  { icon: Timer, title: 'Realistic mock examinations', body: 'Timed, full-length papers — 200 questions by default — with navigation, flagging and automatic submission.' },
  { icon: BarChart3, title: 'Performance analytics', body: 'Accuracy by subject and topic, trends over time and weak-area detection built from your own answers.' },
];

const features = [
  { icon: FileSearch, title: 'Search and filter', body: 'Find questions by keyword, subject, topic, difficulty or your previous result.' },
  { icon: BookMarked, title: 'Bookmarks', body: 'Save high-yield questions and revisit them in a dedicated practice set.' },
  { icon: RotateCcw, title: 'Review mistakes', body: 'Every question you answered incorrectly is collected for focused revision.' },
  { icon: LineChart, title: 'Progress history', body: 'A complete record of your practice and examination attempts.' },
  { icon: ShieldCheck, title: 'Secure by design', body: 'Your records are private to you. Exam scoring is validated on the server.' },
  { icon: Smartphone, title: 'Any device', body: 'A responsive interface for desktop, tablet and mobile study sessions.' },
];

const steps = [
  { icon: UserPlus, title: 'Create your account', body: 'Register in under a minute and access your personal study dashboard.' },
  { icon: BookOpenCheck, title: 'Practise by subject', body: 'Work through topics with instant feedback and explanations after each question.' },
  { icon: ListChecks, title: 'Review and reinforce', body: 'Revisit incorrect answers and bookmarks until weak areas become strengths.' },
  { icon: ClipboardCheck, title: 'Sit full mock exams', body: 'Rehearse under timed conditions, then study the subject-wise breakdown of your result.' },
];

const faqs = [
  {
    q: 'Who is Focus Brain for?',
    a: 'Focus Brain is designed for medical students and graduates preparing for medical examinations that test core clinical and basic science subjects.',
  },
  {
    q: 'Which subjects are covered?',
    a: 'Twelve core subjects at launch — Internal Medicine, Surgery, Obstetrics and Gynecology, Pediatrics, ENT, Ophthalmology, Anatomy, Physiology, Pathology, Pharmacology, Microbiology and Biochemistry — each organised into topics. New subjects and topics are added over time.',
  },
  {
    q: 'How do mock examinations work?',
    a: 'Each mock exam is a timed paper (200 questions by default). You can move between questions, flag items for review and change answers until you submit. When the timer ends the paper is submitted automatically, and you receive a score with a subject-wise analysis.',
  },
  {
    q: 'Can I review my answers after an exam?',
    a: 'Yes, where answer review is enabled for that exam. You will see the correct option for each question and, when provided, an explanation.',
  },
  {
    q: 'Is my progress saved?',
    a: 'Yes. Every practice answer, bookmark and exam attempt is stored securely in your account, so you can continue on any device.',
  },
  {
    q: 'How can I get in touch?',
    a: 'Use the contact form and the Focus Brain team will respond as soon as possible.',
  },
];

export default function HomePage() {
  const catalogue = useCatalogue();
  const subjects = (catalogue.data?.length ? catalogue.data : fallbackCatalogue()).slice(0, 12);

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-ice-200">
        <div className="absolute inset-0 bg-gradient-to-b from-ice-50 via-white to-white" aria-hidden />
        <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_top_right,black_20%,transparent_65%)]" aria-hidden />
        <div className="container relative grid items-center gap-14 py-16 sm:py-20 lg:grid-cols-[1.05fr_1fr] lg:py-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white px-3 py-1 text-xs font-semibold text-teal-700 shadow-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-500" aria-hidden />
              Medical examination preparation
            </p>
            <h1 className="mt-6 text-balance font-display text-[42px] font-semibold leading-[1.06] tracking-tight text-ink sm:text-[56px]">
              Focused preparation for <span className="text-brand-700">medical examinations</span>.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-ink-muted">
              Focus Brain by Dr. Ali brings subject-wise MCQ practice, clear explanations, timed mock examinations and honest performance analytics together in one disciplined study platform.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <ButtonLink to="/register" size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>Start learning</ButtonLink>
              <ButtonLink to="/subjects" size="lg" variant="outline">Explore subjects</ButtonLink>
            </div>
            <dl className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-ice-200 pt-6">
              <div><dt className="text-xs text-ink-muted">Core subjects</dt><dd className="mt-1 font-display text-2xl font-semibold text-ink">12</dd></div>
              <div><dt className="text-xs text-ink-muted">Default mock exam</dt><dd className="mt-1 font-display text-2xl font-semibold text-ink">200 MCQs</dd></div>
              <div><dt className="text-xs text-ink-muted">Feedback</dt><dd className="mt-1 font-display text-2xl font-semibold text-ink">Instant</dd></div>
            </dl>
          </div>
          <div className="relative mx-auto w-full max-w-[520px]">
            <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-paper-deep via-ice-100 to-teal-100/50" aria-hidden />
            <div className="relative rounded-[1.25rem] border border-paper-edge bg-paper p-4 shadow-raised sm:p-6">
              <AnatomyFigure plate={ANATOMY_PLATES.brainSagittal} eager className="aspect-[600/526] rounded-lg" />
              <ExamTimerPreview className="absolute -bottom-8 -left-6 hidden w-60 sm:block" />
            </div>
            <p className="relative mt-4 text-right text-[11px] leading-4 text-ink-faint sm:mt-5">
              {ANATOMY_PLATES.brainSagittal.title} · <Link to="/image-credits" className="underline underline-offset-2 hover:text-ink">credits</Link>
            </p>
          </div>
        </div>
      </section>

      {/* Brand introduction */}
      <Section>
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
          <SectionHeading
            eyebrow="Focus Brain by Dr. Ali"
            title="Medicine is vast. Your preparation should be focused."
          />
          <div className="space-y-5 text-[17px] leading-8 text-ink-muted">
            <p>
              Examination success depends on more than reading — it depends on deliberate practice, honest feedback and steady revision of weak areas. Focus Brain is built around that discipline.
            </p>
            <p>
              Each subject is organised into topics, every question is followed by an explanation, and every attempt you make is recorded so your next study session starts exactly where it should.
            </p>
            <Link to="/about" className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-brand-700 hover:gap-2.5 transition-all">
              Learn about our approach <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </Section>

      {/* Body systems */}
      <section className="border-y border-paper-edge bg-paper py-20 sm:py-24">
        <div className="container">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHeading
              eyebrow="Learn system by system"
              title="From structure to function to the bedside"
              description="Questions are organised by subject and topic, so you can follow an organ system across anatomy, physiology and the clinical subjects that build on them."
            />
            <ButtonLink to="/subjects" variant="outline" rightIcon={<ArrowRight className="h-4 w-4" />}>Browse subjects</ButtonLink>
          </div>
          <ul className="mt-12 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-3">
            {BODY_SYSTEMS.map((sys) => {
              const plate = ANATOMY_PLATES[sys.plate];
              return (
                <li key={sys.name} className="overflow-hidden rounded-2xl border border-paper-edge bg-white">
                  <AnatomyFigure plate={plate} decorative className="aspect-[4/3] border-b border-paper-edge p-3 sm:p-5" />
                  <div className="p-4 sm:p-5">
                    <h3 className="font-display text-lg font-semibold text-ink">{sys.name}</h3>
                    <p className="mt-1 text-xs leading-5 text-ink-muted sm:text-sm">{sys.subjects}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-6 text-xs text-ink-faint">
            Historical anatomical plates in the public domain and a CC0 radiograph. <Link to="/image-credits" className="underline underline-offset-2 hover:text-ink">Image credits</Link>
          </p>
        </div>
      </section>

      {/* Platform overview */}
      <Section tone="ice">
        <SectionHeading eyebrow="Platform overview" title="Everything you need to prepare, in one place" description="Four integrated components designed to work together across your entire preparation." align="center" />
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map((p) => (
            <div key={p.title} className="rounded-2xl border border-ice-200 bg-white p-6 shadow-card">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><p.icon className="h-5 w-5" aria-hidden /></span>
              <h3 className="mt-5 text-base font-semibold text-ink">{p.title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink-muted">{p.body}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Featured subjects */}
      <Section>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading eyebrow="Subjects" title="Clinical and basic sciences" description="Comprehensive coverage across the subjects that matter most, each organised into focused topics." />
          <ButtonLink to="/subjects" variant="outline" rightIcon={<ArrowRight className="h-4 w-4" />}>View all subjects</ButtonLink>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {subjects.map((s) => (
            <Link
              key={s.slug}
              to={`/subjects#${s.slug}`}
              className="group rounded-2xl border border-ice-200 bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card"
            >
              <SubjectEmblem slug={s.slug} icon={s.icon} size="md" />
              <h3 className="mt-4 text-[15px] font-semibold text-ink">{s.name}</h3>
              <p className="mt-1 text-xs font-medium uppercase tracking-wider text-ink-faint">{s.category === 'basic' ? 'Basic science' : 'Clinical'}</p>
            </Link>
          ))}
        </div>
      </Section>

      {/* Learning features */}
      <Section tone="ice">
        <div className="grid gap-14 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <SectionHeading eyebrow="Learning features" title="Tools that turn practice into progress" description="Thoughtful features that keep every study session purposeful." />
            <div className="mt-10 grid gap-6 sm:grid-cols-2">
              {features.map((f) => (
                <div key={f.title} className="flex gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-teal-700 shadow-xs ring-1 ring-ice-200"><f.icon className="h-[18px] w-[18px]" aria-hidden /></span>
                  <div>
                    <h3 className="text-sm font-semibold text-ink">{f.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-ink-muted">{f.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="mx-auto w-full max-w-[480px]">
            <QuestionPreview />
          </div>
        </div>
      </Section>

      {/* Workflow */}
      <Section>
        <SectionHeading eyebrow="How it works" title="A clear path from first question to exam day" align="center" />
        <ol className="relative mt-14 grid gap-8 md:grid-cols-4">
          <div className="absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-transparent via-ice-300 to-transparent md:block" aria-hidden />
          {steps.map((s, i) => (
            <li key={s.title} className="relative text-center">
              <span className="relative mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-ice-200 bg-white text-brand-700 shadow-card">
                <s.icon className="h-5 w-5" aria-hidden />
              </span>
              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">Step {i + 1}</p>
              <h3 className="mt-1.5 text-base font-semibold text-ink">{s.title}</h3>
              <p className="mx-auto mt-2 max-w-[240px] text-sm leading-6 text-ink-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* Dashboard preview */}
      <Section tone="ice">
        <SectionHeading
          eyebrow="Student dashboard"
          title="See exactly where you stand"
          description="Your dashboard is calculated from your own answers — attempted questions, accuracy, subject progress, recent activity and the topics that need attention."
          align="center"
        />
        <div className="mx-auto mt-14 max-w-5xl">
          <DashboardPreview />
          <p className="mt-4 text-center text-xs text-ink-faint">Illustrative preview with sample figures.</p>
        </div>
      </Section>

      {/* FAQ */}
      <Section>
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeading eyebrow="FAQ" title="Frequently asked questions" description={<>Can’t find what you’re looking for? <Link to="/contact" className="font-medium text-brand-700 hover:underline">Contact us</Link>.</>} />
          <div className="divide-y divide-ice-200 rounded-2xl border border-ice-200">
            {faqs.map((f) => (
              <details key={f.q} className="group px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold text-ink">
                  {f.q}
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ice-100 text-ink-muted transition-transform group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="mt-3 text-sm leading-7 text-ink-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </Section>

      {/* CTA */}
      <section className="pb-24">
        <div className="container">
          <div className="relative overflow-hidden rounded-3xl bg-brand-800 px-8 py-14 sm:px-14">
            <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-teal-400/20 blur-3xl" aria-hidden />
            <div className="absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-brand-400/30 blur-3xl" aria-hidden />
            <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-xl">
                <h2 className="font-display text-3xl font-semibold leading-tight text-white sm:text-4xl">Ready to bring focus to your preparation?</h2>
                <p className="mt-3 text-[16px] leading-7 text-brand-100">Create your account today, or reach out to the team with any questions.</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <ButtonLink to="/register" size="lg" className="bg-white text-brand-800 hover:bg-brand-50">Start learning</ButtonLink>
                <ButtonLink to="/contact" size="lg" variant="ghost" className="text-white ring-1 ring-white/30 hover:bg-white/10 hover:text-white">Contact us</ButtonLink>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
