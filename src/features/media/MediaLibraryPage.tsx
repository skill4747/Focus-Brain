import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImagePlus, Pencil, Trash2 } from 'lucide-react';
import {
  Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Modal, PageHeader, SearchInput, Select, SkeletonRows, StatusBadge, useToast,
} from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatDateTime, truncate } from '@/lib/utils';
import { useAdminSubjects } from '@/features/admin/api';
import { useDeleteMedia, useMediaAssets, useMediaUsage, useSignedUrls, useUpdateMedia, useUploadMedia, type MediaAsset } from './api';
import { MediaDetailsForm } from './MediaDetailsForm';
import { MediaThumb } from './MediaThumb';
import { formatBytes } from './mediaFiles';

const usageCount = (a: MediaAsset) => a.question_media[0]?.count ?? 0;

/** Filters the catalogue by free text (title, alt text, caption, credit, licence) and subject. */
function useFiltered(assets: MediaAsset[] | undefined, search: string, subjectId: string) {
  return useMemo(() => {
    const q = search.trim().toLowerCase();
    return (assets ?? []).filter((a) =>
      (!subjectId || (subjectId === 'none' ? !a.subject_id : a.subject_id === subjectId)) &&
      (!q || [a.title, a.alt_text, a.caption, a.credit, a.licence].some((v) => v?.toLowerCase().includes(q))));
  }, [assets, search, subjectId]);
}

function UsageList({ assetId }: { assetId: string }) {
  const usage = useMediaUsage(assetId);
  if (usage.isLoading) return <p className="text-sm text-ink-muted">Checking where this image is used…</p>;
  if (!usage.data?.length) return <p className="text-sm text-ink-muted">Not attached to any question.</p>;
  return (
    <ul className="divide-y divide-ice-200 rounded-xl border border-ice-200">
      {usage.data.map((u, i) => u.question && (
        <li key={i} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
          <Link to={`/admin/questions/${u.question.id}`} className="min-w-0 truncate text-ink hover:text-brand-700">{truncate(u.question.stem, 90)}</Link>
          <span className="flex shrink-0 items-center gap-2">
            <Badge tone="muted">{u.placement === 'stem' ? 'Question' : 'Explanation'}</Badge>
            <StatusBadge status={u.question.status} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function MediaLibraryPage() {
  useDocumentTitle('Image library');
  const toast = useToast();
  const assets = useMediaAssets();
  const subjects = useAdminSubjects();
  const upload = useUploadMedia();
  const update = useUpdateMedia();
  const del = useDeleteMedia();
  const [search, setSearch] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<MediaAsset | null>(null);
  const [deleting, setDeleting] = useState<MediaAsset | null>(null);
  const list = useFiltered(assets.data, search, subjectId);
  const urls = useSignedUrls(list.slice(0, 120).map((a) => a.storage_path));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Content"
        title="Image library"
        description="Clinical images, diagrams and radiographs used in questions and explanations. Files are private and only shown to students who can see the question."
        actions={<Button leftIcon={<ImagePlus className="h-4 w-4" />} onClick={() => setUploading(true)}>Upload image</Button>}
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchInput value={search} onChange={setSearch} placeholder="Search title, description, credit…" className="sm:max-w-sm" label="Search images" />
        <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} aria-label="Filter by subject" className="sm:max-w-xs">
          <option value="">All subjects</option>
          <option value="none">No subject</option>
          {subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      </div>

      {assets.isLoading ? (
        <SkeletonRows rows={4} />
      ) : assets.isError ? (
        <ErrorState error={assets.error} onRetry={() => assets.refetch()} />
      ) : !assets.data?.length ? (
        <EmptyState
          icon={<ImagePlus className="h-6 w-6" />}
          title="No images yet"
          description="Upload licensed clinical images or diagrams, then attach them to questions from the question editor."
          action={<Button onClick={() => setUploading(true)}>Upload image</Button>}
        />
      ) : !list.length ? (
        <EmptyState title="No images match these filters" />
      ) : (
        <>
          <p className="text-sm text-ink-muted">{list.length} image{list.length === 1 ? '' : 's'}{list.length > 120 && ' · previews shown for the first 120; refine the search to see others'}</p>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" aria-label="Images">
            {list.map((a) => (
              <li key={a.id}>
                <Card className="flex h-full flex-col overflow-hidden">
                  <MediaThumb path={a.storage_path} urls={urls.data} loading={urls.isLoading} alt={a.alt_text} className="aspect-[4/3] rounded-none border-0 border-b" />
                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <p className="font-medium leading-snug text-ink">{a.title}</p>
                    <p className="line-clamp-2 text-xs text-ink-muted">{a.alt_text}</p>
                    <p className="text-xs text-ink-soft">{a.credit} · {a.licence}</p>
                    <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                      {a.subject && <Badge tone="brand">{a.subject.name}</Badge>}
                      {a.topic && <Badge>{a.topic.name}</Badge>}
                      <Badge tone={usageCount(a) ? 'success' : 'muted'}>{usageCount(a) ? `In ${usageCount(a)} question${usageCount(a) === 1 ? '' : 's'}` : 'Unused'}</Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-ice-200 pt-2.5">
                      <span className="text-[11px] text-ink-faint">{a.width && a.height ? `${a.width}×${a.height} · ` : ''}{formatBytes(a.byte_size)}</span>
                      <span className="flex gap-1">
                        <Button size="sm" variant="ghost" leftIcon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEditing(a)} aria-label={`Edit ${a.title}`}>Edit</Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-rose-700" onClick={() => setDeleting(a)} aria-label={`Delete ${a.title}`}><Trash2 className="h-4 w-4" /></Button>
                      </span>
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}

      <Modal open={uploading} onClose={() => setUploading(false)} title="Upload image" size="lg">
        <MediaDetailsForm
          withFile
          busy={upload.isPending}
          submitLabel="Upload"
          onCancel={() => setUploading(false)}
          onSubmit={async (details, file) => {
            await upload.mutateAsync({ file: file!, details });
            toast.success('Image uploaded');
            setUploading(false);
          }}
        />
      </Modal>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Image details" size="lg">
        {editing && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
              <MediaThumb path={editing.storage_path} urls={urls.data} alt={editing.alt_text} className="aspect-[4/3]" />
              <div className="space-y-1 text-xs text-ink-muted">
                <p>{editing.mime_type.replace('image/', '').toUpperCase()} · {formatBytes(editing.byte_size)}{editing.width ? ` · ${editing.width}×${editing.height}px` : ''}</p>
                <p>Uploaded {formatDateTime(editing.created_at)}</p>
                <p className="pt-2 text-[13px] font-medium text-ink-soft">Used in</p>
                <UsageList assetId={editing.id} />
              </div>
            </div>
            <MediaDetailsForm
              key={editing.id}
              withFile={false}
              busy={update.isPending}
              submitLabel="Save details"
              initial={{
                title: editing.title, alt_text: editing.alt_text, caption: editing.caption ?? '', credit: editing.credit,
                licence: editing.licence, source_url: editing.source_url ?? '', subject_id: editing.subject_id ?? '', topic_id: editing.topic_id ?? '',
              }}
              onCancel={() => setEditing(null)}
              onSubmit={async (details) => {
                await update.mutateAsync({ id: editing.id, details });
                toast.success('Image details saved');
                setEditing(null);
              }}
            />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        tone="danger"
        title="Delete this image?"
        description={deleting && usageCount(deleting)
          ? `It is attached to ${usageCount(deleting)} question(s). Remove it from those questions first.`
          : 'The file is removed from storage. This cannot be undone.'}
        confirmLabel="Delete image"
        loading={del.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          try {
            await del.mutateAsync(deleting!.id);
            toast.success('Image deleted');
          } catch (e) {
            toast.fromError(e, 'Image not deleted');
          }
          setDeleting(null);
        }}
      />
    </div>
  );
}
