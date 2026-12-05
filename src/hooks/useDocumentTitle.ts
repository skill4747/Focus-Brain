import { useEffect } from 'react';

export function useDocumentTitle(title: string | undefined) {
  useEffect(() => {
    if (!title) return;
    const previous = document.title;
    document.title = `${title} · Focus Brain by Dr. Ali`;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
