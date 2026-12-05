import { useSearchParams } from 'react-router-dom';
import { Bookmark, PlayCircle, RotateCcw } from 'lucide-react';
import { ButtonLink, PageHeader } from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { QuestionBrowser } from '../components/QuestionBrowser';

export function QuestionBankPage() {
  useDocumentTitle('Question bank');
  const [params] = useSearchParams();
  return (
    <div>
      <PageHeader
        eyebrow="Learn"
        title="Question bank"
        description="Search and filter every published question. Open a question to answer it — your result is saved instantly."
        actions={<ButtonLink to="/app/practice" leftIcon={<PlayCircle className="h-4 w-4" />}>Start a session</ButtonLink>}
      />
      <QuestionBrowser initialSubjectId={params.get('subject')} />
    </div>
  );
}

export function BookmarksPage() {
  useDocumentTitle('Bookmarks');
  return (
    <div>
      <PageHeader
        eyebrow="Revise"
        title="Bookmarked questions"
        description="Your personal revision set. Remove a bookmark at any time from the question itself."
        actions={<ButtonLink to="/app/practice/session?filter=bookmarked&count=40&order=random" leftIcon={<PlayCircle className="h-4 w-4" />}>Practise bookmarks</ButtonLink>}
      />
      <QuestionBrowser
        fixedFilter="bookmarked"
        emptyTitle="No bookmarks yet"
        emptyDescription="Use the bookmark button on any question to save it here for later revision."
        emptyAction={<ButtonLink to="/app/questions" variant="outline" leftIcon={<Bookmark className="h-4 w-4" />}>Browse questions</ButtonLink>}
      />
    </div>
  );
}

export function ReviewPage() {
  useDocumentTitle('Review incorrect');
  return (
    <div>
      <PageHeader
        eyebrow="Revise"
        title="Review incorrect answers"
        description="Questions whose most recent answer was incorrect. Answer one correctly and it leaves this list."
        actions={<ButtonLink to="/app/practice/session?filter=incorrect&count=40&order=random" leftIcon={<RotateCcw className="h-4 w-4" />}>Practise these again</ButtonLink>}
      />
      <QuestionBrowser
        fixedFilter="incorrect"
        emptyTitle="Nothing to review"
        emptyDescription="You have no outstanding incorrect answers. Keep practising to find new areas to strengthen."
        emptyAction={<ButtonLink to="/app/practice" variant="outline">Practise new questions</ButtonLink>}
      />
    </div>
  );
}
