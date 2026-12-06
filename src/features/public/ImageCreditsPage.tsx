import { ExternalLink } from 'lucide-react';
import { AnatomyFigure } from '@/components/brand/AnatomyFigure';
import { ANATOMY_PLATES } from '@/content/anatomy';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PageHero, Section } from './components/Section';

export default function ImageCreditsPage() {
  useDocumentTitle('Image credits');
  return (
    <>
    <PageHero
      eyebrow="Image credits"
      title="Anatomical illustrations"
      description="The illustrations on this site are historical anatomical plates, diagrams and one radiograph, all in the public domain or dedicated to it (CC0). Labels inside an image are its author's originals. Images were only trimmed, resized and converted for the web."
    />
    <Section>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Object.values(ANATOMY_PLATES).map((p) => (
          <li key={p.key} className="overflow-hidden rounded-2xl border border-paper-edge bg-white">
            <AnatomyFigure plate={p} className="aspect-[4/3] p-4" />
            <div className="border-t border-paper-edge p-5 text-sm">
              <p className="font-semibold text-ink">{p.title}</p>
              <dl className="mt-2 space-y-1 text-ink-muted">
                <div><dt className="inline font-medium text-ink-soft">Author: </dt><dd className="inline">{p.author}</dd></div>
                <div><dt className="inline font-medium text-ink-soft">Work: </dt><dd className="inline">{p.work}</dd></div>
                <div><dt className="inline font-medium text-ink-soft">Licence: </dt><dd className="inline">{p.licence}</dd></div>
              </dl>
              <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-brand-700 hover:underline">
                Source on Wikimedia Commons <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            </div>
          </li>
        ))}
      </ul>
    </Section>
    </>
  );
}
