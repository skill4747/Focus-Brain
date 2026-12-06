import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { Button, EmptyState, Modal, SearchInput, SkeletonRows, Tabs, useToast } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { MediaPlacement } from '@/types/database';
import { useMediaAssets, useSignedUrls, useUploadMedia } from './api';
import { MediaDetailsForm } from './MediaDetailsForm';
import { MediaThumb } from './MediaThumb';

/**
 * Choose an image from the library (or upload a new one) and where it appears:
 * with the question itself or with the explanation.
 */
export function MediaPicker({
  open, onClose, onPick, subjectId, exclude,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (assetId: string, placement: MediaPlacement) => void;
  subjectId?: string;
  /** "assetId:placement" pairs already attached. */
  exclude: Set<string>;
}) {
  const toast = useToast();
  const assets = useMediaAssets();
  const upload = useUploadMedia();
  const [tab, setTab] = useState<'library' | 'upload'>('library');
  const [placement, setPlacement] = useState<MediaPlacement>('stem');
  const [search, setSearch] = useState('');
  const [onlySubject, setOnlySubject] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (assets.data ?? []).filter((a) =>
      (!onlySubject || !subjectId || !a.subject_id || a.subject_id === subjectId) &&
      (!q || [a.title, a.alt_text, a.caption, a.credit].some((v) => v?.toLowerCase().includes(q))));
  }, [assets.data, search, onlySubject, subjectId]);
  const shown = list.slice(0, 60);
  const urls = useSignedUrls(open ? shown.map((a) => a.storage_path) : []);

  function close() {
    setSelected(null);
    setTab('library');
    onClose();
  }

  const placementControl = (
    <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <legend className="sr-only">Show the image with</legend>
      <span className="text-[13px] font-medium text-ink-soft" aria-hidden>Show with:</span>
      {([['stem', 'Question'], ['explanation', 'Explanation (after answering)']] as const).map(([v, label]) => (
        <label key={v} className="flex cursor-pointer items-center gap-2 text-sm text-ink">
          <input type="radio" name="media-placement" value={v} checked={placement === v} onChange={() => setPlacement(v)} className="form-radio h-4 w-4 border-ice-300 text-brand-600 focus:ring-brand-500/30" />
          {label}
        </label>
      ))}
    </fieldset>
  );

  return (
    <Modal
      open={open}
      onClose={close}
      title="Attach an image"
      size="xl"
      footer={tab === 'library' ? (
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          {placementControl}
          <Button disabled={!selected || exclude.has(`${selected}:${placement}`)} onClick={() => { onPick(selected!, placement); close(); }}>Attach image</Button>
        </div>
      ) : undefined}
    >
      <div className="space-y-4">
        <Tabs value={tab} onChange={setTab} items={[{ value: 'library', label: 'Library' }, { value: 'upload', label: 'Upload new' }]} />
        {tab === 'library' ? (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <SearchInput value={search} onChange={setSearch} placeholder="Search images…" className="sm:max-w-xs" label="Search images" />
              {subjectId && (
                <label className="flex items-center gap-2 text-sm text-ink-soft">
                  <input type="checkbox" checked={onlySubject} onChange={(e) => setOnlySubject(e.target.checked)} className="form-checkbox h-4 w-4 rounded border-ice-300 text-brand-600" />
                  This question’s subject only
                </label>
              )}
            </div>
            {assets.isLoading ? <SkeletonRows rows={3} /> : !list.length ? (
              <EmptyState title="No images found" description="Upload a new image, or clear the filters." action={<Button variant="outline" onClick={() => setTab('upload')}>Upload new</Button>} />
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" role="listbox" aria-label="Images">
                {shown.map((a) => {
                  const isSel = selected === a.id;
                  return (
                    <li key={a.id} role="option" aria-selected={isSel}>
                      <button
                        type="button"
                        onClick={() => setSelected(a.id)}
                        className={cn('relative w-full rounded-xl border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                          isSel ? 'border-brand-500 bg-brand-50/50 ring-1 ring-brand-500' : 'border-ice-200 hover:border-ice-300')}
                      >
                        <MediaThumb path={a.storage_path} urls={urls.data} loading={urls.isLoading} alt={a.alt_text} className="aspect-[4/3]" />
                        <p className="mt-1.5 truncate text-[13px] font-medium text-ink">{a.title}</p>
                        <p className="truncate text-[11px] text-ink-muted">{a.licence}</p>
                        {isSel && <span className="absolute right-3 top-3 rounded-full bg-brand-600 p-0.5 text-white"><Check className="h-3.5 w-3.5" aria-hidden /></span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {list.length > shown.length && <p className="text-xs text-ink-muted">Showing 60 of {list.length}. Search to narrow the list.</p>}
          </>
        ) : (
          <div className="space-y-4">
            {placementControl}
            <MediaDetailsForm
              withFile
              busy={upload.isPending}
              submitLabel="Upload and attach"
              initial={{ title: '', alt_text: '', caption: '', credit: '', licence: '', source_url: '', subject_id: subjectId ?? '', topic_id: '' }}
              onSubmit={async (details, file) => {
                const id = await upload.mutateAsync({ file: file!, details });
                toast.success('Image uploaded');
                onPick(id, placement);
                close();
              }}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
